import { getFirebaseIdToken } from '../firebase';
import type {
  AdmissionRecord,
  Inmate,
  JudicialProcess,
  JuvenileJurisdictionalReferralRecord,
  OfflineOperationSyncRecord,
  OfflineSerializedMutationPayload
} from '../types/pnap';
import {
  admitInmateViaApi,
  isApiConfigured,
  registerJuvenileJurisdictionalReferralViaApi,
  registerOriginReturnAdmissionViaApi,
  resolveAdmissionPendencyViaApi
} from './apiClient';
import { pnapStore } from './pnapStore';
import {
  classifyOfflineSyncError,
  validateOfflineMutationResponseContract
} from '../utils/offlineSyncPolicy';
import {
  runWithCrossTabUidSyncLock,
  type LockManagerLike,
  type OfflineQueueAsyncStorageAdapter
} from '../utils/offlineQueueIndexedDb';

export interface OfflineMutationExecutionResult {
  success: boolean;
  operationId?: string;
  inmate?: Inmate;
  admission?: AdmissionRecord;
  process?: JudicialProcess;
  referral?: JuvenileJurisdictionalReferralRecord;
  idempotentReplay?: boolean;
}

export interface OfflineSyncWorkerSnapshot {
  isDraining: boolean;
  activeOperationId: string | null;
  authPaused: boolean;
  authPauseMessage: string | null;
  migrationBlocked: boolean;
  migrationBlockMessage: string | null;
  nextScheduledRetryAt: string | null;
  lastCycleAt: string | null;
}

export interface OfflineSyncWorkerStoreBinding {
  getActiveSessionUid(): string | null;
  getOfflineSyncRecords(uidOverride?: string): OfflineOperationSyncRecord[];
  ensureOfflineQueueHydrated?(uidOverride?: string): Promise<unknown>;
  isOfflineQueueMigrationBlocked?(uidOverride?: string): boolean;
  getOfflineQueueMigrationStatus?(
    uidOverride?: string
  ): { state?: string; message?: string } | null;
  getOfflineQueueAsyncAdapter?(): OfflineQueueAsyncStorageAdapter | null;
  markOfflineOperationSynced(
    operationId: string,
    target?: { admissionId?: string; inmateId?: string },
    uidOverride?: string
  ): void;
  recordApiMutationOutcomeFailure(params: {
    uid?: string;
    operationId: string;
    operationType: OfflineOperationSyncRecord['operationType'] extends infer T
      ? Exclude<T, 'STAGE_ACTION'>
      : never;
    targetId?: string;
    admissionId?: string;
    inmateId?: string;
    pendencyId?: string;
    payloadHash?: string;
    summaryLabel?: string;
    requestPayload?: OfflineSerializedMutationPayload;
    error: unknown;
    nowMs?: number;
  }): ReturnType<typeof classifyOfflineSyncError>;
  prepareOfflineOperationForManualRetry(
    operationId: string,
    options?: { regenerateOperationId?: boolean; conflictReviewConfirmed?: boolean },
    uidOverride?: string
  ): OfflineOperationSyncRecord | null;
  discardOfflineOperation(operationId: string, uidOverride?: string): boolean;
  upsertLiveInmate(inmate: Inmate): void;
  upsertLiveAdmission(admission: AdmissionRecord): void;
}

export interface OfflineSyncWorkerDependencies {
  store: OfflineSyncWorkerStoreBinding;
  refreshIdToken: (forceRefresh: boolean) => Promise<string | null>;
  isOnline: () => boolean;
  isApiReady: () => boolean;
  executeMutation: (
    payload: OfflineSerializedMutationPayload
  ) => Promise<OfflineMutationExecutionResult>;
  nowMs: () => number;
  scheduleTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearScheduledTimeout: (handle: ReturnType<typeof setTimeout>) => void;
  navigatorLocks?: LockManagerLike | null;
  workerInstanceId?: string;
}

async function defaultExecuteMutation(
  payload: OfflineSerializedMutationPayload
): Promise<OfflineMutationExecutionResult> {
  switch (payload.kind) {
    case 'ADMIT_INMATE': {
      const res = await admitInmateViaApi(
        payload.body as Parameters<typeof admitInmateViaApi>[0]
      );
      return {
        success: res.success,
        inmate: res.inmate,
        admission: res.admission,
        process: res.process,
        idempotentReplay: res.idempotentReplay
      };
    }
    case 'RETURN_ORIGIN': {
      const res = await registerOriginReturnAdmissionViaApi(
        payload.body as Parameters<typeof registerOriginReturnAdmissionViaApi>[0]
      );
      return {
        success: res.success,
        admission: res.admission,
        idempotentReplay: res.idempotentReplay
      };
    }
    case 'JUVENILE_REFERRAL': {
      const res = await registerJuvenileJurisdictionalReferralViaApi(
        payload.body as Parameters<typeof registerJuvenileJurisdictionalReferralViaApi>[0]
      );
      return {
        success: res.success,
        referral: res.referral,
        admission: res.admission,
        idempotentReplay: res.idempotentReplay
      };
    }
    case 'RESOLVE_PENDENCY': {
      const admissionId = payload.endpointContext?.admissionId || '';
      const pendencyId = payload.endpointContext?.pendencyId || '';
      if (!admissionId || !pendencyId) {
        throw Object.assign(
          new Error('Contexto da pendência ausente no payload serializado.'),
          { status: 400, code: 'INVALID_OFFLINE_PENDENCY_CONTEXT' }
        );
      }
      const res = await resolveAdmissionPendencyViaApi(
        admissionId,
        pendencyId,
        payload.body as Parameters<typeof resolveAdmissionPendencyViaApi>[2]
      );
      return {
        success: res.success,
        inmate: res.inmate,
        admission: res.admission,
        idempotentReplay: res.idempotentReplay
      };
    }
  }
}

export class OfflineSyncWorker {
  private deps: OfflineSyncWorkerDependencies;
  private listeners = new Set<() => void>();
  private workerInstanceId: string;
  private snapshot: OfflineSyncWorkerSnapshot = {
    isDraining: false,
    activeOperationId: null,
    authPaused: false,
    authPauseMessage: null,
    migrationBlocked: false,
    migrationBlockMessage: null,
    nextScheduledRetryAt: null,
    lastCycleAt: null
  };
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private isAcquirePending = false;
  private drainRequestedWhileBusy = false;
  private onlineHandler: (() => void) | null = null;

  constructor(deps?: Partial<OfflineSyncWorkerDependencies>) {
    this.workerInstanceId =
      deps?.workerInstanceId ||
      `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.deps = {
      store: (deps?.store ?? pnapStore) as OfflineSyncWorkerStoreBinding,
      refreshIdToken: deps?.refreshIdToken ?? ((force) => getFirebaseIdToken(force)),
      isOnline:
        deps?.isOnline ??
        (() => (typeof navigator === 'undefined' ? true : navigator.onLine)),
      isApiReady: deps?.isApiReady ?? isApiConfigured,
      executeMutation: deps?.executeMutation ?? defaultExecuteMutation,
      nowMs: deps?.nowMs ?? (() => Date.now()),
      scheduleTimeout: deps?.scheduleTimeout ?? ((fn, ms) => setTimeout(fn, ms)),
      clearScheduledTimeout: deps?.clearScheduledTimeout ?? ((h) => clearTimeout(h)),
      navigatorLocks: deps?.navigatorLocks
    };
  }

  getSnapshot(): OfflineSyncWorkerSnapshot {
    return { ...this.snapshot };
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore UI listener exceptions
      }
    });
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      this.deps.clearScheduledTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  resetWorkerState(): void {
    this.clearRetryTimer();
    this.isAcquirePending = false;
    this.drainRequestedWhileBusy = false;
    this.snapshot = {
      isDraining: false,
      activeOperationId: null,
      authPaused: false,
      authPauseMessage: null,
      migrationBlocked: false,
      migrationBlockMessage: null,
      nextScheduledRetryAt: null,
      lastCycleAt: this.snapshot.lastCycleAt
    };
    this.notify();
  }

  attachNetworkListeners(): () => void {
    if (typeof window === 'undefined') {
      return () => {};
    }
    this.detachNetworkListeners();
    this.onlineHandler = () => {
      void this.drainQueue({ forceDue: true });
    };
    window.addEventListener('online', this.onlineHandler);
    return () => this.detachNetworkListeners();
  }

  detachNetworkListeners(): void {
    if (typeof window !== 'undefined' && this.onlineHandler) {
      window.removeEventListener('online', this.onlineHandler);
      this.onlineHandler = null;
    }
  }

  scheduleNextBackoffCheck(uidOverride?: string): void {
    this.clearRetryTimer();
    const uid = uidOverride?.trim() || this.deps.store.getActiveSessionUid();
    if (!uid || this.snapshot.authPaused || this.deps.store.isOfflineQueueMigrationBlocked?.(uid)) {
      if (this.snapshot.nextScheduledRetryAt !== null) {
        this.snapshot = { ...this.snapshot, nextScheduledRetryAt: null };
        this.notify();
      }
      return;
    }
    const pendingWithRetry = this.deps.store
      .getOfflineSyncRecords(uid)
      .filter(
        (r) =>
          r.syncStatus === 'PENDING_SYNC' &&
          r.requestPayload &&
          typeof r.nextRetryAt === 'string'
      );

    if (pendingWithRetry.length === 0) {
      if (this.snapshot.nextScheduledRetryAt !== null) {
        this.snapshot = { ...this.snapshot, nextScheduledRetryAt: null };
        this.notify();
      }
      return;
    }

    let earliestMs = Infinity;
    let earliestIso: string | null = null;
    for (const rec of pendingWithRetry) {
      const ms = Date.parse(rec.nextRetryAt!);
      if (Number.isFinite(ms) && ms < earliestMs) {
        earliestMs = ms;
        earliestIso = rec.nextRetryAt!;
      }
    }
    if (!Number.isFinite(earliestMs) || !earliestIso) return;

    const delayMs = Math.max(50, earliestMs - this.deps.nowMs());
    this.snapshot = { ...this.snapshot, nextScheduledRetryAt: earliestIso };
    this.notify();
    this.retryTimer = this.deps.scheduleTimeout(() => {
      this.retryTimer = null;
      void this.drainQueue({ forceDue: false });
    }, delayMs);
  }

  async resumeAfterAuth(): Promise<{ processed: number; synced: number; pausedForAuth: boolean }> {
    this.snapshot = {
      ...this.snapshot,
      authPaused: false,
      authPauseMessage: null
    };
    this.notify();
    return this.drainQueue({ forceDue: true });
  }

  async retryOperationNow(
    operationId: string,
    options?: { regenerateOperationId?: boolean; conflictReviewConfirmed?: boolean }
  ): Promise<{ processed: number; synced: number; pausedForAuth: boolean }> {
    const updated = this.deps.store.prepareOfflineOperationForManualRetry(operationId, options);
    if (!updated) {
      return { processed: 0, synced: 0, pausedForAuth: this.snapshot.authPaused };
    }
    this.snapshot = {
      ...this.snapshot,
      authPaused: false,
      authPauseMessage: null
    };
    this.notify();
    return this.drainQueue({ forceDue: true, targetOperationId: updated.operationId });
  }

  discardOperation(operationId: string): boolean {
    const removed = this.deps.store.discardOfflineOperation(operationId);
    this.scheduleNextBackoffCheck();
    return removed;
  }

  async drainQueue(options?: {
    forceDue?: boolean;
    targetOperationId?: string;
    uidOverride?: string;
  }): Promise<{ processed: number; synced: number; pausedForAuth: boolean }> {
    const uid = options?.uidOverride?.trim() || this.deps.store.getActiveSessionUid();
    if (!uid || !this.deps.isApiReady()) {
      return { processed: 0, synced: 0, pausedForAuth: false };
    }

    if (this.snapshot.isDraining || this.isAcquirePending) {
      this.drainRequestedWhileBusy = true;
      return { processed: 0, synced: 0, pausedForAuth: this.snapshot.authPaused };
    }

    this.isAcquirePending = true;
    try {
      await this.deps.store.ensureOfflineQueueHydrated?.(uid);
      if (this.deps.store.getActiveSessionUid() !== uid) {
        return { processed: 0, synced: 0, pausedForAuth: false };
      }
      if (this.deps.store.isOfflineQueueMigrationBlocked?.(uid)) {
        const migStatus = this.deps.store.getOfflineQueueMigrationStatus?.(uid);
        this.snapshot = {
          ...this.snapshot,
          migrationBlocked: true,
          migrationBlockMessage:
            migStatus?.message ||
            'Migração da fila legada bloqueada; conclua a recuperação antes de sincronizar.'
        };
        this.notify();
        return { processed: 0, synced: 0, pausedForAuth: false };
      }

      if (this.snapshot.migrationBlocked) {
        this.snapshot = {
          ...this.snapshot,
          migrationBlocked: false,
          migrationBlockMessage: null
        };
      }

      if (!this.deps.isOnline()) {
        this.scheduleNextBackoffCheck(uid);
        return { processed: 0, synced: 0, pausedForAuth: this.snapshot.authPaused };
      }

      const leaseAdapter = this.deps.store.getOfflineQueueAsyncAdapter?.() ?? null;
      const lockOutcome = await runWithCrossTabUidSyncLock(
        {
          uid,
          ownerId: this.workerInstanceId,
          navigatorLocks: this.deps.navigatorLocks,
          leaseAdapter,
          nowMs: this.deps.nowMs
        },
        async () => {
        const nowMs = this.deps.nowMs();
        const candidates = this.deps.store.getOfflineSyncRecords(uid).filter((rec) => {
          if (rec.syncStatus !== 'PENDING_SYNC' || !rec.requestPayload) return false;
          if (rec.operationType === 'STAGE_ACTION') return false;
          if (options?.targetOperationId && rec.operationId !== options.targetOperationId) {
            return false;
          }
          if (!options?.forceDue && rec.nextRetryAt) {
            const dueMs = Date.parse(rec.nextRetryAt);
            if (Number.isFinite(dueMs) && dueMs > nowMs) {
              return false;
            }
          }
          return true;
        });

        if (candidates.length === 0) {
          this.scheduleNextBackoffCheck(uid);
          return { processed: 0, synced: 0, pausedForAuth: this.snapshot.authPaused };
        }

        this.clearRetryTimer();
        this.snapshot = {
          ...this.snapshot,
          isDraining: true,
          activeOperationId: null
        };
        this.notify();

        let processed = 0;
        let synced = 0;
        let pausedForAuth = false;

        try {
          // Refresh Firebase ID token proactively before draining queued mutations.
          let token: string | null = null;
          try {
            token = await this.deps.refreshIdToken(true);
          } catch (tokenErr) {
            const tokenClassified = classifyOfflineSyncError(tokenErr);
            if (tokenClassified.kind === 'AUTH_PAUSED') {
              pausedForAuth = true;
              this.snapshot = {
                ...this.snapshot,
                authPaused: true,
                authPauseMessage: tokenClassified.message
              };
              for (const rec of candidates) {
                this.deps.store.recordApiMutationOutcomeFailure({
                  uid,
                  operationId: rec.operationId,
                  operationType: rec.operationType as Exclude<
                    OfflineOperationSyncRecord['operationType'],
                    'STAGE_ACTION'
                  >,
                  requestPayload: rec.requestPayload,
                  error: tokenErr,
                  nowMs: this.deps.nowMs()
                });
              }
              return { processed: 0, synced: 0, pausedForAuth: true };
            }
            for (const rec of candidates) {
              this.deps.store.recordApiMutationOutcomeFailure({
                uid,
                operationId: rec.operationId,
                operationType: rec.operationType as Exclude<
                  OfflineOperationSyncRecord['operationType'],
                  'STAGE_ACTION'
                >,
                requestPayload: rec.requestPayload,
                error: tokenErr,
                nowMs: this.deps.nowMs()
              });
            }
            return { processed: 0, synced: 0, pausedForAuth: false };
          }

          if (!token) {
            const missingMsg =
              'Sessão expirada: reautentique-se ou confirme o PIN para retomar a sincronização da fila offline.';
            pausedForAuth = true;
            this.snapshot = {
              ...this.snapshot,
              authPaused: true,
              authPauseMessage: missingMsg
            };
            const authErr = Object.assign(new Error(missingMsg), {
              status: 401,
              code: 'FIREBASE_AUTH_REQUIRED'
            });
            for (const rec of candidates) {
              this.deps.store.recordApiMutationOutcomeFailure({
                uid,
                operationId: rec.operationId,
                operationType: rec.operationType as Exclude<
                  OfflineOperationSyncRecord['operationType'],
                  'STAGE_ACTION'
                >,
                requestPayload: rec.requestPayload,
                error: authErr,
                nowMs: this.deps.nowMs()
              });
            }
            return { processed: 0, synced: 0, pausedForAuth: true };
          }

          if (this.snapshot.authPaused) {
            this.snapshot = {
              ...this.snapshot,
              authPaused: false,
              authPauseMessage: null
            };
          }

          for (const rec of candidates) {
            if (!rec.requestPayload || rec.operationType === 'STAGE_ACTION') continue;
            // Stop draining immediately if UID changed mid-cycle (session switch / logout)
            if (this.deps.store.getActiveSessionUid() !== uid) {
              break;
            }
            this.snapshot = { ...this.snapshot, activeOperationId: rec.operationId };
            this.notify();
            processed += 1;

            try {
              const res = await this.deps.executeMutation(rec.requestPayload);
              const contract = validateOfflineMutationResponseContract(
                rec.requestPayload.kind,
                rec.operationId,
                res,
                rec.requestPayload.endpointContext
              );
              if (!contract.valid) {
                throw Object.assign(
                  new Error(
                    contract.message ||
                      'Confirmação do servidor inválida ou incompatível com o contrato PNAP.'
                  ),
                  {
                    status: 422,
                    code: contract.code || 'INVALID_SERVER_CONFIRMATION'
                  }
                );
              }
              if (res.inmate) {
                this.deps.store.upsertLiveInmate(res.inmate);
              }
              if (res.admission) {
                this.deps.store.upsertLiveAdmission(res.admission);
              }
              this.deps.store.markOfflineOperationSynced(
                rec.operationId,
                {
                  admissionId: contract.admissionId || res.admission?.admissionId || rec.admissionId,
                  inmateId: contract.inmateId || res.inmate?.inmateId || rec.inmateId
                },
                uid
              );
              synced += 1;
            } catch (err) {
              const classified = this.deps.store.recordApiMutationOutcomeFailure({
                uid,
                operationId: rec.operationId,
                operationType: rec.operationType,
                targetId: rec.targetId,
                admissionId: rec.admissionId,
                inmateId: rec.inmateId,
                pendencyId: rec.pendencyId,
                payloadHash: rec.payloadHash,
                summaryLabel: rec.summaryLabel,
                requestPayload: rec.requestPayload,
                error: err,
                nowMs: this.deps.nowMs()
              });
              if (classified.kind === 'AUTH_PAUSED') {
                pausedForAuth = true;
                this.snapshot = {
                  ...this.snapshot,
                  authPaused: true,
                  authPauseMessage: classified.message
                };
                break;
              }
            }
          }
        } finally {
          this.snapshot = {
            ...this.snapshot,
            isDraining: false,
            activeOperationId: null,
            lastCycleAt: new Date(this.deps.nowMs()).toISOString()
          };
          this.notify();
          this.scheduleNextBackoffCheck(uid);
        }

        return { processed, synced, pausedForAuth };
      }
      );

      if (!lockOutcome.acquired) {
        // Outra aba/instância detém o lock exclusivo para este UID; não duplicar envio.
        this.scheduleNextBackoffCheck(uid);
        return { processed: 0, synced: 0, pausedForAuth: this.snapshot.authPaused };
      }

      return lockOutcome.result;
    } finally {
      this.isAcquirePending = false;
      const shouldRedrain =
        this.drainRequestedWhileBusy &&
        !this.snapshot.authPaused &&
        this.deps.store.getActiveSessionUid() === uid;
      if (shouldRedrain) {
        this.drainRequestedWhileBusy = false;
        queueMicrotask(() => {
          if (this.deps.store.getActiveSessionUid() === uid) {
            void this.drainQueue({ forceDue: false, uidOverride: uid });
          }
        });
      } else {
        this.drainRequestedWhileBusy = false;
      }
    }
  }
}

export const offlineSyncWorker = new OfflineSyncWorker();
