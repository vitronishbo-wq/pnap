import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Trash2,
  WifiOff,
  X
} from 'lucide-react';
import type {
  OfflineOperationSyncRecord,
  OfflineQueueMigrationStatus
} from '../../types/pnap';
import type { OfflineSyncWorkerSnapshot } from '../../services/offlineSyncWorker';

interface OfflineSyncQueuePanelProps {
  records: OfflineOperationSyncRecord[];
  workerSnapshot: OfflineSyncWorkerSnapshot;
  migrationStatus?: OfflineQueueMigrationStatus | null;
  apiActive: boolean;
  isOnline: boolean;
  drawerOpen: boolean;
  onToggleDrawer: (open: boolean) => void;
  onDrainNow: () => void;
  onRetryOperation: (
    operationId: string,
    regenerateOperationId?: boolean,
    conflictReviewConfirmed?: boolean
  ) => void;
  onDiscardOperation: (operationId: string) => void;
  onRequestReauth?: () => void;
  onRetryMigration?: () => void;
  onExportBlockedLegacyQueue?: () => string | null;
  onAcknowledgeBlockedLegacyQueue?: (confirmed: boolean) => void;
}

function formatTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const OfflineSyncQueuePanel: React.FC<OfflineSyncQueuePanelProps> = ({
  records,
  workerSnapshot,
  migrationStatus,
  apiActive,
  isOnline,
  drawerOpen,
  onToggleDrawer,
  onDrainNow,
  onRetryOperation,
  onDiscardOperation,
  onRequestReauth,
  onRetryMigration,
  onExportBlockedLegacyQueue,
  onAcknowledgeBlockedLegacyQueue
}) => {
  const [reviewingConflictOpId, setReviewingConflictOpId] = useState<string | null>(null);
  const [conflictConfirmedByOpId, setConflictConfirmedByOpId] = useState<Record<string, boolean>>({});
  const [confirmDiscardOpId, setConfirmDiscardOpId] = useState<string | null>(null);
  const [legacyBackupConfirmed, setLegacyBackupConfirmed] = useState(false);

  const pendingRecords = records.filter((r) => r.syncStatus === 'PENDING_SYNC');
  const failedRecords = records.filter((r) => r.syncStatus === 'SYNC_FAILED');
  const actionableCount = pendingRecords.length + failedRecords.length;
  const isMigrationBlocked = migrationStatus?.state === 'BLOCKED';

  if (
    actionableCount === 0 &&
    !workerSnapshot.authPaused &&
    !isMigrationBlocked &&
    !drawerOpen
  ) {
    return null;
  }

  const handleDownloadLegacyBackup = () => {
    const json = onExportBlockedLegacyQueue?.();
    if (!json || typeof document === 'undefined') return;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pnap-fila-legada-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {(actionableCount > 0 || workerSnapshot.authPaused || isMigrationBlocked) && (
        <div
          className={`px-3 py-1.5 rounded-xl text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0 border ${
            isMigrationBlocked
              ? 'bg-rose-950/90 border-rose-500/70 text-rose-100'
              : workerSnapshot.authPaused
              ? 'bg-amber-950/85 border-amber-500/60 text-amber-100'
              : failedRecords.length > 0
              ? 'bg-rose-950/80 border-rose-500/50 text-rose-100'
              : 'bg-blue-950/80 border-blue-500/50 text-blue-100'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
            {isMigrationBlocked ? (
              <ShieldAlert className="w-3.5 h-3.5 text-rose-300 shrink-0" />
            ) : workerSnapshot.authPaused ? (
              <KeyRound className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : !isOnline ? (
              <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : workerSnapshot.isDraining ? (
              <RefreshCw className="w-3.5 h-3.5 text-blue-300 animate-spin shrink-0" />
            ) : failedRecords.length > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
            ) : (
              <Clock className="w-3.5 h-3.5 text-blue-300 shrink-0" />
            )}

            <span className="font-semibold">
              {isMigrationBlocked
                ? 'Bloqueio de Segurança na Migração da Fila Legada: abra o painel para recuperação guiada (dados preservados).'
                : workerSnapshot.authPaused
                ? `Sincronização pausada (sessão expirada): ${actionableCount} operação(ões) preservadas na fila.`
                : !isOnline
                ? `Modo Offline: ${pendingRecords.length} pendente(s) · reenvio automático ao recuperar rede.`
                : workerSnapshot.isDraining
                ? `A sincronizar fila offline (${pendingRecords.length} pendente(s))...`
                : failedRecords.length > 0
                ? `${failedRecords.length} falha(s)/conflito(s) na fila offline${
                    pendingRecords.length > 0 ? ` · ${pendingRecords.length} pendente(s)` : ''
                  }.`
                : `${pendingRecords.length} operação(ões) pendente(s) de sincronização.`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isMigrationBlocked && workerSnapshot.authPaused && onRequestReauth ? (
              <button
                type="button"
                onClick={onRequestReauth}
                className="px-2.5 py-0.5 rounded-md bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-100 font-semibold cursor-pointer"
              >
                Reautenticar
              </button>
            ) : (
              !isMigrationBlocked &&
              pendingRecords.length > 0 &&
              apiActive &&
              isOnline && (
                <button
                  type="button"
                  disabled={workerSnapshot.isDraining}
                  onClick={onDrainNow}
                  className="px-2.5 py-0.5 rounded-md bg-blue-600/80 hover:bg-blue-500 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${workerSnapshot.isDraining ? 'animate-spin' : ''}`}
                  />
                  <span>Sincronizar</span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => onToggleDrawer(!drawerOpen)}
              className="px-2.5 py-0.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-600/70 text-slate-100 font-semibold cursor-pointer"
            >
              {isMigrationBlocked ? 'Recuperar Fila' : `Gerir Fila (${actionableCount})`}
            </button>
          </div>
        </div>
      )}

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-2xl bg-[#0b192c] border border-blue-800/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-4 py-3 bg-[#10233f] border-b border-blue-800/80 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <RefreshCw
                    className={`w-4 h-4 text-blue-400 ${
                      workerSnapshot.isDraining ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Fila Operacional Offline (IndexedDB · Isolada por UID)</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Registos minimizados (sem imagens/PII em resumo) com operationId estável até confirmação estrita do servidor.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleDrawer(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Fechar fila offline"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {isMigrationBlocked && migrationStatus && (
                <div className="p-3.5 rounded-xl bg-rose-950/75 border border-rose-500/70 text-rose-100 text-xs space-y-2.5">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="font-bold">
                        Migração para IndexedDB bloqueada ({migrationStatus.code || 'MIGRATION_BLOCKED'})
                      </div>
                      <p className="text-[11px] text-rose-200/90 leading-relaxed">
                        {migrationStatus.message}
                      </p>
                      {migrationStatus.blockedOperationIds &&
                        migrationStatus.blockedOperationIds.length > 0 && (
                          <div className="text-[10px] font-mono bg-rose-950/80 border border-rose-700/60 px-2 py-1 rounded-md break-all">
                            IDs preservados: {migrationStatus.blockedOperationIds.join(', ')}
                          </div>
                        )}
                    </div>
                  </div>

                  {migrationStatus.recoverySteps && migrationStatus.recoverySteps.length > 0 && (
                    <ol className="list-decimal list-inside space-y-1 text-[11px] text-rose-100/95 bg-black/25 p-2.5 rounded-lg border border-rose-800/50">
                      {migrationStatus.recoverySteps.map((step, idx) => (
                        <li key={idx} className="leading-snug">
                          {step}
                        </li>
                      ))}
                    </ol>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {onRetryMigration && (
                      <button
                        type="button"
                        onClick={onRetryMigration}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Tentar Migrar Novamente</span>
                      </button>
                    )}
                    {onExportBlockedLegacyQueue && (
                      <button
                        type="button"
                        onClick={handleDownloadLegacyBackup}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exportar Cópia JSON</span>
                      </button>
                    )}
                  </div>

                  {onAcknowledgeBlockedLegacyQueue && (
                    <div className="pt-2 border-t border-rose-800/60 space-y-2">
                      <label className="flex items-start gap-2 text-[11px] text-rose-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={legacyBackupConfirmed}
                          onChange={(e) => setLegacyBackupConfirmed(e.target.checked)}
                          className="mt-0.5 rounded border-rose-400"
                        />
                        <span>
                          Confirmo que exportei a cópia de segurança e conferi os operationId no Livro de Entrada / FUR antes de libertar a chave legada.
                        </span>
                      </label>
                      <button
                        type="button"
                        disabled={!legacyBackupConfirmed}
                        onClick={() => {
                          onAcknowledgeBlockedLegacyQueue(legacyBackupConfirmed);
                          setLegacyBackupConfirmed(false);
                        }}
                        className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-40"
                      >
                        Libertar Fila Legada após Backup
                      </button>
                    </div>
                  )}
                </div>
              )}

              {workerSnapshot.authPaused && (
                <div className="p-3 rounded-xl bg-amber-950/70 border border-amber-500/60 text-amber-100 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <KeyRound className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">Sessão expirada — fila pausada com segurança</div>
                      <div className="text-[11px] text-amber-200/90 mt-0.5">
                        {workerSnapshot.authPauseMessage ||
                          'Nenhuma operação foi descartada. Confirme o seu PIN ou conta Google para retomar o envio.'}
                      </div>
                    </div>
                  </div>
                  {onRequestReauth && (
                    <button
                      type="button"
                      onClick={onRequestReauth}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Reautenticar Agora
                    </button>
                  )}
                </div>
              )}

              {actionableCount === 0 && !isMigrationBlocked ? (
                <div className="p-6 rounded-xl bg-slate-900/60 border border-slate-800 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                  <div className="text-sm font-semibold text-white">
                    Sem operações pendentes ou com erro
                  </div>
                  <div className="text-xs text-slate-400">
                    Todos os registos confirmados pelo servidor foram removidos da fila local.
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {records
                    .filter((r) => r.syncStatus !== 'SYNCED')
                    .map((rec) => {
                      const isActive = workerSnapshot.activeOperationId === rec.operationId;
                      const isFailed = rec.syncStatus === 'SYNC_FAILED';
                      const isReviewing = reviewingConflictOpId === rec.operationId;
                      const isConflictConfirmed = Boolean(conflictConfirmedByOpId[rec.operationId]);
                      const isConfirmingDiscard = confirmDiscardOpId === rec.operationId;
                      const isConflictOrLegacy =
                        rec.httpStatus === 409 ||
                        rec.errorCode === 'IDEMPOTENCY_CONFLICT' ||
                        rec.errorCode === 'OPERATION_ID_CONFLICT' ||
                        rec.errorCode === 'LEGACY_OPERATION_REQUIRES_REVIEW';

                      return (
                        <div
                          key={rec.operationId}
                          className={`p-3 rounded-xl border text-xs space-y-2 ${
                            isFailed
                              ? 'bg-rose-950/35 border-rose-500/50'
                              : 'bg-[#10233f]/70 border-blue-800/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="font-bold text-white truncate">
                                {rec.summaryLabel || rec.operationType}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono truncate">
                                ID: {rec.operationId} · Tentativas: {rec.attempts}
                                {rec.httpStatus ? ` · HTTP ${rec.httpStatus}` : ''}
                                {rec.errorCode ? ` (${rec.errorCode})` : ''}
                              </div>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide shrink-0 ${
                                isActive
                                  ? 'bg-blue-500/30 text-blue-200 border border-blue-400/50'
                                  : isFailed
                                  ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                                  : rec.failureKind === 'AUTH_PAUSED'
                                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                                  : 'bg-blue-900/50 text-blue-200 border border-blue-700/50'
                              }`}
                            >
                              {isActive
                                ? 'A ENVIAR...'
                                : isFailed
                                ? 'SYNC_FAILED'
                                : rec.failureKind === 'AUTH_PAUSED'
                                ? 'PAUSADO (AUTH)'
                                : 'PENDING_SYNC'}
                            </span>
                          </div>

                          {rec.lastError && (
                            <div
                              className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                                isFailed
                                  ? 'bg-rose-950/60 border-rose-700/50 text-rose-200'
                                  : 'bg-slate-900/80 border-slate-700/70 text-slate-300'
                              }`}
                            >
                              {rec.lastError}
                            </div>
                          )}

                          {rec.syncStatus === 'PENDING_SYNC' && rec.nextRetryAt && (
                            <div className="text-[10px] text-blue-300 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              <span>
                                Próxima tentativa automática (backoff):{' '}
                                {formatTimeShort(rec.nextRetryAt)}
                              </span>
                            </div>
                          )}

                          {isReviewing && (
                            <div className="p-2.5 rounded-lg bg-amber-950/50 border border-amber-500/50 text-amber-100 space-y-2 text-[11px]">
                              <div className="font-bold flex items-center gap-1.5">
                                <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                <span>Revisão Obrigatória de Conflito ({rec.errorCode || rec.httpStatus || 'API'})</span>
                              </div>
                              <p className="text-amber-200/90 leading-relaxed">
                                {rec.errorCode === 'LEGACY_OPERATION_REQUIRES_REVIEW'
                                  ? 'Registo legado sem payloadHash: o servidor bloqueou o replay automático por segurança. Confirme no Livro de Entrada / FUR se o ato original já foi gravado antes de gerar um novo operationId.'
                                  : isConflictOrLegacy
                                  ? 'Conflito HTTP 409 / idempotência: o sistema nunca duplica automaticamente a operação. Verifique primeiro na FUR se já consta gravada antes de autorizar um novo operationId.'
                                  : 'A operação foi rejeitada pelo servidor. Pode tentar reenviar com o mesmo operationId ou confirmar a revisão antes de gerar um novo identificador.'}
                              </p>

                              {rec.requestPayload && (
                                <label className="flex items-start gap-2 text-[11px] text-amber-100 bg-black/25 p-2 rounded-md border border-amber-700/50 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={isConflictConfirmed}
                                    onChange={(e) =>
                                      setConflictConfirmedByOpId((prev) => ({
                                        ...prev,
                                        [rec.operationId]: e.target.checked
                                      }))
                                    }
                                    className="mt-0.5 rounded border-amber-400"
                                  />
                                  <span>
                                    Confirmo que conferi no Livro de Entrada / FUR e que esta operação ainda não foi gravada (autorizar novo operationId).
                                  </span>
                                </label>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                {rec.requestPayload && (
                                  <button
                                    type="button"
                                    disabled={
                                      !isConflictConfirmed ||
                                      workerSnapshot.isDraining ||
                                      !apiActive ||
                                      isMigrationBlocked
                                    }
                                    onClick={() => {
                                      setReviewingConflictOpId(null);
                                      setConflictConfirmedByOpId((prev) => {
                                        const next = { ...prev };
                                        delete next[rec.operationId];
                                        return next;
                                      });
                                      onRetryOperation(rec.operationId, true, true);
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer disabled:opacity-40"
                                  >
                                    Confirmar e Reenviar com Novo ID
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewingConflictOpId(null);
                                    setConflictConfirmedByOpId((prev) => {
                                      const next = { ...prev };
                                      delete next[rec.operationId];
                                      return next;
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                                >
                                  Fechar Revisão
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                            {rec.requestPayload && (
                              <button
                                type="button"
                                disabled={
                                  isActive ||
                                  workerSnapshot.isDraining ||
                                  !apiActive ||
                                  !isOnline ||
                                  isMigrationBlocked
                                }
                                onClick={() => onRetryOperation(rec.operationId, false, false)}
                                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Reenviar</span>
                              </button>
                            )}

                            {isFailed && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = isReviewing ? null : rec.operationId;
                                  setReviewingConflictOpId(next);
                                  if (!next) {
                                    setConflictConfirmedByOpId((prev) => {
                                      const copy = { ...prev };
                                      delete copy[rec.operationId];
                                      return copy;
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/50 text-amber-200 font-semibold text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <ShieldAlert className="w-3 h-3" />
                                <span>Rever conflito</span>
                              </button>
                            )}

                            {isConfirmingDiscard ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDiscardOpId(null);
                                    onDiscardOperation(rec.operationId);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  Confirmar Descarte
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDiscardOpId(null)}
                                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isActive}
                                onClick={() => setConfirmDiscardOpId(rec.operationId)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-600/60 text-slate-300 hover:text-rose-200 font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Descartar</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
