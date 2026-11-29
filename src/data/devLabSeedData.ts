/**
 * PNAP — Massa de Dados Sintética Exclusiva do Ambiente de Desenvolvimento
 * ------------------------------------------------------------------------
 * AVISO: Estes dados são 100% fictícios e existem exclusivamente na memória do
 * Laboratório de Arquivos (ambiente DEV). Nunca são gravados na base oficial.
 * Total: 50 Fichas Únicas (FUR) distribuídas pelas 21 Províncias (RDPA 2024)
 * cobrindo as 9 categorias operacionais/históricas e os 12 cenários obrigatórios.
 */

import type {
  AdmissionCycle,
  CustodyState,
  ExitModality,
  ExtrapenalPassInfo,
  HealthAlertSummary,
  Inmate,
  InmateIncident,
  JudicialProcess,
  JudicialRecidivismStatus,
  LegacyCustodyStatus,
  LegalStatus,
  MovementRecord,
  ProvinceId,
  TransferRecord
} from '../types/pnap';
import { PROVINCES_DATA } from './mockPnapData';

function buildDemoAvatarDataUri(fullName: string, accentHex = '#1d4ed8'): string {
  const parts = fullName.trim().split(/\s+/);
  const initials = `${parts[0]?.[0] || 'R'}${parts[parts.length - 1]?.[0] || 'P'}`.toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="18" fill="#0b192c"/><circle cx="60" cy="60" r="48" fill="${accentHex}" fill-opacity="0.22" stroke="${accentHex}" stroke-width="2"/><text x="60" y="68" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="34" font-weight="700" fill="#e2e8f0">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const DEFAULT_EST_BY_PROVINCE: Record<ProvinceId, string> = {
  luanda: 'comarca-viana',
  icolo_e_bengo: 'ep-icolo_e_bengo-1',
  bengo: 'ep-bengo-1',
  cuanza_norte: 'ep-cuanza_norte-1',
  cuanza_sul: 'ep-cuanza_sul-1',
  malanje: 'ep-malanje-1',
  uige: 'ep-uige-1',
  zaire: 'ep-zaire-1',
  cabinda: 'ep-cabinda-1',
  lunda_norte: 'ep-lunda_norte-1',
  lunda_sul: 'ep-lunda_sul-1',
  benguela: 'comarca-cavaco',
  huambo: 'penitenciaria-huambo',
  bie: 'ep-bie-1',
  moxico: 'ep-moxico-1',
  moxico_leste: 'ep-moxico_leste-1',
  huila: 'ep-huila-1',
  namibe: 'ep-namibe-1',
  cunene: 'ep-cunene-1',
  cuando: 'ep-cuando-1',
  cubango: 'ep-cubango-1'
};

interface SeedSpec {
  inmateId: string;
  matricula: string;
  biNumber: string;
  fullName: string;
  alias?: string;
  gender: 'M' | 'F';
  dateOfBirth: string;
  fatherName: string;
  motherName: string;
  neighborhood: string;
  provinceId: ProvinceId;
  establishmentId?: string;
  cellId?: string;
  custodyState: CustodyState;
  legalStatus: Exclude<LegalStatus, 'EXTINTO'>;
  consolidatedLegalStatus: LegalStatus;
  crimeCategory: string;
  penalCodeArticle: string;
  processNumber: string;
  courtName: string;
  sentenceYears?: number;
  sentenceMonths?: number;
  lastExitModality?: ExitModality;
  lastExitDate?: string;
  lastExitDocumentNumber?: string;
  reentryCount?: number;
  judicialRecidivismStatus?: JudicialRecidivismStatus;
  isTerminalClosure?: boolean;
  deceasedConfirmedAt?: string;
  deceasedCertificateNumber?: string;
  activePass?: ExtrapenalPassInfo;
  pendingTransferTo?: { provinceId: ProvinceId; establishmentId: string; escort: string };
  biometricHash?: string;
  healthAlerts?: Partial<HealthAlertSummary>;
  chronicDiseases?: string[];
  dailyMedication?: string[];
  mentalHealthStatus?: string;
  extraCycles?: AdmissionCycle[];
  extraProcesses?: Array<{
    processNumber: string;
    courtName: string;
    crimeCategory: string;
    legalStatus: LegalStatus;
    sentenceYears?: number;
    sentenceMonths?: number;
    isActive: boolean;
    suspendedForParole?: boolean;
    paroleAlvaraNumber?: string;
    paroleDate?: string;
    extintionReason?: string;
    extintionDate?: string;
    transitDate?: string;
  }>;
  incidents?: InmateIncident[];
  accentHex?: string;
}

function mapCustodyToLegacy(custodyState: CustodyState): LegacyCustodyStatus {
  switch (custodyState) {
    case 'FALECIDO':
      return 'FALECIDO';
    case 'EVADIDO':
      return 'EVADIDO';
    case 'LIBERTADO':
      return 'LIBERTADO';
    case 'EM_TRANSITO_TRANSFERENCIA':
      return 'TRANSFERIDO';
    default:
      return 'ATIVO';
  }
}

function buildSeedBundle(specs: SeedSpec[]) {
  const inmates: Inmate[] = [];
  const processesByInmate: Record<string, JudicialProcess[]> = {};
  const transfers: TransferRecord[] = [];
  const movements: MovementRecord[] = [];

  for (const s of specs) {
    const estId = s.establishmentId || DEFAULT_EST_BY_PROVINCE[s.provinceId];
    const provName = PROVINCES_DATA[s.provinceId]?.name || s.provinceId;
    const cellId =
      s.custodyState === 'LIBERTADO' || s.custodyState === 'FALECIDO' || s.custodyState === 'EVADIDO'
        ? 'DESALOCADA'
        : s.cellId || `CEL-${s.matricula.slice(-3)}`;

    const transferId = s.pendingTransferTo ? `trf-lab-${s.inmateId}` : undefined;

    const procList: JudicialProcess[] =
      s.extraProcesses && s.extraProcesses.length > 0
        ? s.extraProcesses.map((p, idx) => ({
            processId: `proc-${s.inmateId}-${idx + 1}`,
            inmateId: s.inmateId,
            provinceId: s.provinceId,
            establishmentId: estId,
            processNumber: p.processNumber,
            courtName: p.courtName,
            crimeCategory: p.crimeCategory,
            penalCodeArticle: s.penalCodeArticle,
            legalStatus: p.legalStatus,
            regime: p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO' ? 'FECHADO' : undefined,
            transitDate: p.transitDate,
            totalSentenceYears: p.sentenceYears || 0,
            totalSentenceMonths: (p.sentenceYears || 0) * 12 + (p.sentenceMonths || 0),
            startDate: '2024-03-10',
            endOfSentenceDate: p.sentenceYears ? '2029-03-10' : undefined,
            isActive: p.isActive,
            suspendedForParole: p.suspendedForParole,
            paroleAlvaraNumber: p.paroleAlvaraNumber,
            paroleDate: p.paroleDate,
            extintionReason: p.extintionReason,
            extintionDate: p.extintionDate,
            updatedAt: '2026-10-15T10:00:00Z',
            updatedBy: 'Sistema Laboratório PNAP'
          }))
        : [
            {
              processId: `proc-${s.inmateId}-1`,
              inmateId: s.inmateId,
              provinceId: s.provinceId,
              establishmentId: estId,
              processNumber: s.processNumber,
              courtName: s.courtName,
              crimeCategory: s.crimeCategory,
              penalCodeArticle: s.penalCodeArticle,
              legalStatus: s.consolidatedLegalStatus,
              regime: s.legalStatus === 'CONDENADO' ? 'FECHADO' : undefined,
              totalSentenceYears: s.sentenceYears || 0,
              totalSentenceMonths: (s.sentenceYears || 0) * 12 + (s.sentenceMonths || 0),
              startDate: '2024-04-12',
              isActive: s.consolidatedLegalStatus !== 'EXTINTO' && s.custodyState !== 'FALECIDO',
              suspendedForParole: s.lastExitModality === 'LIBERDADE_CONDICIONAL',
              paroleAlvaraNumber:
                s.lastExitModality === 'LIBERDADE_CONDICIONAL' ? s.lastExitDocumentNumber : undefined,
              paroleDate:
                s.lastExitModality === 'LIBERDADE_CONDICIONAL' ? s.lastExitDate : undefined,
              extintionReason:
                s.consolidatedLegalStatus === 'EXTINTO' ? 'Cumprimento / Decisão Judicial' : undefined,
              extintionDate:
                s.consolidatedLegalStatus === 'EXTINTO' ? s.lastExitDate : undefined,
              updatedAt: '2026-10-15T10:00:00Z',
              updatedBy: 'Sistema Laboratório PNAP'
            }
          ];

    processesByInmate[s.inmateId] = procList;
    const activeProcCount = procList.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO').length;

    const cycles: AdmissionCycle[] = s.extraCycles || [
      {
        cycleId: `cyc-${s.inmateId}-1`,
        cycleNumber: 1,
        entryReason: 'PRIMEIRA_ADMISSAO',
        entryDate: '2024-04-12',
        exitDate:
          s.custodyState === 'LIBERTADO' ||
          s.custodyState === 'FALECIDO' ||
          s.custodyState === 'EVADIDO'
            ? s.lastExitDate || '2025-11-10'
            : undefined,
        exitReason: s.lastExitModality,
        exitDocumentNumber: s.lastExitDocumentNumber,
        provinceId: s.provinceId,
        establishmentId: estId,
        processNumbers: procList.map((p) => p.processNumber),
        status:
          s.custodyState === 'EVADIDO'
            ? 'INTERROMPIDO_EVASAO'
            : s.custodyState === 'EM_PASSE_EXTRAPENAL' || s.custodyState === 'NAO_RETORNADO_PASSE'
            ? 'SUSPENSO_PASSE'
            : s.custodyState === 'LIBERTADO' || s.custodyState === 'FALECIDO'
            ? 'ENCERRADO'
            : 'ATIVO',
        registeredBy: 'Controlo Penal Demo'
      }
    ];

    const inmate: Inmate = {
      inmateId: s.inmateId,
      provinceId: s.provinceId,
      establishmentId: estId,
      pavilionId:
        s.custodyState === 'LIBERTADO' || s.custodyState === 'FALECIDO' || s.custodyState === 'EVADIDO'
          ? 'DESALOCADO'
          : 'pav-a',
      blockId:
        s.custodyState === 'LIBERTADO' || s.custodyState === 'FALECIDO' || s.custodyState === 'EVADIDO'
          ? 'DESALOCADO'
          : 'blk-1',
      cellId,
      profile: {
        inmateId: s.inmateId,
        matricula: s.matricula,
        biNumber: s.biNumber,
        fullName: s.fullName,
        alias: s.alias,
        dateOfBirth: s.dateOfBirth,
        gender: s.gender,
        fatherName: s.fatherName,
        motherName: s.motherName,
        emergencyContact: {
          name: `${s.motherName} (Familiar)`,
          relationship: 'Mãe / Familiar',
          phone: '+244 923 000 111'
        },
        neighborhood: s.neighborhood,
        provinceOfOrigin: provName,
        photoUrl: buildDemoAvatarDataUri(s.fullName, s.accentHex || '#1d4ed8')
      },
      admission: {
        admissionId: `adm-${s.inmateId}-1`,
        admissionDate: cycles[0].entryDate,
        processNumber: s.processNumber,
        courtName: s.courtName,
        mandateNumber: `MAND-LAB-${s.matricula.slice(-3)}`,
        custodyReason: s.crimeCategory,
        initialPavilionId: 'pav-a',
        intakeOfficer: 'Oficial Controlo Penal Demo'
      },
      legal: {
        legalStatus: s.legalStatus,
        crimeCategory: s.crimeCategory,
        penalCodeArticle: s.penalCodeArticle,
        totalSentenceYears: s.sentenceYears || 0,
        totalSentenceMonths: (s.sentenceYears || 0) * 12 + (s.sentenceMonths || 0),
        timeServedMonths: s.sentenceYears ? 14 : 6,
        remissionEarnedMonths: s.sentenceYears ? 2 : 0,
        eligibleParoleDate: s.sentenceYears ? '2027-06-01' : 'Aguardando Sentença',
        endOfSentenceDate: s.sentenceYears ? '2029-04-12' : 'Em instrução'
      },
      health: {
        bloodType: 'O+',
        chronicDiseases: s.chronicDiseases || ['Hipertensão arterial controlada (sigilo clínico)'],
        allergies: ['Sem alergias registadas'],
        dailyMedication: s.dailyMedication || ['Losartana 50mg / dia'],
        mentalHealthStatus: s.mentalHealthStatus || 'Acompanhamento clínico regular estável',
        lastMedicalCheckup: '2026-10-01',
        dietaryRestrictions: s.healthAlerts?.dietFlags?.[0] || 'Geral'
      },
      rehabilitation: {
        jobAssignment:
          s.custodyState === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA'
            ? 'Brigada Produtiva Externa'
            : 'Oficina de Formação',
        educationLevel: '9ª Classe',
        coursesEnrolled: ['Formação Técnico-Profissional'],
        meritPoints: 72,
        conductClassification: 'BOM',
        riskLevel: s.custodyState === 'EVADIDO' ? 'ALTO' : 'MEDIO'
      },
      disciplinary: {
        infractionsCount: s.custodyState === 'EVADIDO' ? 1 : 0,
        sanctionHistory: []
      },
      incidents: s.incidents || [],
      postInstitutional: {
        reintegrationPlanStatus: 'EM_ANALISE',
        familyShelterConfirmed: true,
        vocationalRecommendation: 'Integração laboral supervisionada'
      },
      documents: [
        {
          documentId: `doc-${s.inmateId}-1`,
          title: `Guia de Condução · ${s.processNumber}`,
          type: 'GUIA_CONDUCAO',
          uploadDate: cycles[0].entryDate,
          fileSize: '1.1 MB (LAB)'
        }
      ],
      visitors: [
        {
          visitorId: `vis-${s.inmateId}-1`,
          fullName: s.motherName,
          biNumber: `VIS-${s.matricula.slice(-4)}`,
          phone: '+244 923 555 200',
          relationship: 'Mãe',
          status: 'AUTORIZADO',
          registeredAt: '2025-01-15',
          registeredBy: 'Portaria Demo'
        }
      ],
      visits: [],
      currentStatus: mapCustodyToLegacy(s.custodyState),
      version: 1,
      custodyState: s.custodyState,
      consolidatedLegalStatus: s.consolidatedLegalStatus,
      activeProcessesCount: activeProcCount,
      identityLockKey: `lab-lock-${s.inmateId}`,
      healthAlerts: {
        hasActiveAlerts: Boolean(s.healthAlerts?.infectiousRisk || s.healthAlerts?.dietFlags?.length),
        infectiousRisk: Boolean(s.healthAlerts?.infectiousRisk),
        suicideRisk: Boolean(s.healthAlerts?.suicideRisk),
        mobilityRestricted: Boolean(s.healthAlerts?.mobilityRestricted),
        allergyFlags: s.healthAlerts?.allergyFlags || [],
        dietFlags: s.healthAlerts?.dietFlags || [],
        lastTriagedAt: '2026-10-01'
      },
      pendingTransferId: transferId,
      lastMovementAt: '2026-11-10T09:00:00Z',
      updatedAt: '2026-11-10T09:00:00Z',
      updatedBy: 'Laboratório PNAP DEV',
      admissionCycles: cycles,
      reentryCount: s.reentryCount || Math.max(0, cycles.length - 1),
      lastExitModality: s.lastExitModality,
      lastExitDate: s.lastExitDate,
      lastExitDocumentNumber: s.lastExitDocumentNumber,
      activePass: s.activePass,
      judicialRecidivismStatus: s.judicialRecidivismStatus || 'PRIMARIO',
      deceasedConfirmedAt: s.deceasedConfirmedAt,
      deceasedCertificateNumber: s.deceasedCertificateNumber,
      isTerminalClosure: Boolean(s.isTerminalClosure),
      fieldAuditTrail: [],
      biometricRef: {
        status: s.biometricHash ? 'DISPONIVEL_DEMO' : 'PENDENTE',
        templateHash: s.biometricHash,
        capturedAt: s.biometricHash ? cycles[0].entryDate : undefined
      },
      isDemoSeed: true
    };

    inmates.push(inmate);

    if (s.pendingTransferTo && transferId) {
      transfers.push({
        transferId,
        inmateId: s.inmateId,
        inmateName: s.fullName,
        matricula: s.matricula,
        originProvinceId: s.provinceId,
        originEstablishmentId: estId,
        destinationProvinceId: s.pendingTransferTo.provinceId,
        destinationEstablishmentId: s.pendingTransferTo.establishmentId,
        requestDate: '2026-11-18',
        status: 'EM_TRANSITO',
        stage: 'DISPATCHED',
        dispatchedAt: '2026-11-18T07:30:00Z',
        dispatchedBy: 'Comando Provincial Origem (Demo)',
        justification: `Transferência operacional interprovincial · ${s.processNumber}`,
        securityEscort: s.pendingTransferTo.escort,
        authorizedBy: 'Direcção Geral PNAP (Demo)'
      });
    }

    if (s.custodyState === 'HOSPITALIZADO_EXTERNO') {
      movements.push({
        movementId: `mov-${s.inmateId}-hosp`,
        inmateId: s.inmateId,
        provinceId: s.provinceId,
        establishmentId: estId,
        type: 'HOSPITALIZACAO_EXTERNA',
        documentNumber: `GUIA-MED-${s.matricula.slice(-3)}`,
        authorityOrEscort: 'Escolta Sanitária PNAP',
        destinationLabel: 'Hospital Geral de Referência',
        reserveOriginCell: true,
        timestamp: '2026-11-16T11:00:00Z',
        registeredByUid: 'usr-health-demo',
        registeredByName: 'Serviços Médicos Demo'
      });
    } else if (s.custodyState === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA') {
      movements.push({
        movementId: `mov-${s.inmateId}-prod`,
        inmateId: s.inmateId,
        provinceId: s.provinceId,
        establishmentId: estId,
        type: 'SAIDA_ATIVIDADE_PRODUTIVA',
        documentNumber: `ORD-PROD-${s.matricula.slice(-3)}`,
        authorityOrEscort: 'Equipa Brigada Agrícola / Obras',
        destinationLabel: 'Polo Produtivo Externo Autorizado',
        reserveOriginCell: true,
        timestamp: '2026-11-19T06:45:00Z',
        registeredByUid: 'usr-op-demo',
        registeredByName: 'Chefia Laboral Demo'
      });
    }
  }

  return { inmates, processesByInmate, transfers, movements };
}

const DEV_LAB_SPECS: SeedSpec[] = [
  // =========================================================================
  // CATEGORIA 1: DETIDOS SOLTOS (6 registos · inclui caso 1 + homónimo p/ dúvida)
  // =========================================================================
  {
    inmateId: 'lab-det-01',
    matricula: 'LAB-DET-01',
    biNumber: '009991001LA041',
    fullName: 'Bento Manuel Cangombe',
    alias: 'Bentinho',
    gender: 'M',
    dateOfBirth: '1993-04-12',
    fatherName: 'Manuel João Cangombe',
    motherName: 'Rosa Helena Cangombe',
    neighborhood: 'Cazenga, Rua 7 (Demo)',
    provinceId: 'luanda',
    custodyState: 'LIBERTADO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Furto Qualificado (Arquivado)',
    penalCodeArticle: 'Art. 393º CPA',
    processNumber: 'PROC-LAB-2024/101',
    courtName: 'Tribunal da Comarca de Viana',
    lastExitModality: 'LIBERDADE_PROVISORIA',
    lastExitDate: '2025-10-14',
    lastExitDocumentNumber: 'ALV-PROV-101/25',
    biometricHash: 'BIO-LAB-991001-CANGOMBE',
    accentHex: '#0284c7'
  },
  {
    inmateId: 'lab-det-02',
    matricula: 'LAB-DET-02',
    biNumber: '009991002IE042',
    fullName: 'Carlos Alberto Mussungo',
    gender: 'M',
    dateOfBirth: '1990-08-22',
    fatherName: 'Alberto Mussungo',
    motherName: 'Teresa Domingas Mussungo',
    neighborhood: 'Catete Centro (Demo)',
    provinceId: 'icolo_e_bengo',
    custodyState: 'LIBERTADO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Ofensa à Integridade Física Simples',
    penalCodeArticle: 'Art. 159º CPA',
    processNumber: 'PROC-LAB-2024/102',
    courtName: 'Tribunal de Icolo e Bengo',
    lastExitModality: 'ABSOLVICAO',
    lastExitDate: '2025-12-03',
    lastExitDocumentNumber: 'ALV-ABS-102/25',
    accentHex: '#0284c7'
  },
  {
    inmateId: 'lab-det-03',
    matricula: 'LAB-DET-03',
    biNumber: '009991003BG043',
    fullName: 'Helena Isabel Francisco',
    gender: 'F',
    dateOfBirth: '1995-02-19',
    fatherName: 'Francisco Mateus',
    motherName: 'Ana Isabel Pedro',
    neighborhood: 'Caxito Bairro 3 (Demo)',
    provinceId: 'bengo',
    custodyState: 'LIBERTADO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Burla Simples (Extinto por Acordo)',
    penalCodeArticle: 'Art. 417º CPA',
    processNumber: 'PROC-LAB-2024/103',
    courtName: 'Tribunal do Bengo',
    lastExitModality: 'LIBERDADE_PROVISORIA',
    lastExitDate: '2026-01-19',
    lastExitDocumentNumber: 'ALV-PROV-103/26',
    accentHex: '#0284c7'
  },
  {
    inmateId: 'lab-det-04',
    matricula: 'LAB-DET-04',
    biNumber: '009991004CN044',
    fullName: 'Sérgio Filipe Quimoma',
    gender: 'M',
    dateOfBirth: '1988-11-09',
    fatherName: 'Filipe Quimoma',
    motherName: 'Joana Manuel',
    neighborhood: 'Ndalatando Kipata (Demo)',
    provinceId: 'cuanza_norte',
    custodyState: 'LIBERTADO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Receptação Culposa',
    penalCodeArticle: 'Art. 430º CPA',
    processNumber: 'PROC-LAB-2024/104',
    courtName: 'Tribunal do Cuanza Norte',
    lastExitModality: 'ABSOLVICAO',
    lastExitDate: '2026-03-08',
    lastExitDocumentNumber: 'ALV-ABS-104/26',
    accentHex: '#0284c7'
  },
  {
    inmateId: 'lab-det-05',
    matricula: 'LAB-DET-05',
    biNumber: '009991005CS045',
    fullName: 'Sebastião Joaquim Kamba',
    alias: 'Seba Kamba',
    gender: 'M',
    dateOfBirth: '1989-07-15',
    fatherName: 'Joaquim Kamba António',
    motherName: 'Maria Luciana Kamba',
    neighborhood: 'Sumbe Chingo (Demo)',
    provinceId: 'cuanza_sul',
    custodyState: 'LIBERTADO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Desacato / Resistência',
    penalCodeArticle: 'Art. 332º CPA',
    processNumber: 'PROC-LAB-2024/105',
    courtName: 'Tribunal do Cuanza Sul',
    lastExitModality: 'LIBERDADE_PROVISORIA',
    lastExitDate: '2026-04-20',
    lastExitDocumentNumber: 'ALV-PROV-105/26',
    accentHex: '#0284c7'
  },
  {
    // Registo lookalike sem BI confirmado (Caso 10: Correspondência Duvidosa)
    inmateId: 'lab-det-06',
    matricula: 'LAB-DUV-01',
    biNumber: 'PENDENTE',
    fullName: 'Sebastião J. Camba',
    gender: 'M',
    dateOfBirth: '1989-07-19',
    fatherName: 'Joaquim Camba',
    motherName: 'Luciana Kamba',
    neighborhood: 'Porto Amboim (Demo)',
    provinceId: 'cuanza_sul',
    custodyState: 'LIBERTADO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Contrabando Aduaneiro Menor',
    penalCodeArticle: 'Art. 440º CPA',
    processNumber: 'PROC-LAB-2024/106',
    courtName: 'Tribunal do Cuanza Sul',
    lastExitModality: 'LIBERDADE_PROVISORIA',
    lastExitDate: '2026-02-11',
    lastExitDocumentNumber: 'ALV-PROV-106/26',
    accentHex: '#0284c7'
  },

  // =========================================================================
  // CATEGORIA 2: CONDENADOS SOLTOS (5 registos · LC + Cumprimento de Pena)
  // =========================================================================
  {
    inmateId: 'lab-con-01',
    matricula: 'LAB-CON-01',
    biNumber: '009992001HB041',
    fullName: 'Domingos Xavier Tchipunda',
    alias: 'Xavi',
    gender: 'M',
    dateOfBirth: '1986-09-21',
    fatherName: 'Xavier Tchipunda',
    motherName: 'Beatriz Kalunga',
    neighborhood: 'São João, Huambo (Demo)',
    provinceId: 'huambo',
    custodyState: 'LIBERTADO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Roubo em Via Pública',
    penalCodeArticle: 'Art. 401º CPA',
    processNumber: 'PROC-LAB-2023/201',
    courtName: 'Tribunal da Comarca do Huambo',
    sentenceYears: 4,
    lastExitModality: 'LIBERDADE_CONDICIONAL',
    lastExitDate: '2026-05-02',
    lastExitDocumentNumber: 'ALV-LC-201/26',
    extraProcesses: [
      {
        processNumber: 'PROC-LAB-2023/201',
        courtName: 'Tribunal da Comarca do Huambo',
        crimeCategory: 'Roubo em Via Pública',
        legalStatus: 'CONDENADO',
        sentenceYears: 4,
        transitDate: '2023-11-18',
        isActive: false,
        suspendedForParole: true,
        paroleAlvaraNumber: 'ALV-LC-201/26',
        paroleDate: '2026-05-02'
      }
    ],
    accentHex: '#7c3aed'
  },
  {
    inmateId: 'lab-con-02',
    matricula: 'LAB-CON-02',
    biNumber: '009992002ZA042',
    fullName: 'Pedro Miguel Luvumbu',
    gender: 'M',
    dateOfBirth: '1984-01-30',
    fatherName: 'Miguel Luvumbu',
    motherName: 'Isabel Nzinga',
    neighborhood: 'Mbanza Kongo 11 de Novembro (Demo)',
    provinceId: 'zaire',
    custodyState: 'LIBERTADO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Peculato',
    penalCodeArticle: 'Art. 362º CPA',
    processNumber: 'PROC-LAB-2022/202',
    courtName: 'Tribunal do Zaire',
    sentenceYears: 5,
    lastExitModality: 'LIBERDADE_CONDICIONAL',
    lastExitDate: '2026-06-14',
    lastExitDocumentNumber: 'ALV-LC-202/26',
    extraProcesses: [
      {
        processNumber: 'PROC-LAB-2022/202',
        courtName: 'Tribunal do Zaire',
        crimeCategory: 'Peculato',
        legalStatus: 'CONDENADO',
        sentenceYears: 5,
        transitDate: '2022-09-10',
        isActive: false,
        suspendedForParole: true,
        paroleAlvaraNumber: 'ALV-LC-202/26',
        paroleDate: '2026-06-14'
      }
    ],
    accentHex: '#7c3aed'
  },
  {
    inmateId: 'lab-con-03',
    matricula: 'LAB-CON-03',
    biNumber: '009992003UI043',
    fullName: 'Amélia Kiala Bunga',
    gender: 'F',
    dateOfBirth: '1991-05-11',
    fatherName: 'Kiala Bunga',
    motherName: 'Margarida Domingos',
    neighborhood: 'Uíge Candombe Novo (Demo)',
    provinceId: 'uige',
    custodyState: 'LIBERTADO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Falsificação de Documentos',
    penalCodeArticle: 'Art. 251º CPA',
    processNumber: 'PROC-LAB-2022/203',
    courtName: 'Tribunal do Uíge',
    sentenceYears: 3,
    lastExitModality: 'CUMPRIMENTO_PENA',
    lastExitDate: '2025-09-28',
    lastExitDocumentNumber: 'ALV-EXT-203/25',
    accentHex: '#7c3aed'
  },
  {
    inmateId: 'lab-con-04',
    matricula: 'LAB-CON-04',
    biNumber: '009992004LN044',
    fullName: 'Ernesto Tchipóia Muacanhica',
    gender: 'M',
    dateOfBirth: '1983-12-03',
    fatherName: 'Tchipóia João',
    motherName: 'Catarina Muacanhica',
    neighborhood: 'Dundo Bairro Camaquenzo (Demo)',
    provinceId: 'lunda_norte',
    custodyState: 'LIBERTADO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Exploração Ilícita de Minérios',
    penalCodeArticle: 'Lei Mineira / CPA',
    processNumber: 'PROC-LAB-2021/204',
    courtName: 'Tribunal da Lunda Norte',
    sentenceYears: 4,
    lastExitModality: 'INDULTO',
    lastExitDate: '2025-12-20',
    lastExitDocumentNumber: 'DEC-IND-204/25',
    accentHex: '#7c3aed'
  },
  {
    inmateId: 'lab-con-05',
    matricula: 'LAB-CON-05',
    biNumber: '009992005LS045',
    fullName: 'Jacinto Samuhongo Chissengo',
    gender: 'M',
    dateOfBirth: '1987-03-17',
    fatherName: 'Samuhongo Pedro',
    motherName: 'Esperança Chissengo',
    neighborhood: 'Saurimo Bairro Txizainga (Demo)',
    provinceId: 'lunda_sul',
    custodyState: 'LIBERTADO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Abuso de Confiança Agravado',
    penalCodeArticle: 'Art. 409º CPA',
    processNumber: 'PROC-LAB-2023/205',
    courtName: 'Tribunal da Lunda Sul',
    sentenceYears: 3,
    lastExitModality: 'LIBERDADE_CONDICIONAL',
    lastExitDate: '2026-07-04',
    lastExitDocumentNumber: 'ALV-LC-205/26',
    extraProcesses: [
      {
        processNumber: 'PROC-LAB-2023/205',
        courtName: 'Tribunal da Lunda Sul',
        crimeCategory: 'Abuso de Confiança Agravado',
        legalStatus: 'CONDENADO',
        sentenceYears: 3,
        transitDate: '2023-12-01',
        isActive: false,
        suspendedForParole: true,
        paroleAlvaraNumber: 'ALV-LC-205/26',
        paroleDate: '2026-07-04'
      }
    ],
    accentHex: '#7c3aed'
  },

  // =========================================================================
  // CATEGORIA 3: FORAGIDOS / EVADIDOS (5 registos · inclui Caso 3)
  // =========================================================================
  {
    inmateId: 'lab-evd-01',
    matricula: 'LAB-EVD-01',
    biNumber: '009993001BG041',
    fullName: 'António Pedro Kalunga',
    alias: 'Kalunga Sombra',
    gender: 'M',
    dateOfBirth: '1991-10-05',
    fatherName: 'Pedro Kalunga',
    motherName: 'Domingas Ndele',
    neighborhood: 'Lobito Bairro da Luz (Demo)',
    provinceId: 'benguela',
    establishmentId: 'comarca-lobito',
    custodyState: 'EVADIDO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Associação Criminosa e Roubo',
    penalCodeArticle: 'Art. 296º e 402º CPA',
    processNumber: 'PROC-LAB-2024/301',
    courtName: 'Tribunal da Comarca do Lobito',
    sentenceYears: 7,
    lastExitModality: 'EVASAO',
    lastExitDate: '2026-09-12',
    lastExitDocumentNumber: 'AUTO-EVD-301/26',
    biometricHash: 'BIO-LAB-993001-KALUNGA',
    accentHex: '#e11d48'
  },
  {
    inmateId: 'lab-evd-02',
    matricula: 'LAB-EVD-02',
    biNumber: '009993002MX042',
    fullName: 'Daniel Sachilombo Ndumba',
    gender: 'M',
    dateOfBirth: '1989-06-27',
    fatherName: 'Sachilombo Afonso',
    motherName: 'Helena Ndumba',
    neighborhood: 'Luena Bairro Sinai (Demo)',
    provinceId: 'moxico',
    custodyState: 'EVADIDO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Tráfico Ilícito Agravado',
    penalCodeArticle: 'Art. 285º CPA',
    processNumber: 'PROC-LAB-2024/302',
    courtName: 'Tribunal do Moxico',
    sentenceYears: 6,
    lastExitModality: 'EVASAO',
    lastExitDate: '2026-08-29',
    lastExitDocumentNumber: 'AUTO-EVD-302/26',
    accentHex: '#e11d48'
  },
  {
    inmateId: 'lab-evd-03',
    matricula: 'LAB-EVD-03',
    biNumber: '009993003ML043',
    fullName: 'Valdemar Tchicapa Luau',
    gender: 'M',
    dateOfBirth: '1994-03-08',
    fatherName: 'Tchicapa Valdemar',
    motherName: 'Rosa Luau',
    neighborhood: 'Luau Centro (Demo)',
    provinceId: 'moxico_leste',
    custodyState: 'EVADIDO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'PREVENTIVO',
    crimeCategory: 'Furto de Gado Transfronteiriço',
    penalCodeArticle: 'Art. 394º CPA',
    processNumber: 'PROC-LAB-2025/303',
    courtName: 'Tribunal do Moxico Leste',
    lastExitModality: 'EVASAO',
    lastExitDate: '2026-10-03',
    lastExitDocumentNumber: 'AUTO-EVD-303/26',
    accentHex: '#e11d48'
  },
  {
    inmateId: 'lab-evd-04',
    matricula: 'LAB-EVD-04',
    biNumber: '009993004NM044',
    fullName: 'Osvaldo Lucas Camulombo',
    gender: 'M',
    dateOfBirth: '1990-12-18',
    fatherName: 'Lucas Camulombo',
    motherName: 'Mónica Tchiyombo',
    neighborhood: 'Moçâmedes Saco Mar (Demo)',
    provinceId: 'namibe',
    custodyState: 'EVADIDO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Violação de Domicílio e Agressão',
    penalCodeArticle: 'Art. 224º CPA',
    processNumber: 'PROC-LAB-2024/304',
    courtName: 'Tribunal do Namibe',
    sentenceYears: 3,
    lastExitModality: 'EVASAO',
    lastExitDate: '2026-09-25',
    lastExitDocumentNumber: 'AUTO-EVD-304/26',
    accentHex: '#e11d48'
  },
  {
    inmateId: 'lab-evd-05',
    matricula: 'LAB-EVD-05',
    biNumber: '009993005CU045',
    fullName: 'Hélio Haufiku Ndapuka',
    gender: 'M',
    dateOfBirth: '1988-05-04',
    fatherName: 'Haufiku Mateus',
    motherName: 'Ndapuka Maria',
    neighborhood: 'Ondjiva Naipalala (Demo)',
    provinceId: 'cunene',
    custodyState: 'EVADIDO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'PREVENTIVO',
    crimeCategory: 'Contrabando Transfronteiriço',
    penalCodeArticle: 'Art. 441º CPA',
    processNumber: 'PROC-LAB-2025/305',
    courtName: 'Tribunal do Cunene',
    lastExitModality: 'EVASAO',
    lastExitDate: '2026-10-18',
    lastExitDocumentNumber: 'AUTO-EVD-305/26',
    accentHex: '#e11d48'
  },

  // =========================================================================
  // CATEGORIA 4: HOSPITALIZADOS (5 registos · inclui Caso 4)
  // =========================================================================
  {
    inmateId: 'lab-hsp-01',
    matricula: 'LAB-HSP-01',
    biNumber: '009994001LA041',
    fullName: 'José Mateus Ndala',
    gender: 'M',
    dateOfBirth: '1985-08-14',
    fatherName: 'Mateus Ndala',
    motherName: 'Catarina Ndala',
    neighborhood: 'Rangel, Luanda (Demo)',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    cellId: 'CEL-B204',
    custodyState: 'HOSPITALIZADO_EXTERNO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Burla Qualificada',
    penalCodeArticle: 'Art. 418º CPA',
    processNumber: 'PROC-LAB-2024/401',
    courtName: 'Tribunal Provincial de Luanda',
    sentenceYears: 5,
    healthAlerts: {
      hasActiveAlerts: true,
      dietFlags: ['Dieta renal hipossódica']
    },
    chronicDiseases: ['Insuficiência renal crónica sob diálise externa (CONFIDENCIAL)'],
    dailyMedication: ['Furosemida 40mg', 'Eritropoietina semanal'],
    accentHex: '#0ea5e9'
  },
  {
    inmateId: 'lab-hsp-02',
    matricula: 'LAB-HSP-02',
    biNumber: '009994002HB042',
    fullName: 'Marta Domingas Chilombo',
    gender: 'F',
    dateOfBirth: '1993-01-23',
    fatherName: 'Domingos Chilombo',
    motherName: 'Paulina Sapi',
    neighborhood: 'Huambo Benfica (Demo)',
    provinceId: 'huambo',
    cellId: 'CEL-FEM-09',
    custodyState: 'HOSPITALIZADO_EXTERNO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'PREVENTIVO',
    crimeCategory: 'Emissão de Cheque sem Provisão',
    penalCodeArticle: 'Art. 421º CPA',
    processNumber: 'PROC-LAB-2026/402',
    courtName: 'Tribunal do Huambo',
    healthAlerts: {
      hasActiveAlerts: true,
      mobilityRestricted: true
    },
    chronicDiseases: ['Pós-operatório ortopédico Hospital Central do Huambo (CONFIDENCIAL)'],
    accentHex: '#0ea5e9'
  },
  {
    inmateId: 'lab-hsp-03',
    matricula: 'LAB-HSP-03',
    biNumber: '009994003BE043',
    fullName: 'Filipe Chivela Samacalu',
    gender: 'M',
    dateOfBirth: '1979-04-16',
    fatherName: 'Chivela Samacalu',
    motherName: 'Lúcia Cangue',
    neighborhood: 'Cuito Santo António (Demo)',
    provinceId: 'bie',
    cellId: 'CEL-A108',
    custodyState: 'HOSPITALIZADO_EXTERNO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Ofensa Grave à Integridade Física',
    penalCodeArticle: 'Art. 160º CPA',
    processNumber: 'PROC-LAB-2024/403',
    courtName: 'Tribunal do Bié',
    sentenceYears: 4,
    healthAlerts: { hasActiveAlerts: true, infectiousRisk: true },
    chronicDiseases: ['Tratamento hospitalar respiratório em isolamento (CONFIDENCIAL)'],
    accentHex: '#0ea5e9'
  },
  {
    inmateId: 'lab-hsp-04',
    matricula: 'LAB-HSP-04',
    biNumber: '009994004HL044',
    fullName: 'Evaristo Tyipinge Cahanda',
    gender: 'M',
    dateOfBirth: '1982-10-09',
    fatherName: 'Tyipinge Evaristo',
    motherName: 'Amélia Cahanda',
    neighborhood: 'Lubango Mitcha (Demo)',
    provinceId: 'huila',
    cellId: 'CEL-C012',
    custodyState: 'HOSPITALIZADO_EXTERNO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Condução Perigosa com Dano Grave',
    penalCodeArticle: 'Art. 280º CPA',
    processNumber: 'PROC-LAB-2024/404',
    courtName: 'Tribunal da Huíla',
    sentenceYears: 3,
    chronicDiseases: ['Cardiopatia isquémica em internamento no Hospital Central do Lubango (CONFIDENCIAL)'],
    accentHex: '#0ea5e9'
  },
  {
    inmateId: 'lab-hsp-05',
    matricula: 'LAB-HSP-05',
    biNumber: '009994005CD045',
    fullName: 'Salomão Tchimboto Ngola',
    gender: 'M',
    dateOfBirth: '1991-09-12',
    fatherName: 'Tchimboto Luís',
    motherName: 'Eva Ngola',
    neighborhood: 'Menongue Paz (Demo)',
    provinceId: 'cuando',
    cellId: 'CEL-A003',
    custodyState: 'HOSPITALIZADO_EXTERNO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'PREVENTIVO',
    crimeCategory: 'Dano Qualificado',
    penalCodeArticle: 'Art. 434º CPA',
    processNumber: 'PROC-LAB-2026/405',
    courtName: 'Tribunal do Cuando',
    chronicDiseases: ['Observação neurológica externa (CONFIDENCIAL)'],
    accentHex: '#0ea5e9'
  },

  // =========================================================================
  // CATEGORIA 5: EM PASSE EXTRAPENAL (5 registos · Casos 5, 6 e 7)
  // =========================================================================
  {
    // Caso 5: Dentro do prazo
    inmateId: 'lab-pas-01',
    matricula: 'LAB-PAS-01',
    biNumber: '009995001HL041',
    fullName: 'Mateus Quissanga Muconda',
    gender: 'M',
    dateOfBirth: '1988-02-14',
    fatherName: 'Quissanga Muconda',
    motherName: 'Rosa Tyilombo',
    neighborhood: 'Lubango Tchioco (Demo)',
    provinceId: 'huila',
    cellId: 'CEL-PAS-01',
    custodyState: 'EM_PASSE_EXTRAPENAL',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Furto Simples (Regime Semi-Aberto)',
    penalCodeArticle: 'Art. 392º CPA',
    processNumber: 'PROC-LAB-2024/501',
    courtName: 'Tribunal de Execução de Penas da Huíla',
    sentenceYears: 3,
    lastExitModality: 'PASSE_EXTRAPENAL',
    lastExitDate: '2026-11-18',
    lastExitDocumentNumber: 'PASSE-501/26',
    activePass: {
      passId: 'pass-lab-01',
      documentNumber: 'PASSE-501/26',
      authorizedBy: 'Juiz de Execução de Penas da Huíla',
      issuedAt: '2026-11-18T08:00:00Z',
      returnDueAt: '2028-12-30T18:00:00Z',
      destinationAddress: 'Lubango, Bairro Tchioco',
      reason: 'Licença de saída temporária familiar (mérito)',
      originProvinceId: 'huila',
      originEstablishmentId: 'ep-huila-1',
      reservedCellId: 'CEL-PAS-01',
      status: 'ATIVO'
    },
    accentHex: '#f59e0b'
  },
  {
    // Caso 6: Prazo expirado ➔ Apresentação Voluntária
    inmateId: 'lab-pas-02',
    matricula: 'LAB-PAS-02',
    biNumber: '009995002LA042',
    fullName: 'Alberto Paulo Chicoti',
    gender: 'M',
    dateOfBirth: '1987-07-29',
    fatherName: 'Paulo Chicoti',
    motherName: 'Helena Cassoma',
    neighborhood: 'Viana Estalagem (Demo)',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    cellId: 'CEL-PAS-02',
    custodyState: 'NAO_RETORNADO_PASSE',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Abuso de Confiança',
    penalCodeArticle: 'Art. 408º CPA',
    processNumber: 'PROC-LAB-2024/502',
    courtName: 'Tribunal de Execução de Penas de Luanda',
    sentenceYears: 3,
    lastExitModality: 'PASSE_EXTRAPENAL',
    lastExitDate: '2026-11-01',
    lastExitDocumentNumber: 'PASSE-502/26',
    activePass: {
      passId: 'pass-lab-02',
      documentNumber: 'PASSE-502/26',
      authorizedBy: 'Direcção EPC Viana',
      issuedAt: '2026-11-01T08:00:00Z',
      returnDueAt: '2026-11-05T17:00:00Z',
      destinationAddress: 'Viana, Estalagem',
      reason: 'Passe extrapenal 4 dias',
      originProvinceId: 'luanda',
      originEstablishmentId: 'comarca-viana',
      reservedCellId: 'CEL-PAS-02',
      status: 'ATRASADO_NAO_RETORNADO',
      overdueFlaggedAt: '2026-11-06T08:00:00Z',
      overdueFlaggedBy: 'Portaria Central Viana'
    },
    accentHex: '#f59e0b'
  },
  {
    // Caso 7: Prazo expirado em Malanje ➔ Captura noutra província (Huambo)
    inmateId: 'lab-pas-03',
    matricula: 'LAB-PAS-03',
    biNumber: '009995003ML043',
    fullName: 'Joaquim Domingos Quiala',
    gender: 'M',
    dateOfBirth: '1989-11-02',
    fatherName: 'Domingos Quiala',
    motherName: 'Isabel Quissanga',
    neighborhood: 'Malanje Cangambo (Demo)',
    provinceId: 'malanje',
    cellId: 'CEL-PAS-03',
    custodyState: 'NAO_RETORNADO_PASSE',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Dano com Violência',
    penalCodeArticle: 'Art. 435º CPA',
    processNumber: 'PROC-LAB-2024/503',
    courtName: 'Tribunal de Malanje',
    sentenceYears: 4,
    lastExitModality: 'PASSE_EXTRAPENAL',
    lastExitDate: '2026-10-25',
    lastExitDocumentNumber: 'PASSE-503/26',
    activePass: {
      passId: 'pass-lab-03',
      documentNumber: 'PASSE-503/26',
      authorizedBy: 'Direcção EP Malanje',
      issuedAt: '2026-10-25T08:00:00Z',
      returnDueAt: '2026-10-29T17:00:00Z',
      destinationAddress: 'Malanje Centro',
      reason: 'Licença médica familiar',
      originProvinceId: 'malanje',
      originEstablishmentId: 'ep-malanje-1',
      reservedCellId: 'CEL-PAS-03',
      status: 'ATRASADO_NAO_RETORNADO',
      overdueFlaggedAt: '2026-10-30T09:00:00Z',
      overdueFlaggedBy: 'Controlo Penal Malanje'
    },
    accentHex: '#f59e0b'
  },
  {
    inmateId: 'lab-pas-04',
    matricula: 'LAB-PAS-04',
    biNumber: '009995004CB044',
    fullName: 'Luís Buana Tchiengo',
    gender: 'M',
    dateOfBirth: '1986-04-07',
    fatherName: 'Buana Tchiengo',
    motherName: 'Suzana Mabiala',
    neighborhood: 'Cabinda Chiweca (Demo)',
    provinceId: 'cabinda',
    cellId: 'CEL-PAS-04',
    custodyState: 'EM_PASSE_EXTRAPENAL',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Burla por Defraudação',
    penalCodeArticle: 'Art. 418º CPA',
    processNumber: 'PROC-LAB-2024/504',
    courtName: 'Tribunal de Cabinda',
    sentenceYears: 3,
    lastExitModality: 'PASSE_EXTRAPENAL',
    lastExitDate: '2026-11-18',
    lastExitDocumentNumber: 'PASSE-504/26',
    activePass: {
      passId: 'pass-lab-04',
      documentNumber: 'PASSE-504/26',
      authorizedBy: 'Direcção EP Cabinda',
      issuedAt: '2026-11-18T09:00:00Z',
      returnDueAt: '2028-12-30T17:00:00Z',
      destinationAddress: 'Cabinda Sede',
      originProvinceId: 'cabinda',
      originEstablishmentId: 'ep-cabinda-1',
      reservedCellId: 'CEL-PAS-04',
      status: 'ATIVO'
    },
    accentHex: '#f59e0b'
  },
  {
    inmateId: 'lab-pas-05',
    matricula: 'LAB-PAS-05',
    biNumber: '009995005CU045',
    fullName: 'Simão Mwafulirwa Kapinga',
    gender: 'M',
    dateOfBirth: '1990-06-19',
    fatherName: 'Mwafulirwa João',
    motherName: 'Teresa Kapinga',
    neighborhood: 'Mavinga Bairro Sul (Demo)',
    provinceId: 'cubango',
    cellId: 'CEL-PAS-05',
    custodyState: 'EM_PASSE_EXTRAPENAL',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Corte Ilegal de Madeira',
    penalCodeArticle: 'Art. 292º CPA',
    processNumber: 'PROC-LAB-2024/505',
    courtName: 'Tribunal do Cubango',
    sentenceYears: 2,
    lastExitModality: 'PASSE_EXTRAPENAL',
    lastExitDate: '2026-11-19',
    lastExitDocumentNumber: 'PASSE-505/26',
    activePass: {
      passId: 'pass-lab-05',
      documentNumber: 'PASSE-505/26',
      authorizedBy: 'Direcção EP Cubango',
      issuedAt: '2026-11-19T08:00:00Z',
      returnDueAt: '2028-12-30T17:00:00Z',
      destinationAddress: 'Mavinga Centro',
      originProvinceId: 'cubango',
      originEstablishmentId: 'ep-cubango-1',
      reservedCellId: 'CEL-PAS-05',
      status: 'ATIVO'
    },
    accentHex: '#f59e0b'
  },

  // =========================================================================
  // CATEGORIA 6: DESTACADOS EM ACTIVIDADE PRODUTIVA EXTERNA (5 registos · Caso 8)
  // =========================================================================
  {
    inmateId: 'lab-prd-01',
    matricula: 'LAB-PRD-01',
    biNumber: '009996001BG041',
    fullName: 'Francisco Eduardo Kiala',
    gender: 'M',
    dateOfBirth: '1988-03-10',
    fatherName: 'Eduardo Kiala',
    motherName: 'Ana Sessa',
    neighborhood: 'Benguela Cavaco (Demo)',
    provinceId: 'benguela',
    establishmentId: 'comarca-cavaco',
    cellId: 'CEL-PRD-01',
    custodyState: 'EM_ATIVIDADE_PRODUTIVA_EXTERNA',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Furto Simples (Regime Semi-Aberto)',
    penalCodeArticle: 'Art. 392º CPA',
    processNumber: 'PROC-LAB-2024/601',
    courtName: 'Tribunal de Benguela',
    sentenceYears: 3,
    accentHex: '#10b981'
  },
  {
    inmateId: 'lab-prd-02',
    matricula: 'LAB-PRD-02',
    biNumber: '009996002HB042',
    fullName: 'Abel Chissingui Sassoma',
    gender: 'M',
    dateOfBirth: '1985-11-24',
    fatherName: 'Chissingui Abel',
    motherName: 'Domingas Sassoma',
    neighborhood: 'Bailundo Centro (Demo)',
    provinceId: 'huambo',
    establishmentId: 'comarca-baila',
    cellId: 'CEL-PRD-02',
    custodyState: 'EM_ATIVIDADE_PRODUTIVA_EXTERNA',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Ofensa Simples (Brigada Agrícola)',
    penalCodeArticle: 'Art. 159º CPA',
    processNumber: 'PROC-LAB-2024/602',
    courtName: 'Tribunal do Bailundo',
    sentenceYears: 2,
    accentHex: '#10b981'
  },
  {
    inmateId: 'lab-prd-03',
    matricula: 'LAB-PRD-03',
    biNumber: '009996003HL043',
    fullName: 'Bartolomeu Caholo Tchova',
    gender: 'M',
    dateOfBirth: '1989-08-03',
    fatherName: 'Caholo Mateus',
    motherName: 'Helena Tchova',
    neighborhood: 'Lubango Nambambe (Demo)',
    provinceId: 'huila',
    cellId: 'CEL-PRD-03',
    custodyState: 'EM_ATIVIDADE_PRODUTIVA_EXTERNA',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Dano Patrimonial (Brigada Agropecuária)',
    penalCodeArticle: 'Art. 433º CPA',
    processNumber: 'PROC-LAB-2024/603',
    courtName: 'Tribunal da Huíla',
    sentenceYears: 3,
    accentHex: '#10b981'
  },
  {
    inmateId: 'lab-prd-04',
    matricula: 'LAB-PRD-04',
    biNumber: '009996004LA044',
    fullName: 'Armando Sebastião Muxima',
    gender: 'M',
    dateOfBirth: '1991-01-20',
    fatherName: 'Sebastião Muxima',
    motherName: 'Maria Muxima',
    neighborhood: 'Cacuaco Paraíso (Demo)',
    provinceId: 'luanda',
    establishmentId: 'penitenciaria-cacuaco',
    cellId: 'CEL-PRD-04',
    custodyState: 'EM_ATIVIDADE_PRODUTIVA_EXTERNA',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Desobediência Qualificada (Obras Públicas)',
    penalCodeArticle: 'Art. 334º CPA',
    processNumber: 'PROC-LAB-2024/604',
    courtName: 'Tribunal de Cacuaco',
    sentenceYears: 2,
    accentHex: '#10b981'
  },
  {
    inmateId: 'lab-prd-05',
    matricula: 'LAB-PRD-05',
    biNumber: '009996005ML045',
    fullName: 'Gabriel Kiala Quissonde',
    gender: 'M',
    dateOfBirth: '1986-05-16',
    fatherName: 'Kiala Quissonde',
    motherName: 'Paula Manuel',
    neighborhood: 'Malanje Quizanga (Demo)',
    provinceId: 'malanje',
    cellId: 'CEL-PRD-05',
    custodyState: 'EM_ATIVIDADE_PRODUTIVA_EXTERNA',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Furto de Colheitas (Brigada Agrícola)',
    penalCodeArticle: 'Art. 392º CPA',
    processNumber: 'PROC-LAB-2024/605',
    courtName: 'Tribunal de Malanje',
    sentenceYears: 2,
    accentHex: '#10b981'
  },

  // =========================================================================
  // CATEGORIA 7: ACTIVOS NA UNIDADE (11 registos · inclui multi-ciclo & Caso 12)
  // =========================================================================
  {
    inmateId: 'lab-act-01',
    matricula: 'LAB-ACT-01',
    biNumber: '009997001LA041',
    fullName: 'Fernando Manuel Kissange',
    gender: 'M',
    dateOfBirth: '1990-02-11',
    fatherName: 'Manuel Kissange',
    motherName: 'Beatriz António',
    neighborhood: 'Luanda Maianga (Demo)',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    cellId: 'CEL-ACT-01',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Roubo Qualificado',
    penalCodeArticle: 'Art. 402º CPA',
    processNumber: 'PROC-LAB-2025/701',
    courtName: 'Tribunal Provincial de Luanda',
    sentenceYears: 6,
    reentryCount: 1,
    judicialRecidivismStatus: 'REINTERNAMENTO_OPERACIONAL_SEM_DECLARACAO',
    extraCycles: [
      {
        cycleId: 'cyc-act01-1',
        cycleNumber: 1,
        entryReason: 'PRIMEIRA_ADMISSAO',
        entryDate: '2022-03-04',
        exitDate: '2023-08-19',
        exitReason: 'ABSOLVICAO',
        exitDocumentNumber: 'ALV-ABS-011/23',
        provinceId: 'luanda',
        establishmentId: 'comarca-viana',
        processNumbers: ['PROC-LAB-2022/011'],
        status: 'ENCERRADO',
        registeredBy: 'Controlo Penal Demo'
      },
      {
        cycleId: 'cyc-act01-2',
        cycleNumber: 2,
        entryReason: 'NOVO_CRIME_NOVO_PROCESSO',
        entryDate: '2025-01-15',
        provinceId: 'luanda',
        establishmentId: 'comarca-viana',
        processNumbers: ['PROC-LAB-2025/701'],
        status: 'ATIVO',
        registeredBy: 'Controlo Penal Demo'
      }
    ],
    accentHex: '#2563eb'
  },
  {
    inmateId: 'lab-act-02',
    matricula: 'LAB-ACT-02',
    biNumber: '009997002LA042',
    fullName: 'Teresa Dinis Mateus',
    gender: 'F',
    dateOfBirth: '1994-09-05',
    fatherName: 'Dinis Mateus',
    motherName: 'Rosa João',
    neighborhood: 'Cacuaco Sequele (Demo)',
    provinceId: 'luanda',
    establishmentId: 'comarca-feminina-luanda',
    cellId: 'CEL-FEM-02',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'PREVENTIVO',
    crimeCategory: 'Burla Informática',
    penalCodeArticle: 'Art. 420º CPA',
    processNumber: 'PROC-LAB-2026/702',
    courtName: 'Tribunal de Luanda',
    accentHex: '#2563eb'
  },
  {
    inmateId: 'lab-act-03',
    matricula: 'LAB-ACT-03',
    biNumber: '009997003HB043',
    fullName: 'Silvestre Nangolo Sapi',
    gender: 'M',
    dateOfBirth: '1987-04-29',
    fatherName: 'Nangolo Sapi',
    motherName: 'Helena Chilombo',
    neighborhood: 'Huambo Bom Pastor (Demo)',
    provinceId: 'huambo',
    cellId: 'CEL-ACT-03',
    custodyState: 'EM_DILIGENCIA_EXTERNA',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'PREVENTIVO',
    crimeCategory: 'Falsificação de Assinaturas',
    penalCodeArticle: 'Art. 252º CPA',
    processNumber: 'PROC-LAB-2026/703',
    courtName: 'Tribunal do Huambo',
    accentHex: '#2563eb'
  },
  {
    inmateId: 'lab-act-04',
    matricula: 'LAB-ACT-04',
    biNumber: '009997004BG044',
    fullName: 'Adelino Sessa Candido',
    gender: 'M',
    dateOfBirth: '1985-12-12',
    fatherName: 'Sessa Candido',
    motherName: 'Paula Mendes',
    neighborhood: 'Cubal Centro (Demo)',
    provinceId: 'benguela',
    establishmentId: 'centro-cubal',
    cellId: 'CEL-ACT-04',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Homicídio Tentado',
    penalCodeArticle: 'Art. 147º CPA',
    processNumber: 'PROC-LAB-2024/704',
    courtName: 'Tribunal de Benguela',
    sentenceYears: 9,
    accentHex: '#2563eb'
  },
  {
    inmateId: 'lab-act-05',
    matricula: 'LAB-ACT-05',
    biNumber: '009997005CB045',
    fullName: 'Artur Buana Mabiala',
    gender: 'M',
    dateOfBirth: '1989-03-21',
    fatherName: 'Buana Mabiala',
    motherName: 'Inês Baza',
    neighborhood: 'Cabinda Chiazi (Demo)',
    provinceId: 'cabinda',
    cellId: 'CEL-ACT-05',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Corrupção Passiva',
    penalCodeArticle: 'Art. 358º CPA',
    processNumber: 'PROC-LAB-2024/705',
    courtName: 'Tribunal de Cabinda',
    sentenceYears: 4,
    accentHex: '#2563eb'
  },
  {
    inmateId: 'lab-act-06',
    matricula: 'LAB-ACT-06',
    biNumber: '009997006UI046',
    fullName: 'Afonso Dinis Mavinga',
    gender: 'M',
    dateOfBirth: '1992-07-08',
    fatherName: 'Dinis Mavinga',
    motherName: 'Joana Luvualu',
    neighborhood: 'Uíge Papelão (Demo)',
    provinceId: 'uige',
    cellId: 'CEL-ACT-06',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'PREVENTIVO',
    crimeCategory: 'Furto de Viatura',
    penalCodeArticle: 'Art. 395º CPA',
    processNumber: 'PROC-LAB-2026/706',
    courtName: 'Tribunal do Uíge',
    accentHex: '#2563eb'
  },
  {
    inmateId: 'lab-act-07',
    matricula: 'LAB-ACT-07',
    biNumber: '009997007ZA047',
    fullName: 'Simão Nzinga Nzau',
    gender: 'M',
    dateOfBirth: '1988-10-15',
    fatherName: 'Nzinga Nzau',
    motherName: 'Maria Nkembo',
    neighborhood: 'Soyo Bairro Pangala (Demo)',
    provinceId: 'zaire',
    cellId: 'CEL-ACT-07',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Contrabando de Combustível',
    penalCodeArticle: 'Art. 441º CPA',
    processNumber: 'PROC-LAB-2025/707',
    courtName: 'Tribunal do Soyo / Zaire',
    sentenceYears: 3,
    accentHex: '#2563eb'
  },
  {
    inmateId: 'lab-act-08',
    matricula: 'LAB-ACT-08',
    biNumber: '009997008NM048',
    fullName: 'Lucas Camulombo Tchiwale',
    gender: 'M',
    dateOfBirth: '1993-05-30',
    fatherName: 'Camulombo Tchiwale',
    motherName: 'Ana Muconda',
    neighborhood: 'Moçâmedes Valódia (Demo)',
    provinceId: 'namibe',
    cellId: 'CEL-ACT-08',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'RECORRENTE',
    consolidatedLegalStatus: 'RECORRENTE',
    crimeCategory: 'Burla Agravada',
    penalCodeArticle: 'Art. 418º CPA',
    processNumber: 'PROC-LAB-2025/708',
    courtName: 'Tribunal da Relação do Lubango',
    sentenceYears: 4,
    accentHex: '#2563eb'
  },
  {
    inmateId: 'lab-act-09',
    matricula: 'LAB-ACT-09',
    biNumber: '009997009MX049',
    fullName: 'Faustino Sachilombo Kalu',
    gender: 'M',
    dateOfBirth: '1986-08-27',
    fatherName: 'Sachilombo Kalu',
    motherName: 'Rosa Mbanda',
    neighborhood: 'Luena Kawango (Demo)',
    provinceId: 'moxico',
    cellId: 'CEL-ACT-09',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Posse Ilegal de Arma de Guerra',
    penalCodeArticle: 'Art. 288º CPA',
    processNumber: 'PROC-LAB-2024/709',
    courtName: 'Tribunal do Moxico',
    sentenceYears: 5,
    accentHex: '#2563eb'
  },
  {
    // Caso 12: Múltiplos Processos Judiciais Simultâneos na mesma FUR (3 processos!)
    inmateId: 'lab-act-10',
    matricula: 'LAB-ACT-10',
    biNumber: '009997010BI050',
    fullName: 'Joaquim Ernesto Chitumba',
    alias: 'Chitumba',
    gender: 'M',
    dateOfBirth: '1985-01-19',
    fatherName: 'Ernesto Chitumba',
    motherName: 'Margarida Sande',
    neighborhood: 'Cuito Chissindo (Demo)',
    provinceId: 'bie',
    cellId: 'CEL-ACT-10',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Concurso de Processos (Roubo, Burla, Posse Ilícita)',
    penalCodeArticle: 'Art. 402º / 418º CPA',
    processNumber: 'PROC-LAB-2024/710-A',
    courtName: 'Tribunal do Bié',
    sentenceYears: 6,
    extraProcesses: [
      {
        processNumber: 'PROC-LAB-2024/710-A',
        courtName: 'Tribunal do Bié (1ª Secção)',
        crimeCategory: 'Roubo Qualificado',
        legalStatus: 'CONDENADO',
        sentenceYears: 6,
        transitDate: '2025-02-10',
        isActive: true
      },
      {
        processNumber: 'PROC-LAB-2025/710-B',
        courtName: 'Tribunal do Huambo (2ª Secção)',
        crimeCategory: 'Burla por Defraudação',
        legalStatus: 'PREVENTIVO',
        isActive: true
      },
      {
        processNumber: 'PROC-LAB-2023/710-C',
        courtName: 'Tribunal do Bié (3ª Secção)',
        crimeCategory: 'Desobediência',
        legalStatus: 'EXTINTO',
        isActive: false,
        extintionReason: 'Pena extinta pelo cumprimento',
        extintionDate: '2024-06-30'
      }
    ],
    accentHex: '#2563eb'
  },
  {
    // Registo lookalike homónimo sem BI para enriquecer cenários de dúvida no Uíge
    inmateId: 'lab-act-11',
    matricula: 'LAB-DUV-02',
    biNumber: 'PENDENTE',
    fullName: 'Afonso D. Mavinga',
    gender: 'M',
    dateOfBirth: '1992-07-08',
    fatherName: 'Dinis Mavinga',
    motherName: 'Joana Luvualu',
    neighborhood: 'Negage (Demo)',
    provinceId: 'uige',
    cellId: 'CEL-ACT-11',
    custodyState: 'ATIVO_NA_UNIDADE',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'PREVENTIVO',
    crimeCategory: 'Receptação',
    penalCodeArticle: 'Art. 430º CPA',
    processNumber: 'PROC-LAB-2026/711',
    courtName: 'Tribunal do Uíge',
    accentHex: '#2563eb'
  },

  // =========================================================================
  // CATEGORIA 8: EM TRANSFERÊNCIA / TRÂNSITO (5 registos · Caso 9)
  // =========================================================================
  {
    inmateId: 'lab-trf-01',
    matricula: 'LAB-TRF-01',
    biNumber: '009998001CB041',
    fullName: 'Paulo Gabriel Soma',
    gender: 'M',
    dateOfBirth: '1987-09-14',
    fatherName: 'Gabriel Soma',
    motherName: 'Maria Tchibassa',
    neighborhood: 'Cabinda Simulambuco (Demo)',
    provinceId: 'cabinda',
    cellId: 'EM_TRANSITO',
    custodyState: 'EM_TRANSITO_TRANSFERENCIA',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Branqueamento de Capitais',
    penalCodeArticle: 'Lei Branqueamento / CPA',
    processNumber: 'PROC-LAB-2024/801',
    courtName: 'Tribunal de Cabinda',
    sentenceYears: 7,
    pendingTransferTo: {
      provinceId: 'luanda',
      establishmentId: 'comarca-viana',
      escort: 'Equipa Táctica de Escolta PNAP #04'
    },
    accentHex: '#9333ea'
  },
  {
    inmateId: 'lab-trf-02',
    matricula: 'LAB-TRF-02',
    biNumber: '009998002LN042',
    fullName: 'Bernardo Muacanhica Tchipóia',
    gender: 'M',
    dateOfBirth: '1991-04-02',
    fatherName: 'Muacanhica João',
    motherName: 'Teresa Tchipóia',
    neighborhood: 'Dundo Mussungue (Demo)',
    provinceId: 'lunda_norte',
    cellId: 'EM_TRANSITO',
    custodyState: 'EM_TRANSITO_TRANSFERENCIA',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Furto Qualificado de Equipamento',
    penalCodeArticle: 'Art. 393º CPA',
    processNumber: 'PROC-LAB-2025/802',
    courtName: 'Tribunal da Lunda Norte',
    sentenceYears: 4,
    pendingTransferTo: {
      provinceId: 'lunda_sul',
      establishmentId: 'ep-lunda_sul-1',
      escort: 'Escolta Regional Leste #02'
    },
    accentHex: '#9333ea'
  },
  {
    inmateId: 'lab-trf-03',
    matricula: 'LAB-TRF-03',
    biNumber: '009998003CN043',
    fullName: 'Emanuel Kissange Domingos',
    gender: 'M',
    dateOfBirth: '1993-12-09',
    fatherName: 'Kissange Domingos',
    motherName: 'Rosa Sebastião',
    neighborhood: 'Ndalatando Kipata (Demo)',
    provinceId: 'cuanza_norte',
    cellId: 'EM_TRANSITO',
    custodyState: 'EM_TRANSITO_TRANSFERENCIA',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'PREVENTIVO',
    crimeCategory: 'Burla Qualificada',
    penalCodeArticle: 'Art. 418º CPA',
    processNumber: 'PROC-LAB-2026/803',
    courtName: 'Tribunal do Cuanza Norte',
    pendingTransferTo: {
      provinceId: 'malanje',
      establishmentId: 'ep-malanje-1',
      escort: 'Escolta Centro-Norte #07'
    },
    accentHex: '#9333ea'
  },
  {
    inmateId: 'lab-trf-04',
    matricula: 'LAB-TRF-04',
    biNumber: '009998004BG044',
    fullName: 'Mateus Catumbela Chicongo',
    gender: 'M',
    dateOfBirth: '1986-06-28',
    fatherName: 'Catumbela José',
    motherName: 'Isabel Chicongo',
    neighborhood: 'Benguela Restinga (Demo)',
    provinceId: 'benguela',
    cellId: 'EM_TRANSITO',
    custodyState: 'EM_TRANSITO_TRANSFERENCIA',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Associação Criminosa',
    penalCodeArticle: 'Art. 296º CPA',
    processNumber: 'PROC-LAB-2024/804',
    courtName: 'Tribunal de Benguela',
    sentenceYears: 8,
    pendingTransferTo: {
      provinceId: 'huambo',
      establishmentId: 'penitenciaria-huambo',
      escort: 'Escolta Planalto Central #01'
    },
    accentHex: '#9333ea'
  },
  {
    inmateId: 'lab-trf-05',
    matricula: 'LAB-TRF-05',
    biNumber: '009998005CU045',
    fullName: 'Valério Tchimboto Kangamba',
    gender: 'M',
    dateOfBirth: '1989-10-11',
    fatherName: 'Tchimboto Valério',
    motherName: 'Maria Kangamba',
    neighborhood: 'Menongue Caiundo (Demo)',
    provinceId: 'cuando',
    cellId: 'EM_TRANSITO',
    custodyState: 'EM_TRANSITO_TRANSFERENCIA',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'CONDENADO',
    crimeCategory: 'Caça Furtiva Qualificada',
    penalCodeArticle: 'Art. 291º CPA',
    processNumber: 'PROC-LAB-2025/805',
    courtName: 'Tribunal do Cuando',
    sentenceYears: 3,
    pendingTransferTo: {
      provinceId: 'huila',
      establishmentId: 'ep-huila-1',
      escort: 'Escolta Sul #09'
    },
    accentHex: '#9333ea'
  },

  // =========================================================================
  // CATEGORIA 9: ÓBITOS CONFIRMADOS (3 registos · Caso 11 · Bloqueio Terminal)
  // =========================================================================
  {
    inmateId: 'lab-obt-01',
    matricula: 'LAB-OBT-01',
    biNumber: '009999001LA041',
    fullName: 'Manuel Sebastião Ngola',
    gender: 'M',
    dateOfBirth: '1968-03-11',
    fatherName: 'Sebastião Ngola',
    motherName: 'Conceição Ngola',
    neighborhood: 'Luanda Ingombota (Demo)',
    provinceId: 'luanda',
    custodyState: 'FALECIDO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Peculato (Óbito Confirmado)',
    penalCodeArticle: 'Art. 362º CPA',
    processNumber: 'PROC-LAB-2022/901',
    courtName: 'Tribunal de Luanda',
    sentenceYears: 6,
    lastExitModality: 'OBITO',
    lastExitDate: '2026-04-08',
    lastExitDocumentNumber: 'CERT-OBT-901/26',
    isTerminalClosure: true,
    deceasedConfirmedAt: '2026-04-08T14:20:00Z',
    deceasedCertificateNumber: 'CERT-OBT-901/26',
    accentHex: '#475569'
  },
  {
    inmateId: 'lab-obt-02',
    matricula: 'LAB-OBT-02',
    biNumber: '009999002HB042',
    fullName: 'Gabriel Cassoma Sande',
    gender: 'M',
    dateOfBirth: '1971-09-24',
    fatherName: 'Cassoma Sande',
    motherName: 'Rosa Mbanda',
    neighborhood: 'Huambo Calomanda (Demo)',
    provinceId: 'huambo',
    custodyState: 'FALECIDO',
    legalStatus: 'CONDENADO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Homicídio Simples (Óbito Natural)',
    penalCodeArticle: 'Art. 146º CPA',
    processNumber: 'PROC-LAB-2021/902',
    courtName: 'Tribunal do Huambo',
    sentenceYears: 12,
    lastExitModality: 'OBITO',
    lastExitDate: '2026-06-19',
    lastExitDocumentNumber: 'CERT-OBT-902/26',
    isTerminalClosure: true,
    deceasedConfirmedAt: '2026-06-19T09:10:00Z',
    deceasedCertificateNumber: 'CERT-OBT-902/26',
    accentHex: '#475569'
  },
  {
    inmateId: 'lab-obt-03',
    matricula: 'LAB-OBT-03',
    biNumber: '009999003CS043',
    fullName: 'Fernando Gonga Kaluege',
    gender: 'M',
    dateOfBirth: '1965-11-02',
    fatherName: 'Gonga Kaluege',
    motherName: 'Teresa Luísa',
    neighborhood: 'Sumbe Centro (Demo)',
    provinceId: 'cuanza_sul',
    custodyState: 'FALECIDO',
    legalStatus: 'PREVENTIVO',
    consolidatedLegalStatus: 'EXTINTO',
    crimeCategory: 'Ofensa Grave (Óbito em Unidade Hospitalar)',
    penalCodeArticle: 'Art. 160º CPA',
    processNumber: 'PROC-LAB-2025/903',
    courtName: 'Tribunal do Cuanza Sul',
    lastExitModality: 'OBITO',
    lastExitDate: '2026-08-03',
    lastExitDocumentNumber: 'CERT-OBT-903/26',
    isTerminalClosure: true,
    deceasedConfirmedAt: '2026-08-03T18:45:00Z',
    deceasedCertificateNumber: 'CERT-OBT-903/26',
    accentHex: '#475569'
  }
];

export function createFreshDevLabDataset(): {
  inmates: Inmate[];
  processesByInmate: Record<string, JudicialProcess[]>;
  transfers: TransferRecord[];
  movements: MovementRecord[];
} {
  return buildSeedBundle(DEV_LAB_SPECS);
}
