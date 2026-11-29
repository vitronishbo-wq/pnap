import type {
  ClinicalReferralPriority,
  HealthAlertSummary,
  Inmate,
  InitialScreeningStatus,
  UserRole
} from '../types/pnap';

export const OPERATIONAL_DIET_OPTIONS: Array<{ code: string; label: string }> = [
  { code: '', label: 'Regime Alimentar Comum (Sem restrição)' },
  {
    code: 'DIETA_HIPOSSODICA_CONTROLADA',
    label: 'Dieta Controlada — Redução de Sal (Código Operacional)'
  },
  {
    code: 'DIETA_CONTROLADA_SEM_ACUCAR',
    label: 'Dieta Controlada — Sem Açúcar (Código Operacional)'
  },
  {
    code: 'DIETA_PASTOSA_ASSISTIDA',
    label: 'Dieta Pastosa / Mastigação Assistida'
  },
  {
    code: 'DIETA_RELIGIOSA_CULTURAL',
    label: 'Restrição Alimentar Cultural / Religiosa'
  }
];

export const OPERATIONAL_ALLERGY_OPTIONS: Array<{ code: string; label: string }> = [
  { code: '', label: 'Nenhuma alergia grave sinalizada na entrada' },
  {
    code: 'ALERGIA_ALIMENTAR_SINTOMATICA',
    label: 'Alergia Alimentar Sinalizada (Cozinha / Alojamento)'
  },
  {
    code: 'ALERGIA_MEDICAMENTOSA_RESERVADA',
    label: 'Alergia Medicamentosa Sinalizada (Detalhe em Sigilo Clínico)'
  },
  {
    code: 'RISCO_ANAFILAXIA_IMEDIATA',
    label: 'Risco Anafilático Crítico (Encaminhamento Saúde Imediato)'
  }
];

export const CLINICAL_REFERRAL_LABELS: Record<ClinicalReferralPriority, string> = {
  ROTINA_24H: 'Rotina — Exame Médico Obrigatório (até 72h NEP)',
  PRIORITARIO_6H: 'Prioritário — Avaliação de Saúde (< 6h)',
  URGENTE_IMEDIATO: 'Urgente Imediato — Encaminhamento Direto à Enfermaria'
};

export const INITIAL_SCREENING_STATUS_LABELS: Record<InitialScreeningStatus, string> = {
  PENDENTE_AVALIACAO_CLINICA: 'Pendente Exame Médico (SLA 72h)',
  TRIAGEM_OPERACIONAL_CONCLUIDA: 'Triagem Operacional Concluída',
  AVALIADO_SAUDE: 'Avaliado pela Equipa de Saúde'
};

const PROHIBITED_CLINICAL_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\b(hiv|vih|sida|aids|soropositiv[oa]?)\b/i, label: 'VIH/SIDA' },
  { regex: /\b(tuberculose|bacilo|bk|escarro)\b/i, label: 'Tuberculose' },
  { regex: /\b(hepatite|sifilis|sífilis|gonorreia)\b/i, label: 'Doença infecciosa' },
  { regex: /\b(esquizofreni[ae]|psicose|bipolar|depress[aã]o|psiquiatr\w*)\b/i, label: 'Diagnóstico psiquiátrico' },
  { regex: /\b(epilepsia|convuls[oõ]es|diabetes|hipertens[aã]o|cancro|tumor|leucemia|cardiopati\w*|asma)\b/i, label: 'Patologia clínica' },
  { regex: /\b(insulina|antiretrovir\w*|antirretrovir\w*|arv|haloperidol|diazepam|benzodiazep\w*|psicotr[oó]pic\w*|penicilina)\b/i, label: 'Medicação/Terapêutica' },
  { regex: /\b(cd4|carga\s*viral|cid[\s-]*10|diagn[oó]stic[oa]|patologia)\b/i, label: 'Termo clínico reservado' }
];

export function detectClinicalConfidentialityViolation(
  inputs: Array<string | undefined>
): { violated: boolean; matchedLabels: string[] } {
  const combined = inputs
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' ');
  if (!combined) {
    return { violated: false, matchedLabels: [] };
  }
  const matchedLabels: string[] = [];
  for (const rule of PROHIBITED_CLINICAL_PATTERNS) {
    if (rule.regex.test(combined)) {
      matchedLabels.push(rule.label);
    }
  }
  return {
    violated: matchedLabels.length > 0,
    matchedLabels: Array.from(new Set(matchedLabels))
  };
}

export function formatOperationalAlertLabel(codeOrValue: string): string {
  const trimmed = String(codeOrValue || '').trim();
  if (!trimmed) return '';
  const dietHit = OPERATIONAL_DIET_OPTIONS.find((o) => o.code === trimmed);
  if (dietHit) return dietHit.label;
  const allergyHit = OPERATIONAL_ALLERGY_OPTIONS.find((o) => o.code === trimmed);
  if (allergyHit) return allergyHit.label;
  return trimmed;
}

export function computeRecommendedReferralPriority(params: {
  suicideRisk?: boolean;
  infectiousRisk?: boolean;
  mobilityRestricted?: boolean;
  allergyFlags?: string[];
  requested?: ClinicalReferralPriority;
}): ClinicalReferralPriority {
  const allergies = params.allergyFlags || [];
  const hasCriticalRisk =
    Boolean(params.suicideRisk) ||
    Boolean(params.infectiousRisk) ||
    allergies.includes('RISCO_ANAFILAXIA_IMEDIATA');
  if (hasCriticalRisk) {
    return 'URGENTE_IMEDIATO';
  }
  if (
    params.requested === 'URGENTE_IMEDIATO' ||
    params.requested === 'PRIORITARIO_6H' ||
    Boolean(params.mobilityRestricted) ||
    allergies.includes('ALERGIA_MEDICAMENTOSA_RESERVADA')
  ) {
    return params.requested === 'URGENTE_IMEDIATO' ? 'URGENTE_IMEDIATO' : 'PRIORITARIO_6H';
  }
  return params.requested || 'ROTINA_24H';
}

export function validateAndBuildOperationalHealthAlerts(
  raw: Partial<HealthAlertSummary> | undefined,
  options: {
    requireConfidentialityAck?: boolean;
    callerRole?: UserRole;
    nowIso?: string;
  } = {}
):
  | { ok: true; alerts: HealthAlertSummary }
  | { ok: false; code: string; message: string } {
  const allergyFlags = Array.isArray(raw?.allergyFlags)
    ? raw.allergyFlags.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
    : [];
  const dietFlags = Array.isArray(raw?.dietFlags)
    ? raw.dietFlags.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
    : [];

  const dlp = detectClinicalConfidentialityViolation([...allergyFlags, ...dietFlags]);
  if (dlp.violated) {
    return {
      ok: false,
      code: 'CLINICAL_SECRECY_VIOLATION',
      message: `Violação de Sigilo Clínico bloqueada: os campos operacionais de triagem não podem conter diagnósticos, patologias ou medicação (${dlp.matchedLabels.join(', ')}). Registe apenas códigos operacionais e encaminhe à Equipa de Saúde (HEALTH_SPECIALIST).`
    };
  }

  if (options.requireConfidentialityAck && raw?.confidentialityAcknowledged !== true) {
    return {
      ok: false,
      code: 'CONFIDENTIALITY_ACK_REQUIRED',
      message:
        'Confirme a declaração obrigatória de sigilo clínico antes de finalizar a triagem operacional inicial.'
    };
  }

  const infectiousRisk = Boolean(raw?.infectiousRisk);
  const suicideRisk = Boolean(raw?.suicideRisk);
  const mobilityRestricted = Boolean(raw?.mobilityRestricted);
  const priority = computeRecommendedReferralPriority({
    suicideRisk,
    infectiousRisk,
    mobilityRestricted,
    allergyFlags,
    requested: raw?.clinicalReferralPriority
  });
  const dateOnly = (options.nowIso || new Date().toISOString()).split('T')[0];

  return {
    ok: true,
    alerts: {
      hasActiveAlerts:
        infectiousRisk ||
        suicideRisk ||
        mobilityRestricted ||
        allergyFlags.length > 0 ||
        dietFlags.length > 0,
      infectiousRisk,
      suicideRisk,
      mobilityRestricted,
      allergyFlags,
      dietFlags,
      specialUnitRecommended: Boolean(raw?.specialUnitRecommended || infectiousRisk),
      clinicalReferralPriority: priority,
      initialScreeningStatus:
        raw?.initialScreeningStatus ||
        (options.callerRole === 'HEALTH_SPECIALIST'
          ? 'AVALIADO_SAUDE'
          : 'PENDENTE_AVALIACAO_CLINICA'),
      confidentialityAcknowledged: Boolean(raw?.confidentialityAcknowledged ?? true),
      lastTriagedAt: raw?.lastTriagedAt || dateOnly
    }
  };
}

export function redactHealthSummaryForViewer(
  inmate: Inmate,
  viewerRole: UserRole
): {
  isClinician: boolean;
  bloodTypeDisplay: string;
  chronicDiseases: string[];
  dailyMedication: string[];
  mentalHealthDisplay: string;
  isolationProtocolLabel: string;
  allergyDisplayList: string[];
  dietDisplayList: string[];
  screeningStatusLabel: string;
  referralPriorityLabel: string;
} {
  const isClinician = viewerRole === 'HEALTH_SPECIALIST';
  const rawAllergies = inmate.healthAlerts?.allergyFlags || (isClinician ? inmate.health?.allergies : []) || [];
  const rawDiet = inmate.healthAlerts?.dietFlags || (inmate.health?.dietaryRestrictions ? [inmate.health.dietaryRestrictions] : []);
  const screeningStatus =
    inmate.healthAlerts?.initialScreeningStatus || 'PENDENTE_AVALIACAO_CLINICA';
  const referralPriority =
    inmate.healthAlerts?.clinicalReferralPriority || 'ROTINA_24H';

  return {
    isClinician,
    bloodTypeDisplay: isClinician ? inmate.health?.bloodType || 'N/D' : '[Reservado a Saúde]',
    chronicDiseases: isClinician ? inmate.health?.chronicDiseases || [] : [],
    dailyMedication: isClinician ? inmate.health?.dailyMedication || [] : [],
    mentalHealthDisplay: isClinician
      ? inmate.health?.mentalHealthStatus || 'Sem notas psiquiátricas'
      : '[SIGILO CLÍNICO — ACESSO RESTRITO A HEALTH_SPECIALIST]',
    isolationProtocolLabel: inmate.healthAlerts?.infectiousRisk
      ? 'Isolamento Preventivo (Protocolo Alojamento)'
      : 'Alojamento Comum',
    allergyDisplayList: rawAllergies.map(formatOperationalAlertLabel).filter(Boolean),
    dietDisplayList: rawDiet.map(formatOperationalAlertLabel).filter(Boolean),
    screeningStatusLabel: INITIAL_SCREENING_STATUS_LABELS[screeningStatus],
    referralPriorityLabel: CLINICAL_REFERRAL_LABELS[referralPriority]
  };
}
