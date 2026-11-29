import type {
  Inmate,
  JudicialProcess,
  LegalStatus,
  PnapUser,
  ProvinceId,
  RecaptureCapturingOrgan,
  RecaptureDocumentsBundle,
  RecaptureReentryMode,
  RecaptureStructuredPayload,
  SentenceLiquidationRecalculation
} from '../types/pnap';
import { canApproveExitLicenseAsDirector } from './exitLicenseWorkflow';
import {
  computeSentenceLiquidation,
  computeUniqueDetractionForProcesses,
  computeUniqueEscapeDaysForProcesses
} from './penalDeadlinesEngine';

export const RECAPTURE_REENTRY_MODE_LABELS: Record<RecaptureReentryMode, string> = {
  CAPTURA_FORCA: 'Captura por Força Policial / Prisional',
  APRESENTACAO_VOLUNTARIA: 'Apresentação Voluntária do Evadido'
};

export const RECAPTURE_ORGAN_LABELS: Record<RecaptureCapturingOrgan, string> = {
  POLICIA_NACIONAL: 'Polícia Nacional (PN)',
  SIC: 'Serviço de Investigação Criminal (SIC)',
  SERVICOS_PRISIONAIS: 'Serviços Prisionais (PNAP)'
};

function toDateOnly(iso?: string): string {
  if (!iso) return '';
  return iso.trim().slice(0, 10);
}

export function computeWholeDaysBetween(startIso?: string, endIso?: string): number {
  const sStr = toDateOnly(startIso);
  const eStr = toDateOnly(endIso);
  if (!sStr || !eStr) return 0;
  const sMs = new Date(`${sStr}T00:00:00Z`).getTime();
  const eMs = new Date(`${eStr}T00:00:00Z`).getTime();
  if (Number.isNaN(sMs) || Number.isNaN(eMs)) return 0;
  return Math.max(0, Math.floor((eMs - sMs) / 86400000));
}

export function addDaysToIsoDate(dateStr: string, daysToAdd: number): string {
  const clean = toDateOnly(dateStr);
  const baseMs = clean ? new Date(`${clean}T00:00:00Z`).getTime() : NaN;
  if (Number.isNaN(baseMs)) {
    return new Date(Date.now() + daysToAdd * 86400000).toISOString().split('T')[0];
  }
  return new Date(baseMs + daysToAdd * 86400000).toISOString().split('T')[0];
}

function isValidIsoDateOnly(val?: string): boolean {
  const clean = toDateOnly(val);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  return !Number.isNaN(new Date(`${clean}T00:00:00Z`).getTime());
}

export function resolveEscapeDateForInmate(inmate: Inmate): string {
  const candidate =
    toDateOnly(inmate.lastExitDate) ||
    toDateOnly(inmate.activePass?.returnDueAt) ||
    toDateOnly(inmate.lastMovementAt) ||
    new Date().toISOString().split('T')[0];
  return isValidIsoDateOnly(candidate) ? candidate : new Date().toISOString().split('T')[0];
}

export function calculatePenaltyLiquidationOnRecapture(
  inmate: Inmate,
  processes: JudicialProcess[],
  escapeDateIso: string,
  captureDateIso: string,
  actorName: string,
  homologatedByDirector?: string
): SentenceLiquidationRecalculation {
  const todayIso = new Date().toISOString().split('T')[0];
  const escapeDate = isValidIsoDateOnly(escapeDateIso) ? toDateOnly(escapeDateIso) : todayIso;
  const captureDate = isValidIsoDateOnly(captureDateIso) ? toDateOnly(captureDateIso) : todayIso;
  const daysInEscape = computeWholeDaysBetween(escapeDate, captureDate);

  const activeProcesses = processes.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
  const condemnedProc = activeProcesses.find(
    (p) => p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO'
  );

  const consolidatedStatus: LegalStatus =
    inmate.consolidatedLegalStatus ||
    condemnedProc?.legalStatus ||
    inmate.legal.legalStatus;

  const isCondemned =
    consolidatedStatus === 'CONDENADO' ||
    consolidatedStatus === 'TRANSITO_EM_JULGADO' ||
    Boolean(condemnedProc);

  const rawYears = condemnedProc?.totalSentenceYears ?? inmate.legal.totalSentenceYears ?? 0;
  const rawMonths = condemnedProc?.totalSentenceMonths ?? inmate.legal.totalSentenceMonths ?? 0;
  const extraMonths =
    rawYears > 0 && rawMonths >= rawYears * 12 ? rawMonths - rawYears * 12 : rawMonths;
  const extraDays = condemnedProc?.totalSentenceDays ?? inmate.legal.totalSentenceDays ?? 0;
  const totalSentenceMonths = rawYears * 12 + extraMonths;

  const sentenceStartDate = toDateOnly(
    condemnedProc?.startDate ||
      inmate.admission?.sentenceCountStartDate ||
      inmate.admission?.admissionDate ||
      escapeDate
  ) || escapeDate;

  const servedDaysBeforeEscape = computeWholeDaysBetween(sentenceStartDate, escapeDate);

  if (!isCondemned || (totalSentenceMonths <= 0 && extraDays <= 0)) {
    return {
      liquidationId: `liq-${Date.now()}`,
      sentenceStartDate,
      escapeDate,
      captureDate,
      daysInEscape,
      servedDaysBeforeEscape,
      isCondemnedSentence: false,
      calculatedAt: new Date().toISOString(),
      calculatedBy: actorName,
      ...(homologatedByDirector ? { homologatedByDirector } : {})
    };
  }

  const baseDetraction = computeUniqueDetractionForProcesses(
    condemnedProc ? [condemnedProc] : activeProcesses,
    inmate.legal.diasDetracao || 0
  ).totalUniqueDays;
  const prevEscapeDays = computeUniqueEscapeDaysForProcesses(
    condemnedProc ? [condemnedProc] : activeProcesses,
    inmate.legal.diasFuga || 0
  );
  const pardonDays = condemnedProc?.diasPerdao ?? inmate.legal.diasPerdao ?? 0;
  const crimeInadmissivelLc =
    condemnedProc?.crimeInadmissivelLc ?? inmate.legal.crimeInadmissivelLc;
  const crimeGraveTwoThirds =
    condemnedProc?.crimeGraveTwoThirds ?? inmate.legal.crimeGraveTwoThirds;

  const prevLiq = computeSentenceLiquidation({
    startDate: sentenceStartDate,
    penaAnos: rawYears,
    penaMeses: extraMonths,
    penaDias: extraDays,
    diasDetracao: baseDetraction,
    diasFuga: prevEscapeDays,
    diasPerdao: pardonDays,
    crimeInadmissivelLc,
    crimeGraveTwoThirds
  });

  const nextLiq = computeSentenceLiquidation({
    startDate: sentenceStartDate,
    penaAnos: rawYears,
    penaMeses: extraMonths,
    penaDias: extraDays,
    diasDetracao: baseDetraction,
    diasFuga: prevEscapeDays + daysInEscape,
    diasPerdao: pardonDays,
    crimeInadmissivelLc,
    crimeGraveTwoThirds
  });

  return {
    liquidationId: `liq-${Date.now()}`,
    sentenceStartDate,
    escapeDate,
    captureDate,
    daysInEscape,
    servedDaysBeforeEscape,
    isCondemnedSentence: true,
    previousQuarterDate: prevLiq.dataLicenca14 || prevLiq.dataTermoPena,
    newQuarterDate: nextLiq.dataLicenca14 || nextLiq.dataTermoPena,
    previousHalfDate: prevLiq.dataLc || prevLiq.dataTermoPena,
    newHalfDate: nextLiq.dataLc || nextLiq.dataTermoPena,
    previousTwoThirdsDate: prevLiq.twoThirdsDate || prevLiq.dataTermoPena,
    newTwoThirdsDate: nextLiq.twoThirdsDate || nextLiq.dataTermoPena,
    previousEndDate: prevLiq.dataTermoPena,
    newEndDate: nextLiq.dataTermoPena,
    calculatedAt: new Date().toISOString(),
    calculatedBy: actorName,
    ...(homologatedByDirector ? { homologatedByDirector } : {})
  };
}

export function validateRecapturePayload(
  inmate: Inmate,
  targetProvinceId: ProvinceId | string,
  targetEstablishmentId: string,
  payload: Partial<RecaptureStructuredPayload> & { identityValidated?: boolean }
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const custody =
    inmate.custodyState ||
    (inmate.currentStatus === 'ATIVO'
      ? 'ATIVO_NA_UNIDADE'
      : inmate.currentStatus === 'TRANSFERIDO'
      ? 'EM_TRANSITO_TRANSFERENCIA'
      : inmate.currentStatus);

  if (custody === 'FALECIDO' || inmate.isTerminalClosure) {
    errors.push(`FUR ${inmate.profile.matricula} possui ÓBITO confirmado. Reingresso bloqueado.`);
  } else if (custody !== 'EVADIDO') {
    errors.push(
      `Captura / Reingresso só é permitido para recluso em estado EVADIDO (atual: ${custody}).`
    );
  }

  if (!targetProvinceId?.trim() || !targetEstablishmentId?.trim()) {
    errors.push('Província e estabelecimento de recolha são obrigatórios.');
  }
  if (!payload.identityValidated) {
    errors.push('Confirme a validação de identidade biométrica/documental na mesma FUR.');
  }

  // Bloco A — Identificação & Captura
  if (
    payload.reentryMode !== 'CAPTURA_FORCA' &&
    payload.reentryMode !== 'APRESENTACAO_VOLUNTARIA'
  ) {
    errors.push('Selecione a modalidade de reingresso (Captura ou Apresentação Voluntária).');
  }
  if (!payload.capturedAt?.trim()) {
    errors.push('Indique a data e hora exata da captura ou apresentação.');
  }
  if (!payload.captureProvince?.trim() || !payload.captureMunicipality?.trim()) {
    errors.push('Indique o local de captura (província e município).');
  }
  if (
    payload.capturingOrgan !== 'POLICIA_NACIONAL' &&
    payload.capturingOrgan !== 'SIC' &&
    payload.capturingOrgan !== 'SERVICOS_PRISIONAIS'
  ) {
    errors.push('Selecione o órgão captor (Polícia Nacional, SIC ou Serviços Prisionais).');
  }
  if (!payload.escortOfficer?.trim()) {
    errors.push('Indique o oficial/agente responsável pela entrega ou escolta.');
  }
  if (!payload.documentNumber?.trim()) {
    errors.push('Informe o N.º do Auto de Captura / Ofício de Entrega.');
  }
  if (!payload.attachmentRef?.trim()) {
    errors.push('Informe a referência/anexo digital do Auto de Captura ou Apresentação.');
  }
  if (payload.committedNewCrime) {
    if (
      !payload.newCrimeProcessNumber?.trim() ||
      !payload.newCrimeCourt?.trim() ||
      !payload.newCrimeCategory?.trim() ||
      !payload.newCrimePreventiveWarrantRef?.trim()
    ) {
      errors.push(
        'Novo crime cometido durante a evasão ("cadeia a cadeia"): preencha N.º Processo, Tribunal, Tipologia e N.º do Mandado de Prisão Preventiva.'
      );
    }
  }

  // Bloco B — Ordem Interna + Saúde (Art. 13.º NEP)
  if (!payload.personalSearchCompleted) {
    errors.push('Registo obrigatório de revista pessoal de segurança (Art. 13.º NEP).');
  }
  if (!payload.seizedPropertySummary?.trim()) {
    errors.push('Preencha o inventário de bens/valores apreendidos na reentrada (ou «Sem bens»).');
  }
  if (!payload.medicalExamCompleted) {
    errors.push('Exame médico imediato obrigatório na reentrada após fuga (Art. 13.º NEP).');
  }
  if (!payload.medicalReportNumber?.trim() || !payload.medicalFindings?.trim()) {
    errors.push('Preencha o N.º do Boletim Clínico de Reentrada e o registo de integridade física/lesões.');
  }

  // Bloco C — Disciplina, Licenças & Regime
  if (!payload.disciplinaryCaseRef?.trim()) {
    errors.push('Referência do Processo Disciplinar por Falta Grave (Art. 171.º–175.º NEP) é obrigatória.');
  }
  if (
    payload.regimePlaced !== 'FECHADO' &&
    payload.regimePlaced !== 'OBSERVACAO_SEGURANCA'
  ) {
    errors.push('Bloqueio de Regime: após evasão o recluso não pode regressar a regime aberto/semiaberto (exige Regime Fechado / Observação de Segurança).');
  }
  if (!payload.licenseBlockedUntilCouncilDecision) {
    errors.push('Confirme a suspensão automática de Licenças de Saída até nova deliberação do Conselho Técnico.');
  }

  return { valid: errors.length === 0, errors };
}

export function validateExitLicenseReturnPayload(
  user: PnapUser,
  inmate: Inmate,
  input: {
    outcome: 'NO_PRAZO' | 'ATRASO_JUSTIFICADO' | 'APRESENTACAO_VOLUNTARIA' | 'CAPTURA';
    documentNumber: string;
    authorityOrEscort: string;
    identityValidated?: boolean;
    justificationReason?: string;
    justificationProofRef?: string;
    directorApproved?: boolean;
  }
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const custody =
    inmate.custodyState ||
    (inmate.currentStatus === 'ATIVO' ? 'ATIVO_NA_UNIDADE' : inmate.currentStatus);

  if (custody === 'EVADIDO') {
    errors.push(
      'Esta licença já foi convertida em EVASÃO (Art. 76.º). Utilize o fluxo completo de Captura de Evadido.'
    );
  } else if (custody !== 'EM_PASSE_EXTRAPENAL' && custody !== 'NAO_RETORNADO_PASSE') {
    errors.push(`Estado inválido para retorno de licença de saída: ${custody}.`);
  }

  if (!input.documentNumber?.trim() || !input.authorityOrEscort?.trim()) {
    errors.push('Informe o N.º do Termo/Auto de Regresso e o oficial/escolta.');
  }
  if (input.identityValidated === false) {
    errors.push('Confirme a validação de identidade na consulta nacional.');
  }

  if (input.outcome === 'ATRASO_JUSTIFICADO') {
    if (!input.justificationReason?.trim() || !input.justificationProofRef?.trim()) {
      errors.push(
        'Atraso Justificado (força maior): informe o motivo comprovado e a referência do documento justificativo (ex.: boletim de internamento hospitalar).'
      );
    }
    const dirPerm = canApproveExitLicenseAsDirector(
      user,
      inmate.provinceId,
      inmate.establishmentId
    );
    if (!dirPerm.allowed || !input.directorApproved) {
      errors.push(
        'Atraso Justificado exige obrigatoriamente validação/despacho expresso do Diretor do Estabelecimento Prisional (Art. 76.º).'
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

export function buildRecaptureOfficialDocuments(
  inmate: Inmate,
  targetEstName: string,
  targetProvName: string,
  originEstName: string,
  originProvName: string,
  payload: RecaptureStructuredPayload,
  liquidation: SentenceLiquidationRecalculation
): RecaptureDocumentsBundle {
  const year = new Date().getUTCFullYear();
  const provCode = String(inmate.provinceId || 'AO').slice(0, 3).toUpperCase();
  const suffix = String(Date.now()).slice(-5);

  const isTransferReentry = Boolean(payload.isTransferReentry);
  const reentryModeLabel = RECAPTURE_REENTRY_MODE_LABELS[payload.reentryMode];
  const organLabel = RECAPTURE_ORGAN_LABELS[payload.capturingOrgan];

  const captureSummary = [
    `${reentryModeLabel} em ${payload.capturedAt.replace('T', ' ').slice(0, 16)} (${payload.captureMunicipality}, ${payload.captureProvince}).`,
    `Órgão: ${organLabel} · Escolta/Entrega: ${payload.escortOfficer}.`,
    `Auto/Ofício N.º ${payload.documentNumber} (Anexo: ${payload.attachmentRef}).`,
    isTransferReentry
      ? `Reingresso com Transferência Automática para ${targetEstName} (${targetProvName}) — origem da evasão: ${originEstName} (${originProvName}).`
      : `Reativação da mesma FUR/Matrícula ${inmate.profile.matricula} em ${targetEstName} (${targetProvName}).`
  ].join(' ');

  const medicalSummary = `Exame médico imediato (${payload.medicalReportNumber}): ${
    payload.injuriesDetected ? 'Lesões/sinais detetados' : 'Sem lesões visíveis'
  } · ${payload.medicalFindings}. Revista pessoal concluída; espólio/bens: ${payload.seizedPropertySummary}.`;

  const disciplinaryAndRegimeSummary = `Processo Disciplinar por Falta Grave aberto (${payload.disciplinaryCaseRef}). Colocação imediata em Pavilhão de Segurança / Observação (${payload.regimePlaced}) · Proibido regresso automático a regime aberto/semiaberto. Licenças de saída suspensas até nova deliberação do Conselho Técnico.`;

  const newCrimeSummary = payload.committedNewCrime
    ? `Novo crime cometido durante a evasão ("Cadeia a Cadeia"): Processo ${payload.newCrimeProcessNumber} · ${payload.newCrimeCourt} · ${payload.newCrimeCategory} · Mandado Prisão Preventiva ${payload.newCrimePreventiveWarrantRef}.`
    : undefined;

  return {
    bundleId: `rec-docs-${Date.now()}`,
    generatedAt: new Date().toISOString(),
    autoReingressoNumber: `ARE-${provCode}-${year}-${suffix}`,
    certidaoLiquidacaoNumber: `CLP-${provCode}-${year}-${suffix}`,
    oficioTribunalPgrNumber: `OFTP-${provCode}-${year}-${suffix}`,
    cancelamentoMandadoNumber: `OCMC-${provCode}-${year}-${suffix}`,
    inmateFullName: inmate.profile.fullName,
    matricula: inmate.profile.matricula,
    biNumber: inmate.profile.biNumber || 'N/D',
    establishmentName: targetEstName,
    provinceName: targetProvName,
    originEscapeUnitLabel: `${originEstName} (${originProvName})`,
    isTransferReentry,
    reentryModeLabel,
    captureSummary,
    liquidation,
    medicalSummary,
    disciplinaryAndRegimeSummary,
    ...(newCrimeSummary ? { newCrimeSummary } : {})
  };
}
