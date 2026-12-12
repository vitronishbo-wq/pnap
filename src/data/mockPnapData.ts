import { 
  ProvinceId,
  ProvinceProfile, 
  ProvinceStatistics, 
  EstablishmentProfile, 
  Inmate, 
  NationalInmateIndexItem, 
  PnapUser, 
  PnapSystem,
  TransferRecord,
  AdmissionRecord,
  ReleaseRecord,
  VisitorRecord,
  VisitRecord,
  AuditLogEvent
} from '../types/pnap';

export const PNAP_SYSTEM_DATA: PnapSystem = {
  configuration: {
    country: "República de Angola",
    lawFramework: "Lei Geral do Trabalho Prisional & Código de Execução de Penas",
    dpaVersion: "RDPA 2024 · 21 Províncias",
    systemState: "ONLINE",
    maxCellCapacityAlertThreshold: 90
  },
  schemaVersions: {
    current: "2024.11-v2.1",
    appliedAt: "2024-11-01T00:00:00Z"
  },
  deploymentStatus: {
    provincesOnline: 21,
    totalProvinces: 21,
    lastPing: "2026-11-12T11:45:00Z"
  }
};

// As 21 Províncias de Angola no modelo RDPA 2024
export const PROVINCES_DATA: Record<string, ProvinceProfile> = {
  luanda: {
    id: 'luanda',
    name: 'Luanda',
    capital: 'Luanda',
    delegadoProvincial: 'Comissário Prisional Manuel da Silva',
    contactEmergency: '+244 222 334 100',
    coordinates: { lat: -8.8390, lng: 13.2894 },
    shortCode: 'LUA'
  },
  icolo_e_bengo: {
    id: 'icolo_e_bengo',
    name: 'Icolo e Bengo',
    capital: 'Catete',
    delegadoProvincial: 'Superintendente Prisional Artur Cassoma',
    contactEmergency: '+244 222 445 201',
    coordinates: { lat: -9.1333, lng: 13.7000 },
    shortCode: 'IEB'
  },
  bengo: {
    id: 'bengo',
    name: 'Bengo',
    capital: 'Caxito',
    delegadoProvincial: 'Subcomissário Prisional Gabriel Luvualu',
    contactEmergency: '+244 234 500 110',
    coordinates: { lat: -8.5786, lng: 13.6644 },
    shortCode: 'BGO'
  },
  cuanza_norte: {
    id: 'cuanza_norte',
    name: 'Cuanza Norte',
    capital: 'Ndalatando',
    delegadoProvincial: 'Superintendente Prisional José Kissange',
    contactEmergency: '+244 235 600 200',
    coordinates: { lat: -9.2978, lng: 14.9116 },
    shortCode: 'CNO'
  },
  cuanza_sul: {
    id: 'cuanza_sul',
    name: 'Cuanza Sul',
    capital: 'Sumbe',
    delegadoProvincial: 'Subcomissário Prisional Fernando Gonga',
    contactEmergency: '+244 236 700 300',
    coordinates: { lat: -11.2061, lng: 13.8437 },
    shortCode: 'CSU'
  },
  malanje: {
    id: 'malanje',
    name: 'Malanje',
    capital: 'Malanje',
    delegadoProvincial: 'Superintendente Prisional Domingos Quiala',
    contactEmergency: '+244 238 800 400',
    coordinates: { lat: -9.5401, lng: 16.3410 },
    shortCode: 'MAL'
  },
  uige: {
    id: 'uige',
    name: 'Uíge',
    capital: 'Uíge',
    delegadoProvincial: 'Superintendente Prisional Afonso Dinis',
    contactEmergency: '+244 233 900 500',
    coordinates: { lat: -7.6086, lng: 15.0613 },
    shortCode: 'UIG'
  },
  zaire: {
    id: 'zaire',
    name: 'Zaire',
    capital: 'Mbanza Kongo',
    delegadoProvincial: 'Subcomissário Prisional Simão Nzinga',
    contactEmergency: '+244 232 100 600',
    coordinates: { lat: -6.2670, lng: 14.2401 },
    shortCode: 'ZAI'
  },
  cabinda: {
    id: 'cabinda',
    name: 'Cabinda',
    capital: 'Cabinda',
    delegadoProvincial: 'Comissário Prisional Pedro Buana',
    contactEmergency: '+244 231 200 700',
    coordinates: { lat: -5.5560, lng: 12.2000 },
    shortCode: 'CAB'
  },
  lunda_norte: {
    id: 'lunda_norte',
    name: 'Lunda Norte',
    capital: 'Dundo',
    delegadoProvincial: 'Superintendente Prisional Joaquim Tchipóia',
    contactEmergency: '+244 252 300 800',
    coordinates: { lat: -7.3794, lng: 20.8324 },
    shortCode: 'LNO'
  },
  lunda_sul: {
    id: 'lunda_sul',
    name: 'Lunda Sul',
    capital: 'Saurimo',
    delegadoProvincial: 'Subcomissário Prisional Bernardo Muacanhica',
    contactEmergency: '+244 253 400 900',
    coordinates: { lat: -9.6608, lng: 20.3916 },
    shortCode: 'LSU'
  },
  benguela: {
    id: 'benguela',
    name: 'Benguela',
    capital: 'Benguela',
    delegadoProvincial: 'Comissário Prisional Ernesto Catumbela',
    contactEmergency: '+244 272 500 001',
    coordinates: { lat: -12.5763, lng: 13.4055 },
    shortCode: 'BEN'
  },
  huambo: {
    id: 'huambo',
    name: 'Huambo',
    capital: 'Huambo',
    delegadoProvincial: 'Comissário Prisional Abel Chissingui',
    contactEmergency: '+244 241 600 112',
    coordinates: { lat: -12.7761, lng: 15.7392 },
    shortCode: 'HBA'
  },
  bie: {
    id: 'bie',
    name: 'Bié',
    capital: 'Cuito',
    delegadoProvincial: 'Subcomissário Prisional Moisés Samacalu',
    contactEmergency: '+244 248 700 223',
    coordinates: { lat: -12.3833, lng: 16.9333 },
    shortCode: 'BIE'
  },
  moxico: {
    id: 'moxico',
    name: 'Moxico',
    capital: 'Luena',
    delegadoProvincial: 'Superintendente Prisional Faustino Sachilombo',
    contactEmergency: '+244 254 800 334',
    coordinates: { lat: -11.7833, lng: 19.9167 },
    shortCode: 'MOX'
  },
  moxico_leste: {
    id: 'moxico_leste',
    name: 'Moxico Leste',
    capital: 'Luau',
    delegadoProvincial: 'Subcomissário Prisional Justino Tchicapa',
    contactEmergency: '+244 254 990 445',
    coordinates: { lat: -10.7073, lng: 22.2247 },
    shortCode: 'MXL'
  },
  huila: {
    id: 'huila',
    name: 'Huíla',
    capital: 'Lubango',
    delegadoProvincial: 'Comissário Prisional Bartolomeu Tyipinge',
    contactEmergency: '+244 261 100 556',
    coordinates: { lat: -14.9172, lng: 13.5456 },
    shortCode: 'HUI'
  },
  namibe: {
    id: 'namibe',
    name: 'Namibe',
    capital: 'Moçâmedes',
    delegadoProvincial: 'Superintendente Prisional Lucas Camulombo',
    contactEmergency: '+244 264 200 667',
    coordinates: { lat: -15.1961, lng: 12.1522 },
    shortCode: 'NAM'
  },
  cunene: {
    id: 'cunene',
    name: 'Cunene',
    capital: 'Ondjiva',
    delegadoProvincial: 'Subcomissário Prisional Hélio Haufiku',
    contactEmergency: '+244 265 300 778',
    coordinates: { lat: -17.0667, lng: 15.7333 },
    shortCode: 'CNN'
  },
  cuando: {
    id: 'cuando',
    name: 'Cuando',
    capital: 'Menongue',
    delegadoProvincial: 'Superintendente Prisional Valério Tchimboto',
    contactEmergency: '+244 249 400 889',
    coordinates: { lat: -14.6585, lng: 17.6909 },
    shortCode: 'CUA'
  },
  cubango: {
    id: 'cubango',
    name: 'Cubango',
    capital: 'Mavinga',
    delegadoProvincial: 'Subcomissário Prisional Salomão Mwafulirwa',
    contactEmergency: '+244 249 550 990',
    coordinates: { lat: -15.7667, lng: 20.3667 },
    shortCode: 'CUB'
  }
};

// Estatísticas Provinciais (RDPA 2024)
export const PROVINCE_STATISTICS: Record<string, ProvinceStatistics> = {
  luanda: {
    periodId: '2024-Q4',
    activeInmates: 5840,
    totalCapacity: 6200,
    occupancyRate: 94.2,
    availableSpots: 360,
    establishmentsCount: 4,
    preventiveCount: 2420,
    convictedCount: 3420,
    maleCount: 5610,
    femaleCount: 230
  },
  huambo: {
    periodId: '2024-Q4',
    activeInmates: 2150,
    totalCapacity: 2400,
    occupancyRate: 89.5,
    availableSpots: 250,
    establishmentsCount: 2,
    preventiveCount: 880,
    convictedCount: 1270,
    maleCount: 2080,
    femaleCount: 70
  },
  benguela: {
    periodId: '2024-Q4',
    activeInmates: 3120,
    totalCapacity: 3300,
    occupancyRate: 94.5,
    availableSpots: 180,
    establishmentsCount: 3,
    preventiveCount: 1300,
    convictedCount: 1820,
    maleCount: 2990,
    femaleCount: 130
  },
  huila: {
    periodId: '2024-Q4',
    activeInmates: 2410,
    totalCapacity: 2800,
    occupancyRate: 86.1,
    availableSpots: 390,
    establishmentsCount: 3,
    preventiveCount: 950,
    convictedCount: 1460,
    maleCount: 2350,
    femaleCount: 60
  },
  cabinda: {
    periodId: '2024-Q4',
    activeInmates: 980,
    totalCapacity: 1200,
    occupancyRate: 81.6,
    availableSpots: 220,
    establishmentsCount: 2,
    preventiveCount: 380,
    convictedCount: 600,
    maleCount: 940,
    femaleCount: 40
  },
  icolo_e_bengo: {
    periodId: '2024-Q4',
    activeInmates: 1450,
    totalCapacity: 1800,
    occupancyRate: 80.5,
    availableSpots: 350,
    establishmentsCount: 1,
    preventiveCount: 450,
    convictedCount: 1000,
    maleCount: 1450,
    femaleCount: 0
  },
  bengo: {
    periodId: '2024-Q4',
    activeInmates: 740,
    totalCapacity: 900,
    occupancyRate: 82.2,
    availableSpots: 160,
    establishmentsCount: 1,
    preventiveCount: 310,
    convictedCount: 430,
    maleCount: 710,
    femaleCount: 30
  },
  cuanza_norte: {
    periodId: '2024-Q4',
    activeInmates: 620,
    totalCapacity: 800,
    occupancyRate: 77.5,
    availableSpots: 180,
    establishmentsCount: 1,
    preventiveCount: 240,
    convictedCount: 380,
    maleCount: 600,
    femaleCount: 20
  },
  cuanza_sul: {
    periodId: '2024-Q4',
    activeInmates: 1120,
    totalCapacity: 1300,
    occupancyRate: 86.1,
    availableSpots: 180,
    establishmentsCount: 2,
    preventiveCount: 490,
    convictedCount: 630,
    maleCount: 1080,
    femaleCount: 40
  },
  malanje: {
    periodId: '2024-Q4',
    activeInmates: 1040,
    totalCapacity: 1200,
    occupancyRate: 86.6,
    availableSpots: 160,
    establishmentsCount: 2,
    preventiveCount: 410,
    convictedCount: 630,
    maleCount: 1010,
    femaleCount: 30
  },
  uige: {
    periodId: '2024-Q4',
    activeInmates: 890,
    totalCapacity: 1100,
    occupancyRate: 80.9,
    availableSpots: 210,
    establishmentsCount: 1,
    preventiveCount: 360,
    convictedCount: 530,
    maleCount: 860,
    femaleCount: 30
  },
  zaire: {
    periodId: '2024-Q4',
    activeInmates: 510,
    totalCapacity: 700,
    occupancyRate: 72.8,
    availableSpots: 190,
    establishmentsCount: 1,
    preventiveCount: 220,
    convictedCount: 290,
    maleCount: 495,
    femaleCount: 15
  },
  lunda_norte: {
    periodId: '2024-Q4',
    activeInmates: 830,
    totalCapacity: 1000,
    occupancyRate: 83.0,
    availableSpots: 170,
    establishmentsCount: 1,
    preventiveCount: 310,
    convictedCount: 520,
    maleCount: 810,
    femaleCount: 20
  },
  lunda_sul: {
    periodId: '2024-Q4',
    activeInmates: 640,
    totalCapacity: 800,
    occupancyRate: 80.0,
    availableSpots: 160,
    establishmentsCount: 1,
    preventiveCount: 260,
    convictedCount: 380,
    maleCount: 620,
    femaleCount: 20
  },
  bie: {
    periodId: '2024-Q4',
    activeInmates: 1190,
    totalCapacity: 1400,
    occupancyRate: 85.0,
    availableSpots: 210,
    establishmentsCount: 2,
    preventiveCount: 460,
    convictedCount: 730,
    maleCount: 1150,
    femaleCount: 40
  },
  moxico: {
    periodId: '2024-Q4',
    activeInmates: 710,
    totalCapacity: 900,
    occupancyRate: 78.8,
    availableSpots: 190,
    establishmentsCount: 1,
    preventiveCount: 290,
    convictedCount: 420,
    maleCount: 690,
    femaleCount: 20
  },
  moxico_leste: {
    periodId: '2024-Q4',
    activeInmates: 340,
    totalCapacity: 500,
    occupancyRate: 68.0,
    availableSpots: 160,
    establishmentsCount: 1,
    preventiveCount: 130,
    convictedCount: 210,
    maleCount: 330,
    femaleCount: 10
  },
  namibe: {
    periodId: '2024-Q4',
    activeInmates: 580,
    totalCapacity: 750,
    occupancyRate: 77.3,
    availableSpots: 170,
    establishmentsCount: 1,
    preventiveCount: 210,
    convictedCount: 370,
    maleCount: 560,
    femaleCount: 20
  },
  cunene: {
    periodId: '2024-Q4',
    activeInmates: 670,
    totalCapacity: 850,
    occupancyRate: 78.8,
    availableSpots: 180,
    establishmentsCount: 1,
    preventiveCount: 270,
    convictedCount: 400,
    maleCount: 650,
    femaleCount: 20
  },
  cuando: {
    periodId: '2024-Q4',
    activeInmates: 430,
    totalCapacity: 600,
    occupancyRate: 71.6,
    availableSpots: 170,
    establishmentsCount: 1,
    preventiveCount: 170,
    convictedCount: 260,
    maleCount: 420,
    femaleCount: 10
  },
  cubango: {
    periodId: '2024-Q4',
    activeInmates: 290,
    totalCapacity: 450,
    occupancyRate: 64.4,
    availableSpots: 160,
    establishmentsCount: 1,
    preventiveCount: 110,
    convictedCount: 180,
    maleCount: 285,
    femaleCount: 5
  }
};

// Helper para estruturar pavilhões/blocos/celas iniciais do catálogo institucional (substituível via Provisionamento Admin)
function buildCatalogPavilions(
  estPrefix: string,
  genderPolicy: 'MASCULINO' | 'FEMININO' | 'MISTO',
  isHospital = false
) {
  if (isHospital) {
    return [
      {
        pavilionId: `${estPrefix}-pav-hosp`,
        name: 'Ala Hospitalar & Isolamento Clínico',
        pavilhaoTipo: 'ENFERMARIA' as const,
        securityType: 'HOSPITALAR' as const,
        genderScope: 'MISTO' as const,
        allowedLegalStatus: 'MISTO' as const,
        blocks: [
          {
            blockId: `${estPrefix}-blk-h1`,
            name: 'Bloco A (Internamento Sanitário)',
            blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
            cells: [
              { cellId: `${estPrefix}-cel-h01`, code: 'ENF-01', capacity: 6, currentOccupants: 2, securityLevel: 'MEDIA' as const, inmateIds: [] },
              { cellId: `${estPrefix}-cel-h02`, code: 'ISO-01', capacity: 2, currentOccupants: 0, securityLevel: 'DISCIPLINAR' as const, inmateIds: [] }
            ]
          }
        ]
      }
    ];
  }

  if (genderPolicy === 'FEMININO') {
    return [
      {
        pavilionId: `${estPrefix}-pav-fem-rec`,
        name: 'Pavilhão Recepção & Observação Feminina (30d)',
        pavilhaoTipo: 'RECEPCAO_OBSERVACAO' as const,
        securityType: 'FECHADO' as const,
        genderScope: 'F' as const,
        sexoPermitido: 'F' as const,
        allowedLegalStatus: 'PREVENTIVO' as const,
        estatutoPermitido: 'PREVENTIVO' as const,
        faixaEtaria: 'ADULTO_21_MAIS' as const,
        blocks: [
          {
            blockId: `${estPrefix}-blk-frec`,
            name: 'Bloco Triagem (30 dias)',
            blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
            cells: [
              { cellId: `${estPrefix}-cel-fr01`, code: 'FR-01', capacity: 4, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'F' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
            ]
          }
        ]
      },
      {
        pavilionId: `${estPrefix}-pav-fem-prev`,
        name: 'Pavilhão Feminino Preventivo (Ordinário)',
        pavilhaoTipo: 'ORDINARIO' as const,
        securityType: 'ORDINARIO' as const,
        genderScope: 'F' as const,
        sexoPermitido: 'F' as const,
        allowedLegalStatus: 'PREVENTIVO' as const,
        estatutoPermitido: 'PREVENTIVO' as const,
        faixaEtaria: 'ADULTO_21_MAIS' as const,
        blocks: [
          {
            blockId: `${estPrefix}-blk-fa`,
            name: 'Bloco A (Crimes contra Pessoas)',
            blocoFamiliaDelitiva: 'PESSOAS' as const,
            cells: [
              { cellId: `${estPrefix}-cel-f101`, code: 'F-101', capacity: 4, currentOccupants: 1, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'F' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const },
              { cellId: `${estPrefix}-cel-f102`, code: 'F-102', capacity: 4, currentOccupants: 0, securityLevel: 'MINIMA' as const, inmateIds: [], sexoPermitido: 'F' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
            ]
          },
          {
            blockId: `${estPrefix}-blk-fb-prev`,
            name: 'Bloco B (Propriedade)',
            blocoFamiliaDelitiva: 'PROPRIEDADE' as const,
            cells: [
              { cellId: `${estPrefix}-cel-f103`, code: 'F-103', capacity: 4, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'F' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
            ]
          }
        ]
      },
      {
        pavilionId: `${estPrefix}-pav-fem-cond`,
        name: 'Pavilhão Feminino Condenadas (Semiaberto)',
        pavilhaoTipo: 'SEMIABERTO' as const,
        securityType: 'SEMIABERTO' as const,
        genderScope: 'F' as const,
        sexoPermitido: 'F' as const,
        allowedLegalStatus: 'CONDENADO' as const,
        estatutoPermitido: 'CONDENADO' as const,
        faixaEtaria: 'ADULTO_21_MAIS' as const,
        blocks: [
          {
            blockId: `${estPrefix}-blk-fb`,
            name: 'Bloco B (Misto / Reinserção)',
            blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
            cells: [
              { cellId: `${estPrefix}-cel-f201`, code: 'F-201', capacity: 6, currentOccupants: 2, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'F' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
            ]
          }
        ]
      },
      {
        pavilionId: `${estPrefix}-pav-fem-mat`,
        name: 'Ala Materno-Infantil Feminina (Art. 15.º)',
        pavilhaoTipo: 'MATERNO_INFANTIL' as const,
        securityType: 'SEMIABERTO' as const,
        genderScope: 'F' as const,
        sexoPermitido: 'F' as const,
        allowedLegalStatus: 'MISTO' as const,
        blocks: [
          {
            blockId: `${estPrefix}-blk-fmat`,
            name: 'Bloco Materno-Infantil',
            blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
            cells: [
              { cellId: `${estPrefix}-cel-fm01`, code: 'MI-01', capacity: 4, currentOccupants: 0, securityLevel: 'MINIMA' as const, inmateIds: [], sexoPermitido: 'F' as const }
            ]
          }
        ]
      },
      {
        pavilionId: `${estPrefix}-pav-fem-enf`,
        name: 'Enfermaria & Isolamento Sanitário',
        pavilhaoTipo: 'ENFERMARIA' as const,
        securityType: 'HOSPITALAR' as const,
        genderScope: 'F' as const,
        sexoPermitido: 'F' as const,
        allowedLegalStatus: 'MISTO' as const,
        blocks: [
          {
            blockId: `${estPrefix}-blk-fenf`,
            name: 'Bloco Sanitário',
            blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
            cells: [
              { cellId: `${estPrefix}-cel-fe01`, code: 'SAN-F1', capacity: 2, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'F' as const }
            ]
          }
        ]
      }
    ];
  }

  return [
    {
      pavilionId: `${estPrefix}-pav-rec`,
      name: 'Pavilhão Recepção & Observação (30 dias)',
      pavilhaoTipo: 'RECEPCAO_OBSERVACAO' as const,
      securityType: 'FECHADO' as const,
      genderScope: 'M' as const,
      sexoPermitido: 'M' as const,
      allowedLegalStatus: 'PREVENTIVO' as const,
      estatutoPermitido: 'PREVENTIVO' as const,
      faixaEtaria: 'ADULTO_21_MAIS' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-rec1`,
          name: 'Bloco Triagem Adultos (Preventivos)',
          blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
          cells: [
            { cellId: `${estPrefix}-cel-r01`, code: 'REC-01', capacity: 6, currentOccupants: 1, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-a`,
      name: 'Pavilhão A · Ordinário (Preventivos)',
      pavilhaoTipo: 'ORDINARIO' as const,
      securityType: 'ORDINARIO' as const,
      genderScope: 'M' as const,
      sexoPermitido: 'M' as const,
      allowedLegalStatus: 'PREVENTIVO' as const,
      estatutoPermitido: 'PREVENTIVO' as const,
      faixaEtaria: 'ADULTO_21_MAIS' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-a1`,
          name: 'Bloco A (Crimes contra Pessoas)',
          blocoFamiliaDelitiva: 'PESSOAS' as const,
          cells: [
            { cellId: `${estPrefix}-cel-101`, code: 'C-101', capacity: 4, currentOccupants: 2, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const },
            { cellId: `${estPrefix}-cel-102`, code: 'C-102', capacity: 4, currentOccupants: 4, securityLevel: 'MAXIMA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        },
        {
          blockId: `${estPrefix}-blk-a2`,
          name: 'Bloco B (Propriedade / Património)',
          blocoFamiliaDelitiva: 'PROPRIEDADE' as const,
          cells: [
            { cellId: `${estPrefix}-cel-103`, code: 'C-103', capacity: 6, currentOccupants: 1, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        },
        {
          blockId: `${estPrefix}-blk-a3`,
          name: 'Bloco C (Ordem e Tranquilidade)',
          blocoFamiliaDelitiva: 'ORDEM_TRANQUILIDADE' as const,
          cells: [
            { cellId: `${estPrefix}-cel-104`, code: 'C-104', capacity: 6, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-b`,
      name: 'Pavilhão B · Ordinário / Segurança (Condenados)',
      pavilhaoTipo: 'ORDINARIO' as const,
      securityType: 'ORDINARIO' as const,
      genderScope: 'M' as const,
      sexoPermitido: 'M' as const,
      allowedLegalStatus: 'CONDENADO' as const,
      estatutoPermitido: 'CONDENADO' as const,
      faixaEtaria: 'ADULTO_21_MAIS' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-b1`,
          name: 'Bloco A (Crimes contra Pessoas)',
          blocoFamiliaDelitiva: 'PESSOAS' as const,
          cells: [
            { cellId: `${estPrefix}-cel-201`, code: 'C-201', capacity: 6, currentOccupants: 3, securityLevel: 'MAXIMA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const },
            { cellId: `${estPrefix}-cel-202`, code: 'C-202', capacity: 4, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        },
        {
          blockId: `${estPrefix}-blk-b2`,
          name: 'Bloco B (Propriedade)',
          blocoFamiliaDelitiva: 'PROPRIEDADE' as const,
          cells: [
            { cellId: `${estPrefix}-cel-203`, code: 'C-203', capacity: 6, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        },
        {
          blockId: `${estPrefix}-blk-b3`,
          name: 'Bloco C (Ordem e Tranquilidade)',
          blocoFamiliaDelitiva: 'ORDEM_TRANQUILIDADE' as const,
          cells: [
            { cellId: `${estPrefix}-cel-204`, code: 'C-204', capacity: 6, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-seg`,
      name: 'Pavilhão de Segurança (Regime Fechado)',
      pavilhaoTipo: 'SEGURANCA' as const,
      securityType: 'FECHADO' as const,
      genderScope: 'M' as const,
      sexoPermitido: 'M' as const,
      allowedLegalStatus: 'CONDENADO' as const,
      estatutoPermitido: 'CONDENADO' as const,
      faixaEtaria: 'ADULTO_21_MAIS' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-seg1`,
          name: 'Bloco Segurança Máxima',
          blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
          cells: [
            { cellId: `${estPrefix}-cel-seg01`, code: 'SEG-01', capacity: 4, currentOccupants: 0, securityLevel: 'MAXIMA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-semi`,
      name: 'Pavilhão Semiaberto (Condenados)',
      pavilhaoTipo: 'SEMIABERTO' as const,
      securityType: 'SEMIABERTO' as const,
      genderScope: 'M' as const,
      sexoPermitido: 'M' as const,
      allowedLegalStatus: 'CONDENADO' as const,
      estatutoPermitido: 'CONDENADO' as const,
      faixaEtaria: 'ADULTO_21_MAIS' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-semi1`,
          name: 'Bloco Oficinas & Produção',
          blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
          cells: [
            { cellId: `${estPrefix}-cel-sa01`, code: 'SA-01', capacity: 6, currentOccupants: 0, securityLevel: 'MINIMA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-aberto`,
      name: 'Pavilhão Aberto (Reinserção)',
      pavilhaoTipo: 'ABERTO' as const,
      securityType: 'ABERTO' as const,
      genderScope: 'M' as const,
      sexoPermitido: 'M' as const,
      allowedLegalStatus: 'CONDENADO' as const,
      estatutoPermitido: 'CONDENADO' as const,
      faixaEtaria: 'ADULTO_21_MAIS' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-ab1`,
          name: 'Bloco Regime Aberto',
          blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
          cells: [
            { cellId: `${estPrefix}-cel-ab01`, code: 'AB-01', capacity: 8, currentOccupants: 0, securityLevel: 'MINIMA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-juv`,
      name: 'Pavilhão Jovens Adultos (16–21 anos)',
      pavilhaoTipo: 'ORDINARIO' as const,
      securityType: 'ORDINARIO' as const,
      genderScope: 'M' as const,
      sexoPermitido: 'M' as const,
      allowedLegalStatus: 'MISTO' as const,
      ageScope: 'JOVEM_16_21' as const,
      faixaEtaria: 'JOVEM_ADULTO_16_21' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-juv1`,
          name: 'Bloco Jovem Adulto (Misto Proteção)',
          blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
          cells: [
            { cellId: `${estPrefix}-cel-jv01`, code: 'JV-P01', capacity: 4, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'JOVEM_ADULTO_16_21' as const },
            { cellId: `${estPrefix}-cel-jv02`, code: 'JV-C01', capacity: 4, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'M' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'JOVEM_ADULTO_16_21' as const }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-fem`,
      name: 'Ala Feminina (Ordinária & Materno-Infantil)',
      pavilhaoTipo: 'ORDINARIO' as const,
      securityType: 'ORDINARIO' as const,
      genderScope: 'F' as const,
      sexoPermitido: 'F' as const,
      allowedLegalStatus: 'MISTO' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-f1`,
          name: 'Bloco A (Proteção Feminina)',
          blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
          cells: [
            { cellId: `${estPrefix}-cel-f01`, code: 'F-01', capacity: 4, currentOccupants: 1, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'F' as const, estatutoPermitido: 'PREVENTIVO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const },
            { cellId: `${estPrefix}-cel-f02`, code: 'F-02', capacity: 4, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [], sexoPermitido: 'F' as const, estatutoPermitido: 'CONDENADO' as const, faixaEtaria: 'ADULTO_21_MAIS' as const }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-mat`,
      name: 'Ala Materno-Infantil (Art. 15.º Lei 8/08)',
      pavilhaoTipo: 'MATERNO_INFANTIL' as const,
      securityType: 'SEMIABERTO' as const,
      genderScope: 'F' as const,
      sexoPermitido: 'F' as const,
      allowedLegalStatus: 'MISTO' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-mat1`,
          name: 'Bloco Materno-Infantil',
          blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
          cells: [
            { cellId: `${estPrefix}-cel-mi01`, code: 'MI-01', capacity: 4, currentOccupants: 0, securityLevel: 'MINIMA' as const, inmateIds: [], sexoPermitido: 'F' as const }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-enf`,
      name: 'Ala Enfermaria & Isolamento Sanitário',
      pavilhaoTipo: 'ENFERMARIA' as const,
      securityType: 'HOSPITALAR' as const,
      genderScope: 'MISTO' as const,
      allowedLegalStatus: 'MISTO' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-enf1`,
          name: 'Bloco Clínico / Contágio',
          blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
          cells: [
            { cellId: `${estPrefix}-cel-san01`, code: 'SAN-01', capacity: 2, currentOccupants: 0, securityLevel: 'MEDIA' as const, inmateIds: [] }
          ]
        }
      ]
    },
    {
      pavilionId: `${estPrefix}-pav-iso`,
      name: 'Ala Isolamento Disciplinar',
      pavilhaoTipo: 'ISOLAMENTO_DISCIPLINAR' as const,
      securityType: 'FECHADO' as const,
      genderScope: 'MISTO' as const,
      allowedLegalStatus: 'MISTO' as const,
      blocks: [
        {
          blockId: `${estPrefix}-blk-s1`,
          name: 'Bloco Disciplinar (Cautelar / Reflexão)',
          blocoFamiliaDelitiva: 'MISTO_PROTECAO' as const,
          cells: [
            { cellId: `${estPrefix}-cel-s01`, code: 'S-01', capacity: 2, currentOccupants: 0, securityLevel: 'DISCIPLINAR' as const, inmateIds: [] }
          ]
        }
      ]
    }
  ];
}

// Estabelecimentos Prisionais de Luanda & Outras Províncias
export const ESTABLISHMENTS_DATA: Record<string, EstablishmentProfile[]> = {
  luanda: [
    {
      establishmentId: 'comarca-viana',
      provinceId: 'luanda',
      name: 'Estabelecimento Prisional de Viana',
      code: 'EPV-01',
      type: 'COMARCA',
      securityLevel: 'MAXIMA',
      genderPolicy: 'MISTO',
      directorName: 'Superintendente Mor Ernesto Caxita',
      address: 'Município de Viana, Estrada Direita de Viana, Luanda',
      totalCapacity: 2800,
      activeInmatesCount: 2710,
      pavilions: buildCatalogPavilions('epv01', 'MISTO')
    },
    {
      establishmentId: 'cadeia-central-luanda',
      provinceId: 'luanda',
      name: 'Cadeia Central de Luanda (CCL)',
      code: 'CCL-02',
      type: 'PENITENCIARIA',
      securityLevel: 'MAXIMA',
      genderPolicy: 'MASCULINO',
      directorName: 'Subcomissário Prisional Pedro Kassoma',
      address: 'Distrito Urbano do Rangel / São Paulo, Luanda',
      totalCapacity: 1600,
      activeInmatesCount: 1540,
      pavilions: buildCatalogPavilions('ccl02', 'MASCULINO').filter((p) => p.genderScope !== 'F')
    },
    {
      establishmentId: 'hospital-sao-paulo',
      provinceId: 'luanda',
      name: 'Hospital Prisional de São Paulo',
      code: 'HPSP-03',
      type: 'HOSPITAL_PRISIONAL',
      securityLevel: 'MEDIA',
      genderPolicy: 'MISTO',
      directorName: 'Dra. Maria Antonieta Quitembo',
      address: 'Rua de São Paulo, Bairro Operário, Luanda',
      totalCapacity: 400,
      activeInmatesCount: 380,
      pavilions: buildCatalogPavilions('hpsp03', 'MISTO', true)
    },
    {
      establishmentId: 'comarca-feminina-luanda',
      provinceId: 'luanda',
      name: 'Estabelecimento Prisional Feminino de Luanda',
      code: 'EPFL-04',
      type: 'COMARCA',
      securityLevel: 'MEDIA',
      genderPolicy: 'FEMININO',
      directorName: 'Superintendente Teresa Dinis',
      address: 'Cacuaco, Zona Industrial, Luanda',
      totalCapacity: 1400,
      activeInmatesCount: 1210,
      pavilions: buildCatalogPavilions('epfl04', 'FEMININO')
    }
  ],
  huambo: [
    {
      establishmentId: 'penitenciaria-huambo',
      provinceId: 'huambo',
      name: 'Estabelecimento Prisional do Huambo',
      code: 'EPH-01',
      type: 'PENITENCIARIA',
      securityLevel: 'MAXIMA',
      genderPolicy: 'MISTO',
      directorName: 'Superintendente Silvestre Nangolo',
      address: 'Bairro Kaluquembe, Cidade Alta, Huambo',
      totalCapacity: 1500,
      activeInmatesCount: 1390,
      pavilions: buildCatalogPavilions('eph01', 'MISTO')
    },
    {
      establishmentId: 'comarca-baila',
      provinceId: 'huambo',
      name: 'Comarca de Bailundo',
      code: 'CPB-02',
      type: 'COMARCA',
      securityLevel: 'MEDIA',
      genderPolicy: 'MISTO',
      directorName: 'Intendente Prisional Lucas Sapi',
      address: 'Vila do Bailundo, Huambo',
      totalCapacity: 900,
      activeInmatesCount: 760,
      pavilions: buildCatalogPavilions('cpb02', 'MISTO')
    }
  ],
  benguela: [
    {
      establishmentId: 'comarca-cavaco',
      provinceId: 'benguela',
      name: 'Estabelecimento Prisional de Cavaco',
      code: 'EPC-01',
      type: 'PENITENCIARIA',
      securityLevel: 'MAXIMA',
      genderPolicy: 'MISTO',
      directorName: 'Superintendente Fernando Candido',
      address: 'Vale do Cavaco, Benguela',
      totalCapacity: 1800,
      activeInmatesCount: 1720,
      pavilions: buildCatalogPavilions('epc01', 'MISTO')
    },
    {
      establishmentId: 'comarca-lobito',
      provinceId: 'benguela',
      name: 'Comarca do Lobito',
      code: 'CPL-02',
      type: 'COMARCA',
      securityLevel: 'MEDIA',
      genderPolicy: 'MISTO',
      directorName: 'Intendente Prisional Mateus Katumbela',
      address: 'Bairro da Luz, Lobito, Benguela',
      totalCapacity: 950,
      activeInmatesCount: 890,
      pavilions: buildCatalogPavilions('cpl02', 'MISTO')
    },
    {
      establishmentId: 'centro-cubal',
      provinceId: 'benguela',
      name: 'Unidade Prisional do Cubal',
      code: 'UPC-03',
      type: 'COMARCA',
      securityLevel: 'COMUM',
      genderPolicy: 'MISTO',
      directorName: 'Inspector Prisional Adelino Sessa',
      address: 'Estrada Nacional, Cubal, Benguela',
      totalCapacity: 550,
      activeInmatesCount: 510,
      pavilions: buildCatalogPavilions('upc03', 'MISTO')
    }
  ]
};

// Completa estabelecimentos para todas as 21 províncias RDPA 2024 mantendo consistência com PROVINCE_STATISTICS
Object.keys(PROVINCES_DATA).forEach((provKey) => {
  if (ESTABLISHMENTS_DATA[provKey]?.length) return;
  const prov = PROVINCES_DATA[provKey];
  const stats = PROVINCE_STATISTICS[provKey];
  const count = Math.max(1, stats?.establishmentsCount || 1);
  const totalCap = stats?.totalCapacity || 600;
  const totalActive = stats?.activeInmates || 420;
  const list: EstablishmentProfile[] = [];

  for (let i = 0; i < count; i++) {
    const isLast = i === count - 1;
    const prevCap = list.reduce((acc, item) => acc + item.totalCapacity, 0);
    const prevAct = list.reduce((acc, item) => acc + item.activeInmatesCount, 0);
    const cap = isLast ? Math.max(100, totalCap - prevCap) : Math.round(totalCap / count);
    const act = isLast ? Math.max(0, totalActive - prevAct) : Math.round(totalActive / count);
    const isPrimary = i === 0;
    const estId = `ep-${provKey}-${i + 1}`;
    list.push({
      establishmentId: estId,
      provinceId: provKey as ProvinceId,
      name: isPrimary
        ? `Estabelecimento Prisional de ${prov.capital}`
        : i === 1
        ? `Comarca Provincial de ${prov.name}`
        : `Unidade Prisional Auxiliar de ${prov.name}`,
      code: `${prov.shortCode}-0${i + 1}`,
      type: isPrimary ? 'PENITENCIARIA' : 'COMARCA',
      securityLevel: isPrimary ? 'MAXIMA' : i === 1 ? 'MEDIA' : 'COMUM',
      genderPolicy: 'MISTO',
      directorName: isPrimary ? `Superintendente Dir. ${prov.capital}` : `Intendente Dir. ${prov.shortCode}`,
      address: `${prov.capital}, Província de ${prov.name}`,
      totalCapacity: cap,
      activeInmatesCount: Math.min(cap, act),
      pavilions: buildCatalogPavilions(`${prov.shortCode.toLowerCase()}${i + 1}`, 'MISTO')
    });
  }
  ESTABLISHMENTS_DATA[provKey] = list;
});

// Reclusos Completos (Detalhes clínicos, jurídicos, disciplinares, registados em cada província)
export const INMATES_LOCAL_DB: Inmate[] = [
  {
    inmateId: 'inm-la-001',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    pavilionId: 'pav-a',
    blockId: 'blk-1',
    cellId: 'cell-104',
    currentStatus: 'ATIVO',
    profile: {
      inmateId: 'inm-la-001',
      matricula: 'LA-2024-0012',
      biNumber: '004928172LA044',
      fullName: 'António Manuel dos Santos',
      alias: 'Tó Zé',
      dateOfBirth: '1992-06-14',
      gender: 'M',
      fatherName: 'Manuel João dos Santos',
      motherName: 'Maria Esperança dos Santos',
      emergencyContact: {
        name: 'Maria Esperança dos Santos (Mãe)',
        relationship: 'Mãe',
        phone: '+244 923 445 112'
      },
      neighborhood: 'Bairro Sambizanga, Sector 4',
      provinceOfOrigin: 'Luanda',
      photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&fit=crop&crop=faces'
    },
    admission: {
      admissionId: 'adm-la-2024-012',
      admissionDate: '2024-02-18',
      processNumber: 'Proc. 142/2024-4ª Sec.',
      courtName: 'Tribunal da Comarca de Luanda (Dona Alice)',
      mandateNumber: 'MAND-0988/24',
      custodyReason: 'Prisão Preventiva convertida em Condenação',
      initialPavilionId: 'pav-a',
      intakeOfficer: 'Subinspetor Prisional André Kiala'
    },
    legal: {
      legalStatus: 'CONDENADO',
      crimeCategory: 'Roubo Qualificado em Concurso com Posse de Arma',
      penalCodeArticle: 'Art. 402º e 404º do Código Penal Angolano',
      totalSentenceYears: 8,
      totalSentenceMonths: 96,
      timeServedMonths: 18,
      remissionEarnedMonths: 2,
      eligibleParoleDate: '2028-06-14',
      endOfSentenceDate: '2032-02-18'
    },
    health: {
      bloodType: 'O+',
      chronicDiseases: ['Hipertensão Arterial Leve'],
      allergies: ['Penicilina'],
      dailyMedication: ['Enalapril 10mg'],
      mentalHealthStatus: 'Apto, sem sinais psicopatológicos activos',
      lastMedicalCheckup: '2024-10-12',
      dietaryRestrictions: 'Dieta hipossódica'
    },
    rehabilitation: {
      jobAssignment: 'Oficina de Carpintaria e Marcenaria',
      educationLevel: '9ª Classe Concluída',
      coursesEnrolled: ['Carpintaria Industrial - Módulo II'],
      meritPoints: 85,
      conductClassification: 'BOM'
    },
    disciplinary: {
      infractionsCount: 1,
      lastInfractionDate: '2024-05-10',
      activeSanction: 'Nenhuma',
      sanctionHistory: [
        {
          date: '2024-05-10',
          description: 'Atraso na contagem da formatura matinal',
          measure: 'Repreensão verbal e limpeza do pátio',
          signedBy: 'Chefe de Turno Sgt. Pedro'
        }
      ]
    },
    incidents: [],
    postInstitutional: {
      reintegrationPlanStatus: 'EM_ANALISE',
      familyShelterConfirmed: true,
      assignedSocialWorker: 'Dra. Noémia Baptista',
      vocationalRecommendation: 'Aptidão comprovada para marcenaria autônoma'
    },
    documents: [
      {
        documentId: 'doc-001',
        title: 'Certidão de Sentença Condenatória Trânsito em Julgado',
        type: 'CERTIDAO_SENTENCA',
        uploadDate: '2024-03-01',
        fileSize: '2.4 MB'
      },
      {
        documentId: 'doc-002',
        title: 'Ficha Biográfica e Biometria Dactiloscópica',
        type: 'FICHA_BIOMETRICA',
        uploadDate: '2024-02-18',
        fileSize: '4.8 MB'
      }
    ]
  },
  {
    inmateId: 'inm-la-002',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    pavilionId: 'pav-b',
    blockId: 'blk-2',
    cellId: 'cell-201',
    currentStatus: 'ATIVO',
    profile: {
      inmateId: 'inm-la-002',
      matricula: 'LA-2024-0198',
      biNumber: '006129384LA021',
      fullName: 'Domingos Sebastião Gaspar',
      alias: 'Mestre Domi',
      dateOfBirth: '1987-11-03',
      gender: 'M',
      fatherName: 'Sebastião Gaspar',
      motherName: 'Joana da Conceição Gaspar',
      emergencyContact: {
        name: 'Joana Gaspar (Irmã)',
        relationship: 'Irmã',
        phone: '+244 931 998 440'
      },
      neighborhood: 'Bairro Rocha Pinto, Rua 12',
      provinceOfOrigin: 'Luanda',
      photoUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&fit=crop&crop=faces'
    },
    admission: {
      admissionId: 'adm-la-2024-198',
      admissionDate: '2024-06-10',
      processNumber: 'Proc. 883/24-2ª Sec.',
      courtName: 'Tribunal da Comarca de Viana',
      mandateNumber: 'MAND-1190/24',
      custodyReason: 'Prisão Preventiva',
      initialPavilionId: 'pav-b',
      intakeOfficer: 'Inspetor Prisional Carlos Morais',
      preventiveDetentionDeadline: new Date(Date.now() + 4 * 24 * 3600 * 1000).toISOString().split('T')[0]
    },
    legal: {
      legalStatus: 'PREVENTIVO',
      crimeCategory: 'Burla por Defraudação Qualificada',
      penalCodeArticle: 'Art. 425º do Código Penal',
      totalSentenceYears: 0,
      totalSentenceMonths: 0,
      timeServedMonths: 5,
      remissionEarnedMonths: 0,
      eligibleParoleDate: 'Pendente Julgamento',
      endOfSentenceDate: 'Aguardando Sentença'
    },
    health: {
      bloodType: 'A+',
      chronicDiseases: [],
      allergies: [],
      dailyMedication: [],
      mentalHealthStatus: 'Estável',
      lastMedicalCheckup: '2024-06-11',
      dietaryRestrictions: 'Geral'
    },
    rehabilitation: {
      jobAssignment: 'Apoio Administrativo à Biblioteca',
      educationLevel: '12ª Classe Concluída (Ensino Médio)',
      coursesEnrolled: ['Informática Básica'],
      meritPoints: 95,
      conductClassification: 'MUITO_BOM'
    },
    disciplinary: {
      infractionsCount: 0,
      sanctionHistory: []
    },
    incidents: [],
    postInstitutional: {
      reintegrationPlanStatus: 'EM_ANALISE',
      familyShelterConfirmed: true,
      vocationalRecommendation: 'Serviços administrativos'
    },
    documents: [
      {
        documentId: 'doc-003',
        title: 'Mandado de Condução e Prisão Preventiva',
        type: 'GUIA_CONDUCAO',
        uploadDate: '2024-06-10',
        fileSize: '1.8 MB'
      }
    ]
  },
  // RECLUSO NO HUAMBO (Para testar o isolamento e a busca no nationalInmateIndex a partir de Luanda!)
  {
    inmateId: 'inm-hb-045',
    provinceId: 'huambo',
    establishmentId: 'penitenciaria-huambo',
    pavilionId: 'pav-kalu-1',
    blockId: 'blk-b',
    cellId: 'cell-08',
    currentStatus: 'ATIVO',
    profile: {
      inmateId: 'inm-hb-045',
      matricula: 'HB-2024-0312',
      biNumber: '007736152HB089',
      fullName: 'Mateus Chissingui Calueio',
      alias: 'Bomba',
      dateOfBirth: '1995-04-20',
      gender: 'M',
      fatherName: 'Calueio Bento',
      motherName: 'Teresa Chissingui',
      emergencyContact: {
        name: 'Teresa Chissingui (Mãe)',
        relationship: 'Mãe',
        phone: '+244 945 112 334'
      },
      neighborhood: 'Bairro São Pedro, Huambo',
      provinceOfOrigin: 'Huambo',
      photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&fit=crop&crop=faces'
    },
    admission: {
      admissionId: 'adm-hb-2024-045',
      admissionDate: '2023-11-05',
      processNumber: 'Proc. 77/23-Tribunal Huambo',
      courtName: 'Tribunal da Comarca do Huambo',
      mandateNumber: 'MAND-HB-442',
      custodyReason: 'Condenação definitiva',
      initialPavilionId: 'pav-kalu-1',
      intakeOfficer: 'Subinspector Huambo Prisional'
    },
    legal: {
      legalStatus: 'CONDENADO',
      crimeCategory: 'Homicídio Simples em Briga de Taberna',
      penalCodeArticle: 'Art. 345º do Código Penal',
      totalSentenceYears: 12,
      totalSentenceMonths: 144,
      timeServedMonths: 24,
      remissionEarnedMonths: 3,
      eligibleParoleDate: '2029-11-05',
      endOfSentenceDate: '2035-11-05'
    },
    health: {
      bloodType: 'B+',
      chronicDiseases: ['Úlcera Gástrica'],
      allergies: ['AAS / Aspirina'],
      dailyMedication: ['Omeprazol 20mg'],
      mentalHealthStatus: 'Acompanhamento psicológico regular por impulsividade',
      lastMedicalCheckup: '2024-09-02',
      dietaryRestrictions: 'Sem condimentos picantes'
    },
    rehabilitation: {
      jobAssignment: 'Brigada Agrícola de Produção',
      educationLevel: '6ª Classe',
      coursesEnrolled: ['Horticultura e Agropecuária'],
      meritPoints: 78,
      conductClassification: 'REGULAR'
    },
    disciplinary: {
      infractionsCount: 2,
      lastInfractionDate: '2024-04-18',
      activeSanction: 'Cumprida',
      sanctionHistory: [
        {
          date: '2024-04-18',
          description: 'Discussão agressiva com outro recluso na formatura',
          measure: 'Isolamento de 5 dias na cela de reflexão',
          signedBy: 'Director da Penitenciária do Huambo'
        }
      ]
    },
    incidents: [
      {
        incidentId: 'inc-hb-01',
        date: '2024-04-18',
        type: 'AGRESSAO',
        severity: 'MEDIA',
        description: 'Troca de agressões físicas leves no pátio interno',
        actionsTaken: 'Intervenção imediata da guarda prisional',
        reportedBy: 'Chefe de Turno do Huambo'
      }
    ],
    postInstitutional: {
      reintegrationPlanStatus: 'EM_ANALISE',
      familyShelterConfirmed: true,
      vocationalRecommendation: 'Agricultura familiar'
    },
    documents: []
  },
  // RECLUSO EM BENGUELA
  {
    inmateId: 'inm-bg-088',
    provinceId: 'benguela',
    establishmentId: 'comarca-cavaco',
    pavilionId: 'pav-cavaco-a',
    blockId: 'blk-1',
    cellId: 'cell-04',
    currentStatus: 'ATIVO',
    profile: {
      inmateId: 'inm-bg-088',
      matricula: 'BG-2024-0711',
      biNumber: '003819284BG019',
      fullName: 'Albano Catumbela Tchissola',
      alias: 'Tio Alva',
      dateOfBirth: '1981-08-12',
      gender: 'M',
      fatherName: 'Augusto Tchissola',
      motherName: 'Natália Catumbela',
      emergencyContact: {
        name: 'Augusto Tchissola (Pai)',
        relationship: 'Pai',
        phone: '+244 924 888 123'
      },
      neighborhood: 'Bairro Caponte, Lobito',
      provinceOfOrigin: 'Benguela',
      photoUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=300&fit=crop&crop=faces'
    },
    admission: {
      admissionId: 'adm-bg-2024-88',
      admissionDate: '2022-04-15',
      processNumber: 'Proc. 312/22-Lobito',
      courtName: 'Tribunal da Comarca do Lobito',
      mandateNumber: 'MAND-BG-891',
      custodyReason: 'Condenação',
      initialPavilionId: 'pav-cavaco-a',
      intakeOfficer: 'Inspetor Benguela'
    },
    legal: {
      legalStatus: 'CONDENADO',
      crimeCategory: 'Contrabando de Combustível e Associação Criminosa',
      penalCodeArticle: 'Art. 450º do Código Penal',
      totalSentenceYears: 6,
      totalSentenceMonths: 72,
      timeServedMonths: 31,
      remissionEarnedMonths: 4,
      eligibleParoleDate: '2025-04-15',
      endOfSentenceDate: '2028-04-15'
    },
    health: {
      bloodType: 'AB+',
      chronicDiseases: [],
      allergies: [],
      dailyMedication: [],
      mentalHealthStatus: 'Apto',
      lastMedicalCheckup: '2024-08-10',
      dietaryRestrictions: 'Sem restrições'
    },
    rehabilitation: {
      jobAssignment: 'Serralharia Prisional',
      educationLevel: '10ª Classe',
      coursesEnrolled: ['Serralharia e Soldadura'],
      meritPoints: 90,
      conductClassification: 'MUITO_BOM'
    },
    disciplinary: {
      infractionsCount: 0,
      sanctionHistory: []
    },
    incidents: [],
    postInstitutional: {
      reintegrationPlanStatus: 'APROVADO',
      familyShelterConfirmed: true,
      vocationalRecommendation: 'Mecânica e soldadura naval'
    },
    documents: []
  }
];

// ÍNDICE NACIONAL DE RECLUSOS (nationalInmateIndex)
// Todos os reclusos do país indexados para pesquisa rápida federada
export const NATIONAL_INMATE_INDEX: NationalInmateIndexItem[] = [
  {
    inmateId: 'inm-la-001',
    matricula: 'LA-2024-0012',
    fullName: 'António Manuel dos Santos',
    alias: 'Tó Zé',
    biNumber: '004928172LA044',
    provinceId: 'luanda',
    provinceName: 'Luanda',
    establishmentId: 'comarca-viana',
    establishmentName: 'Estabelecimento Prisional de Viana',
    pavilionName: 'Pavilhão A - Ala Fechada',
    cellCode: 'Cela 104',
    legalStatus: 'CONDENADO',
    crimeCategory: 'Roubo Qualificado em Concurso com Posse de Arma',
    penalCodeArticle: 'Art. 402º e 404º',
    parentName: 'Maria Esperança dos Santos (Mãe)',
    emergencyContactName: 'Maria Esperança dos Santos',
    emergencyPhone: '+244 923 445 112',
    neighborhood: 'Sambizanga, Sector 4',
    photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&fit=crop&crop=faces',
    lastUpdated: '2026-11-12T08:30:00Z'
  },
  {
    inmateId: 'inm-la-002',
    matricula: 'LA-2024-0198',
    fullName: 'Domingos Sebastião Gaspar',
    alias: 'Mestre Domi',
    biNumber: '006129384LA021',
    provinceId: 'luanda',
    provinceName: 'Luanda',
    establishmentId: 'comarca-viana',
    establishmentName: 'Estabelecimento Prisional de Viana',
    pavilionName: 'Pavilhão B - Regime Médio',
    cellCode: 'Cela 201',
    legalStatus: 'PREVENTIVO',
    crimeCategory: 'Burla por Defraudação Qualificada',
    penalCodeArticle: 'Art. 425º',
    parentName: 'Joana da Conceição Gaspar (Mãe)',
    emergencyContactName: 'Joana Gaspar',
    emergencyPhone: '+244 931 998 440',
    neighborhood: 'Rocha Pinto, Rua 12',
    photoUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&fit=crop&crop=faces',
    lastUpdated: '2026-11-12T09:15:00Z'
  },
  {
    inmateId: 'inm-hb-045',
    matricula: 'HB-2024-0312',
    fullName: 'Mateus Chissingui Calueio',
    alias: 'Bomba',
    biNumber: '007736152HB089',
    provinceId: 'huambo',
    provinceName: 'Huambo',
    establishmentId: 'penitenciaria-huambo',
    establishmentName: 'Estabelecimento Prisional do Huambo',
    pavilionName: 'Pavilhão Kaluquembe 1',
    cellCode: 'Cela 08',
    legalStatus: 'CONDENADO',
    crimeCategory: 'Homicídio Simples em Briga de Taberna',
    penalCodeArticle: 'Art. 345º',
    parentName: 'Teresa Chissingui (Mãe)',
    emergencyContactName: 'Teresa Chissingui',
    emergencyPhone: '+244 945 112 334',
    neighborhood: 'Bairro São Pedro',
    photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&fit=crop&crop=faces',
    lastUpdated: '2026-11-12T07:45:00Z'
  },
  {
    inmateId: 'inm-bg-088',
    matricula: 'BG-2024-0711',
    fullName: 'Albano Catumbela Tchissola',
    alias: 'Tio Alva',
    biNumber: '003819284BG019',
    provinceId: 'benguela',
    provinceName: 'Benguela',
    establishmentId: 'comarca-cavaco',
    establishmentName: 'Estabelecimento Prisional de Cavaco',
    pavilionName: 'Pavilhão Cavaco A',
    cellCode: 'Cela 04',
    legalStatus: 'CONDENADO',
    crimeCategory: 'Contrabando de Combustível e Associação Criminosa',
    penalCodeArticle: 'Art. 450º',
    parentName: 'Natália Catumbela (Mãe) / Augusto Tchissola (Pai)',
    emergencyContactName: 'Augusto Tchissola',
    emergencyPhone: '+244 924 888 123',
    neighborhood: 'Bairro Caponte, Lobito',
    photoUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=300&fit=crop&crop=faces',
    lastUpdated: '2026-11-11T16:20:00Z'
  },
  {
    inmateId: 'inm-hl-019',
    matricula: 'HL-2024-0091',
    fullName: 'Joaquim Tyipinge Ndafenhoso',
    alias: 'Kiluange',
    biNumber: '005518291HL032',
    provinceId: 'huila',
    provinceName: 'Huíla',
    establishmentId: 'penitenciaria-lubango',
    establishmentName: 'Estabelecimento Prisional do Lubango',
    pavilionName: 'Pavilhão Sul',
    cellCode: 'Cela 12',
    legalStatus: 'CONDENADO',
    crimeCategory: 'Furto de Gado Qualificado',
    penalCodeArticle: 'Art. 408º',
    parentName: 'Esperança Ndafenhoso',
    emergencyContactName: 'Esperança Ndafenhoso',
    emergencyPhone: '+244 926 771 902',
    neighborhood: 'Bairro Lucrécia, Lubango',
    photoUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=300&fit=crop&crop=faces',
    lastUpdated: '2026-11-10T14:10:00Z'
  }
];

// Utilizadores Predefinidos para alternância de competência
export const MOCK_USERS: PnapUser[] = [
  {
    uid: 'user-central-01',
    profile: {
      uid: 'user-central-01',
      fullName: 'Comissário-Chefe Sebastião Vigário',
      badgeNumber: 'PNAP-DG-0001',
      rank: 'Director Geral dos Serviços Prisionais',
      phone: '+244 923 000 001',
      email: 'direccao.geral@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'CENTRAL_ADMIN',
      assignedProvinceId: 'all',
      permissions: [
        'view_all_provinces',
        'manage_national_transfers',
        'export_national_statistics',
        'view_global_audit',
        'configure_system'
      ]
    }
  },
  {
    uid: 'user-luanda-01',
    profile: {
      uid: 'user-luanda-01',
      fullName: 'Superintendente Prisional Mateus de Oliveira',
      badgeNumber: 'PNAP-LUA-0412',
      rank: 'Comandante Provincial de Luanda',
      phone: '+244 922 441 890',
      email: 'comando.luanda@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'PROVINCIAL_COMMAND',
      assignedProvinceId: 'luanda',
      permissions: [
        'view_luanda_establishments',
        'manage_luanda_inmates',
        'admit_release_luanda',
        'query_national_index',
        'view_luanda_logs'
      ]
    }
  },
  {
    uid: 'user-viana-01',
    profile: {
      uid: 'user-viana-01',
      fullName: 'Inspector-Chefe Paulo Quifuxi',
      badgeNumber: 'PNAP-EPV-109',
      rank: 'Director de Unidade / Comarca de Viana',
      phone: '+244 925 332 119',
      email: 'direcao.viana@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'ESTABLISHMENT_DIRECTOR',
      assignedProvinceId: 'luanda',
      assignedEstablishmentId: 'comarca-viana',
      permissions: [
        'manage_intake_release',
        'approve_release',
        'manage_rehabilitation',
        'manage_visitors',
        'view_pavilion_cells',
        'query_national_index'
      ]
    }
  },
  {
    uid: 'user-penal-01',
    profile: {
      uid: 'user-penal-01',
      fullName: 'Oficial Penal Carlos Morais',
      badgeNumber: 'PNAP-PEN-214',
      rank: 'Chefe de Controlo Penal / Viana',
      phone: '+244 925 400 214',
      email: 'penal.viana@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'PENAL_CONTROL',
      assignedProvinceId: 'luanda',
      assignedEstablishmentId: 'comarca-viana',
      permissions: ['manage_intake_release', 'manage_legal_processes', 'query_national_index']
    }
  },
  {
    uid: 'user-saude-01',
    profile: {
      uid: 'user-saude-01',
      fullName: 'Dra. Helena Caxito',
      badgeNumber: 'PNAP-MED-088',
      rank: 'Médica Prisional / Sigilo Clínico',
      phone: '+244 923 880 088',
      email: 'saude.viana@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'HEALTH_SPECIALIST',
      assignedProvinceId: 'luanda',
      assignedEstablishmentId: 'comarca-viana',
      permissions: ['read_clinical_records', 'write_clinical_records']
    }
  },
  {
    uid: 'user-rehab-01',
    profile: {
      uid: 'user-rehab-01',
      fullName: 'Téc. Júlia Ngola',
      badgeNumber: 'PNAP-REH-302',
      rank: 'Técnica de Reabilitação & Classificação',
      phone: '+244 924 112 302',
      email: 'rehabilitacao.viana@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'REHABILITATION',
      assignedProvinceId: 'luanda',
      assignedEstablishmentId: 'comarca-viana',
      permissions: ['manage_rehabilitation', 'allocate_cell']
    }
  },
  {
    uid: 'user-gate-01',
    profile: {
      uid: 'user-gate-01',
      fullName: 'Subinspetor André Kiala',
      badgeNumber: 'PNAP-PRT-419',
      rank: 'Oficial de Portaria & Escolta',
      phone: '+244 926 771 419',
      email: 'portaria.viana@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'GATE_SECURITY',
      assignedProvinceId: 'luanda',
      assignedEstablishmentId: 'comarca-viana',
      permissions: ['manage_visitors', 'register_movements']
    }
  },
  {
    uid: 'user-eph-dir',
    profile: {
      uid: 'user-eph-dir',
      fullName: 'Superintendente Silvestre Nangolo',
      badgeNumber: 'PNAP-EPH-001',
      rank: 'Director do Estabelecimento Prisional do Huambo (EPH-01)',
      phone: '+244 924 600 001',
      email: 'direcao.eph@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'ESTABLISHMENT_DIRECTOR',
      assignedProvinceId: 'huambo',
      assignedEstablishmentId: 'penitenciaria-huambo',
      permissions: ['manage_intake_release', 'approve_release', 'query_national_index']
    }
  },
  {
    uid: 'user-eph-penal',
    profile: {
      uid: 'user-eph-penal',
      fullName: 'Oficial Penal Joaquim Chissingui',
      badgeNumber: 'PNAP-EPH-210',
      rank: 'Controlo Penal / Secretaria EPH-01 (Huambo)',
      phone: '+244 924 600 210',
      email: 'penal.eph@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'PENAL_CONTROL',
      assignedProvinceId: 'huambo',
      assignedEstablishmentId: 'penitenciaria-huambo',
      permissions: ['manage_intake_release', 'manage_legal_processes', 'query_national_index']
    }
  },
  {
    uid: 'user-eph-gate',
    profile: {
      uid: 'user-eph-gate',
      fullName: 'Subinspetor Benjamim Calueio',
      badgeNumber: 'PNAP-EPH-402',
      rank: 'Portaria & Escolta EPH-01 (Huambo)',
      phone: '+244 924 600 402',
      email: 'portaria.eph@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'GATE_SECURITY',
      assignedProvinceId: 'huambo',
      assignedEstablishmentId: 'penitenciaria-huambo',
      permissions: ['manage_visitors', 'register_movements']
    }
  },
  {
    uid: 'user-cpb-02',
    profile: {
      uid: 'user-cpb-02',
      fullName: 'Intendente Lucas Sapi',
      badgeNumber: 'PNAP-CPB-001',
      rank: 'Director / Receção Comarca do Bailundo (CPB-02)',
      phone: '+244 924 700 001',
      email: 'direcao.cpb02@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'ESTABLISHMENT_DIRECTOR',
      assignedProvinceId: 'huambo',
      assignedEstablishmentId: 'comarca-baila',
      permissions: ['manage_intake_release', 'approve_release', 'query_national_index']
    }
  },
  {
    uid: 'user-auditor-01',
    profile: {
      uid: 'user-auditor-01',
      fullName: 'Inspector Nacional Filomeno Bastos',
      badgeNumber: 'PNAP-AUD-015',
      rank: 'Auditor & Inspector-Geral',
      phone: '+244 921 900 015',
      email: 'auditoria@pnap.gov.ao',
      status: 'active'
    },
    assignments: {
      role: 'AUDITOR_INSPECTOR',
      assignedProvinceId: 'all',
      permissions: ['view_global_audit', 'query_national_index']
    }
  }
];

export function buildProvincialCommandUser(provinceId: ProvinceId): PnapUser {
  const existing = MOCK_USERS.find(
    (u) => u.assignments.role === 'PROVINCIAL_COMMAND' && u.assignments.assignedProvinceId === provinceId
  );
  if (existing) return existing;

  const prov = PROVINCES_DATA[provinceId];
  const provName = prov?.name || provinceId.toUpperCase();
  const shortCode = prov?.shortCode || provinceId.slice(0, 3).toUpperCase();

  return {
    uid: `user-cmd-${provinceId}`,
    profile: {
      uid: `user-cmd-${provinceId}`,
      fullName: prov?.delegadoProvincial || `Comando Provincial de ${provName}`,
      badgeNumber: `PNAP-${shortCode}-0001`,
      rank: `Comando Provincial · ${provName}`,
      phone: prov?.contactEmergency || '+244 222 000 000',
      email: `comando.${provinceId}@pnap.gov.ao`,
      status: 'active'
    },
    assignments: {
      role: 'PROVINCIAL_COMMAND',
      assignedProvinceId: provinceId,
      permissions: [
        `view_${provinceId}_establishments`,
        `manage_${provinceId}_inmates`,
        `admit_release_${provinceId}`,
        'query_national_index',
        `view_${provinceId}_logs`
      ]
    }
  };
}

// Histórico de Transferências (Inter-Provincial / Estabelecimentos)
export const MOCK_TRANSFERS: TransferRecord[] = [
  {
    transferId: 'trf-2024-003',
    inmateId: 'inm-la-002',
    inmateName: 'Domingos Sebastião Gaspar',
    matricula: 'LA-2024-0198',
    originProvinceId: 'luanda',
    originEstablishmentId: 'comarca-viana',
    destinationProvinceId: 'huambo',
    destinationEstablishmentId: 'penitenciaria-huambo',
    transferModality: 'DEFINITIVA',
    legalReason: 'ORDEM_JUDICIAL',
    determiningAuthority: 'DIRETOR_GERAL',
    dispatchReferenceNumber: 'OF-DGSP-1124/2026',
    dispatchDocumentName: 'Despacho_Judicial_CartaPrecatoria_388_2024.pdf',
    requestDate: '2026-11-12',
    status: 'PENDENTE',
    stage: 'REQUESTED',
    requestedByUid: 'user-penal-01',
    requestedByName: 'Oficial Penal Carlos Morais',
    bulletinAttached: true,
    bulletinSummary: 'FUR LA-2024-0198 · Proc. 388/2024 · Burla por Defraudação Qualificada',
    biographicBulletinSnapshot: {
      fullName: 'Domingos Sebastião Gaspar',
      matricula: 'LA-2024-0198',
      biNumber: '004912345LA041',
      dateOfBirth: '1989-07-19',
      fatherName: 'Sebastião Gaspar',
      motherName: 'Teresa Domingos',
      processNumber: '388/2024',
      legalStatus: 'CONDENADO'
    },
    escortPlan: {
      escortLeaderRank: 'Subinspetor Prisional',
      escortLeaderName: 'André Kiala',
      escortLeaderBadge: 'PNAP-PRT-419',
      escortTeam: 'Equipa BIRP / Escolta Interprovincial Centro-Sul (6 agentes)',
      despActivated: false,
      vehicleCount: 1,
      vehicleType: 'Viatura Celular Blindada',
      vehiclePlate: 'LD-44-89-PN',
      vehicleCapacity: 8,
      vehicleOrMode: 'Viatura Celular Blindada · LD-44-89-PN',
      armamentsAndSecurity: '4x Espingardas AKM-47, 2x Pistolas 9mm, Coletes Nível IIIA',
      handcuffsCount: 4,
      batonsCount: 4,
      commsEquipment: 'Rádio TETRA Canal Nacional 04 + GPS Viatura',
      k9UnitUsed: false,
      plannedDepartureDate: '2026-11-28T06:00',
      plannedArrivalDate: '2026-11-28T15:30',
      isUrgentTransfer: false,
      routeNotes: 'Rota Luanda ➔ Quibala ➔ Huambo (Posto de Controlo Km 210)'
    },
    routeIncidents: [],
    justification: 'Cumprimento de carta precatória e transferência por determinação judicial de jurisdição',
    securityEscort: 'Equipa BIRP / Escolta Interprovincial Centro-Sul (Chefe: Subinspetor Prisional André Kiala)',
    authorizedBy: 'Aguarda Homologação da Direção'
  },
  {
    transferId: 'trf-2024-001',
    inmateId: 'inm-bg-088',
    inmateName: 'Albano Catumbela Tchissola',
    matricula: 'BG-2024-0711',
    originProvinceId: 'benguela',
    originEstablishmentId: 'comarca-cavaco',
    destinationProvinceId: 'luanda',
    destinationEstablishmentId: 'comarca-viana',
    transferModality: 'TEMPORARIA',
    legalReason: 'ORDEM_JUDICIAL',
    determiningAuthority: 'MAGISTRADO_JUDICIAL',
    dispatchReferenceNumber: 'MAND-TS-098/2026',
    dispatchDocumentName: 'Mandado_Conducao_Tribunal_Supremo.pdf',
    requestDate: '2026-11-10',
    status: 'AUTORIZADA',
    stage: 'APPROVED',
    requestedByUid: 'user-cmd-benguela',
    requestedByName: 'Secretaria Penal EPC-01 (Benguela)',
    bulletinAttached: true,
    bulletinSummary: 'FUR BG-2024-0711 · Audiência no Tribunal Supremo de Luanda',
    biographicBulletinSnapshot: {
      fullName: 'Albano Catumbela Tchissola',
      matricula: 'BG-2024-0711',
      biNumber: '002318790BG039',
      processNumber: '112/2025-TS',
      legalStatus: 'CONDENADO'
    },
    escortPlan: {
      escortLeaderRank: 'Inspetor Prisional',
      escortLeaderName: 'Adelino Sessa',
      escortLeaderBadge: 'PNAP-BGU-118',
      escortTeam: 'Brigada de Intervenção Rápida Prisional (BIRP)',
      despActivated: true,
      vehicleCount: 2,
      vehicleType: 'Coluna Celular + Viatura de Apoio DESP',
      vehiclePlate: 'BG-19-22-PN / BG-19-23-PN',
      vehicleCapacity: 12,
      vehicleOrMode: 'Coluna Celular BIRP-02 · BG-19-22-PN',
      armamentsAndSecurity: '6x Espingardas de Assalto, Escudos Táticos DESP',
      handcuffsCount: 6,
      batonsCount: 6,
      commsEquipment: 'Rádio Criptografado DESP + Satélite',
      k9UnitUsed: true,
      plannedDepartureDate: '2026-11-27T05:00',
      plannedArrivalDate: '2026-11-27T14:00',
      isUrgentTransfer: false
    },
    approvedAt: '2026-11-11T10:15:00Z',
    approvedBy: 'Direcção Geral PNAP (Comissário-Chefe Vigário)',
    approvedByUid: 'user-central-01',
    approvedByRole: 'CENTRAL_ADMIN',
    dispatchOrderNumber: 'DESP-BEN-2026-0441',
    digitalSignatureHash: 'ASS-PNAP-8F3C109A',
    routeIncidents: [],
    justification: 'Comparecimento a audiência no Tribunal Supremo de Luanda',
    securityEscort: 'Brigada de Intervenção Rápida Prisional (BIRP)',
    authorizedBy: 'Direcção Geral PNAP (ASS-PNAP-8F3C109A)'
  },
  {
    transferId: 'trf-2024-002',
    inmateId: 'inm-la-001',
    inmateName: 'António Manuel dos Santos',
    matricula: 'LA-2024-0012',
    originProvinceId: 'luanda',
    originEstablishmentId: 'comarca-viana',
    destinationProvinceId: 'luanda',
    destinationEstablishmentId: 'hospital-sao-paulo',
    transferModality: 'TEMPORARIA',
    legalReason: 'RAZOES_MEDICAS',
    determiningAuthority: 'DIRETOR_ESTABELECIMENTO',
    dispatchReferenceNumber: 'DESP-EPV-2026-089',
    requestDate: '2026-11-08',
    status: 'CONCLUIDO',
    stage: 'RECEIVED',
    guiaMarchaNumber: 'GM-LUA-2026-0192',
    originCheckout: {
      physicalDigitalProcessChecked: true,
      disciplinaryRecordChecked: true,
      medicalChartChecked: true,
      personalBelongings: '1x Relógio Casio, 1x Óculos graduados, Documentação clínica selada',
      inmateAccountBalanceAoa: 14500,
      financialTransferConfirmed: true
    },
    receivedAt: '2026-11-08T16:40:00Z',
    receivedBy: 'Dra. Maria Antonieta Quitembo',
    checkInVerification: {
      identityVerified: true,
      guiaMarchaChecked: true,
      belongingsChecked: true,
      individualProcessChecked: true,
      accountBalanceVerified: true,
      belongingsNotes: 'Espólio clínico, saldo 14.500 AOA e prontuário médico conferidos sem alterações.'
    },
    justification: 'Internamento médico especializado para cirurgia programada',
    securityEscort: 'Escolta Local Comarca de Viana',
    authorizedBy: 'Superintendente Mor Ernesto Caxita'
  }
];

// Histórico de Admissões (Fluxo Operacional em 5 Etapas · Lei n.º 8/08 & NEP SLA 72h)
export const MOCK_ADMISSIONS: AdmissionRecord[] = [
  {
    admissionId: 'adm-rec-01',
    inmateId: 'inm-la-002',
    fullName: 'Domingos Sebastião Gaspar',
    matricula: 'LA-2024-0198',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    courtName: 'Tribunal da Comarca de Viana',
    crime: 'Burla por Defraudação Qualificada',
    timestamp: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
    registeredBy: 'Inspetor Prisional Carlos Morais',
    livroEntradaNumber: 'LE-LUA-2026-0412',
    processoIndividualNumber: 'PI-LUA-2026-0412',
    boletimBiograficoNumber: 'BB-LUA-2026-0412',
    modelo4Number: 'MOD4-LUA-2026-0412',
    modelo4ANumber: 'MOD4A-LUA-2026-0412',
    admissionModality: 'MANDADO_JUDICIAL_MP',
    warrantIssuerType: 'TRIBUNAL',
    disposalAuthority: '2.ª Secção Criminal · Tribunal da Comarca de Viana',
    mandateNumber: 'MAND-TCV-2026-884',
    mandateIssueDate: '2026-11-10',
    processNumber: 'PROC-TCV-2026-0198',
    crimeFamily: 'CONTRA_PATRIMONIO',
    legalStatusAtEntry: 'PREVENTIVO',
    detentionCategory: 'DETIDO_PREVENTIVO',
    inmateGender: 'M',
    inmateDateOfBirth: '1989-04-14',
    inmateAgeAtEntry: 37,
    nationality: 'Angolana',
    isForeigner: false,
    familyNotifiedBy: 'RECLUSO',
    integrityCheck: {
      hasVisibleInjuries: false,
      medicalOriginCertificateAttached: false,
      escortingOfficerName: 'Agente PN Mateus Bento',
      escortingOfficerRank: 'Subchefe',
      escortingOfficerOrgan: 'PN · 18.ª Esquadra Viana',
      warrantReverseEndorsed: true,
      checkedAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
      checkedByUid: 'usr-lua-penal',
      checkedByName: 'Inspetor Prisional Carlos Morais'
    },
    stage: 'EXAME_MEDICO_CONCLUIDO',
    triageAllocation: {
      pavilionId: 'pav-viana-a',
      pavilionName: 'Pavilhão A (Preventivos)',
      blockId: 'blk-viana-a1',
      cellId: 'cel-viana-a1-02',
      allocationType: 'DEFINITIVA',
      physicalLocationLabel: 'Pavilhão A · Bloco 1 · Cela A1-02',
      updatedAt: new Date(Date.now() - 17 * 3600 * 1000).toISOString(),
      updatedBy: 'Inspetor Prisional Carlos Morais'
    },
    intakeProperty: {
      receiptNumber: 'ESP-LUA-2026-0412',
      uniformAutoNumber: 'UNF-LUA-2026-0412',
      modelo12_17Number: 'M12-LUA-2026-0412',
      clothingItems: '1x Camisa azul, 1x Calça ganga, 1x Par ténis',
      personalObjects: '1x Relógio metálico, 1x Carteira couro',
      mobilePhones: '1x Samsung A15 (desligado / arrecadação)',
      cashAoa: 12500,
      propertyItems: [
        { description: 'Relógio metálico', quantity: 1, condition: 'Bom estado', destination: 'ARRECADO' },
        { description: 'Samsung A15', quantity: 1, condition: 'Desligado / selado', destination: 'ARRECADO' }
      ],
      stateIssuance: {
        uniformDelivered: true,
        uniformColor: 'Castanho',
        uniformSetsCount: 2,
        beddingDelivered: true,
        hygieneKitDelivered: true,
        stateGoodsSignedByInmate: true
      },
      haircutCompleted: true,
      haircutWaivedFemale: false,
      postHaircutPhotoCaptured: true,
      rightsBookletDelivered: true,
      isIlliterateOrNonPortuguese: false,
      signedByInmate: true,
      internalIdCardNumber: 'CID-LUA26-00412',
      biometricsCaptured: true,
      leftProfileCaptured: true,
      rightProfileCaptured: true,
      fingerprintCaptured: true,
      collectedAt: new Date(Date.now() - 17.5 * 3600 * 1000).toISOString(),
      collectedByUid: 'usr-lua-penal',
      collectedByName: 'Inspetor Prisional Carlos Morais'
    },
    psychologyInterview: {
      psychicState: 'ORIENTADO',
      selfHarmRisk: false,
      withdrawalSigns: false,
      psychoticEpisodeSigns: false,
      observations: 'Lúcido, discurso coerente, colaborante na receção.',
      referredToRehabilitation: true,
      interviewedAt: new Date(Date.now() - 16 * 3600 * 1000).toISOString(),
      interviewedByUid: 'usr-lua-rehab',
      interviewedByName: 'Dra. Beatriz Kiala'
    },
    rehabilitationIntake: {
      familyEnvironment: 'Reside com cônjuge e dois filhos em Viana.',
      effectiveEducation: 'Ensino Médio Concluído',
      workAptitude: 'Contabilidade e logística comercial',
      socioEconomicStatus: 'Trabalhador por conta própria',
      observationPavilion30DaysConfirmed: true,
      observationEndDate: new Date(Date.now() + 29 * 24 * 3600 * 1000).toISOString().split('T')[0],
      recommendedDefinitiveBlock: 'BLOCO_B_PROPRIEDADE',
      isPrimaryOffender: true,
      mandatorySeparationsApplied: ['Separado de condenados', 'Primário'],
      recordedAt: new Date(Date.now() - 15 * 3600 * 1000).toISOString(),
      recordedByUid: 'usr-lua-rehab',
      recordedByName: 'Dr. Rui Cassoma'
    },
    medicalTriage72h: {
      status: 'CONCLUIDO',
      immediateRequired: false,
      dueAt: new Date(Date.now() + 54 * 3600 * 1000).toISOString(),
      completedAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
      specialCondition: 'NENHUMA',
      criminologicalExamCompleted: true,
      initialOpinionAttached: true,
      initialOpinionSummary: 'Apto para convivência comum em ala de preventivos; sem restrições de segurança ou mobilidade.',
      operationalRiskAlerts: [],
      pharmacyMedicationDeposited: false,
      recordedByRole: 'HEALTH_SPECIALIST',
      recordedByName: 'Dra. Helena Caxito'
    },
    courtRequestTask: {
      status: 'PENDENTE',
      dueAt15Days: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
      dueAt30Days: new Date(Date.now() + 29 * 24 * 3600 * 1000).toISOString()
    },
    observationConclusionAct: {
      status: 'PENDENTE',
      dueAt30Days: new Date(Date.now() + 29 * 24 * 3600 * 1000).toISOString()
    },
    processPreparedByOperator: true,
    processPreparedAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
    processPreparedByName: 'Inspetor Prisional Carlos Morais'
  },
  {
    admissionId: 'adm-rec-02',
    inmateId: 'inm-la-001',
    fullName: 'António Manuel dos Santos',
    matricula: 'LA-2024-0012',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    courtName: 'Tribunal da Comarca de Luanda',
    crime: 'Roubo Qualificado em Concurso com Posse de Arma',
    timestamp: '2026-10-20T09:12:00Z',
    registeredBy: 'Subinspetor Prisional André Kiala',
    livroEntradaNumber: 'LE-LUA-2026-0398',
    processoIndividualNumber: 'PI-LUA-2026-0398',
    boletimBiograficoNumber: 'BB-LUA-2026-0398',
    modelo4Number: 'MOD4-LUA-2026-0398',
    modelo4ANumber: 'MOD4A-LUA-2026-0398',
    admissionModality: 'MANDADO_JUDICIAL_MP',
    warrantIssuerType: 'TRIBUNAL',
    disposalAuthority: '1.ª Secção Criminal · Tribunal da Comarca de Luanda',
    mandateNumber: 'MAND-TCL-2026-501',
    processNumber: 'PROC-TCL-2024-0012',
    crimeFamily: 'CONTRA_PESSOAS',
    legalStatusAtEntry: 'CONDENADO',
    detentionCategory: 'CONDENADO',
    penaltyQuarterDate: '2028-04-20',
    penaltyHalfDate: '2029-10-20',
    endOfSentenceDate: '2032-10-20',
    inmateGender: 'M',
    inmateDateOfBirth: '1992-08-19',
    inmateAgeAtEntry: 34,
    nationality: 'Angolana',
    isForeigner: false,
    familyNotifiedBy: 'DIRECAO',
    stage: 'HOMOLOGADO',
    triageAllocation: {
      pavilionId: 'pav-viana-b',
      pavilionName: 'Pavilhão B (Condenados)',
      blockId: 'blk-viana-b1',
      cellId: 'cel-viana-b1-01',
      allocationType: 'DEFINITIVA',
      physicalLocationLabel: 'Pavilhão B · Bloco 1 · Cela B1-01',
      updatedAt: '2026-10-20T10:00:00Z',
      updatedBy: 'Subinspetor Prisional André Kiala'
    },
    intakeProperty: {
      receiptNumber: 'ESP-LUA-2026-0398',
      uniformAutoNumber: 'UNF-LUA-2026-0398',
      modelo12_17Number: 'M12-LUA-2026-0398',
      clothingItems: '1x T-shirt branca, 1x Calça preta',
      personalObjects: 'Sem objetos de valor',
      mobilePhones: 'Nenhum',
      cashAoa: 0,
      stateIssuance: {
        uniformDelivered: true,
        uniformColor: 'Regulamentar',
        uniformSetsCount: 2,
        beddingDelivered: true,
        hygieneKitDelivered: true,
        stateGoodsSignedByInmate: true
      },
      haircutCompleted: true,
      haircutWaivedFemale: false,
      postHaircutPhotoCaptured: true,
      rightsBookletDelivered: true,
      signedByInmate: true,
      internalIdCardNumber: 'CID-LUA26-00398',
      biometricsCaptured: true,
      leftProfileCaptured: true,
      rightProfileCaptured: true,
      fingerprintCaptured: true,
      collectedAt: '2026-10-20T09:40:00Z',
      collectedByUid: 'usr-lua-penal',
      collectedByName: 'Subinspetor Prisional André Kiala'
    },
    psychologyInterview: {
      psychicState: 'ORIENTADO',
      selfHarmRisk: false,
      withdrawalSigns: false,
      psychoticEpisodeSigns: false,
      observations: 'Adaptado às normas; requer acompanhamento comportamental regular.',
      referredToRehabilitation: true,
      interviewedAt: '2026-10-20T11:15:00Z',
      interviewedByUid: 'usr-lua-rehab',
      interviewedByName: 'Dra. Beatriz Kiala'
    },
    rehabilitationIntake: {
      familyEnvironment: 'Contacto regular com irmã residente no Cazenga.',
      effectiveEducation: 'I Ciclo (8.ª Classe)',
      workAptitude: 'Carpintaria / Marcenaria',
      socioEconomicStatus: 'Construção civil',
      observationPavilion30DaysConfirmed: true,
      observationEndDate: '2026-11-19',
      recommendedDefinitiveBlock: 'BLOCO_A_PESSOAS',
      isPrimaryOffender: false,
      mandatorySeparationsApplied: ['Separado de primários', 'Bloco A'],
      recordedAt: '2026-10-20T12:00:00Z',
      recordedByUid: 'usr-lua-rehab',
      recordedByName: 'Dr. Rui Cassoma'
    },
    medicalTriage72h: {
      status: 'CONCLUIDO',
      dueAt: '2026-10-23T09:12:00Z',
      completedAt: '2026-10-20T15:30:00Z',
      specialCondition: 'NENHUMA',
      criminologicalExamCompleted: true,
      initialOpinionAttached: true,
      initialOpinionSummary: 'Perfil de vigilância reforçada; integrado em regime fechado.',
      operationalRiskAlerts: ['Vigilância Reforçada'],
      recordedByRole: 'HEALTH_SPECIALIST',
      recordedByName: 'Dra. Helena Caxito'
    },
    courtRequestTask: {
      status: 'RESPONDIDO',
      dueAt15Days: '2026-11-04T09:12:00Z',
      dueAt30Days: '2026-11-19T09:12:00Z',
      oficioNumber: 'OF-LUA-2026-142',
      sentAt: '2026-10-25T10:00:00Z',
      courtResponseReceivedAt: '2026-11-02T14:20:00Z',
      courtConfirmationNotes: 'Certidão de acórdão transitado apensa ao PI.',
      handledByName: 'Inspetor Prisional Carlos Morais'
    },
    observationConclusionAct: {
      status: 'CONCLUIDA',
      dueAt30Days: '2026-11-19T09:12:00Z',
      actNumber: 'ACTA30-LUA-2026-308',
      interviewDate: '2026-11-19',
      summaryNotes: 'Observação concluída sem incidentes disciplinares; encaminhado para Bloco A.',
      signedByDirector: true,
      signedBySpecialists: true,
      signedByInmate: true,
      sentToProvincialDirectorate: true,
      provincialDispatchRef: 'GUIA-DPL-2026-991',
      completedAt: '2026-11-19T16:00:00Z',
      completedByName: 'Inspector-Chefe Paulo Quifuxi'
    },
    individualPlan: {
      planType: 'REABILITACAO_CONDENADO',
      status: 'ATIVO',
      planNumber: 'PIR-LUA-2026-205',
      recommendedRegime: 'FECHADO',
      workshopOrWork: 'Oficina de Marcenaria',
      mandatorySchoolingRequired: false,
      schoolingGradeOrCourse: '9.ª Classe (Ensino de Adultos)',
      trainingActivities: 'Curso Técnico de Carpintaria',
      leisureOccupation: 'Leitura e torneio desportivo interno',
      inmateSignedOrFingerprint: true,
      createdAt: '2026-11-20T10:30:00Z',
      createdByUid: 'usr-lua-rehab',
      createdByName: 'Dr. Rui Cassoma',
      createdByRole: 'REHABILITATION'
    },
    processPreparedByOperator: true,
    processPreparedAt: '2026-10-20T16:00:00Z',
    processPreparedByName: 'Oficial Penal Carlos Morais',
    homologation: {
      initialRegime: 'FECHADO',
      homologatedAt: '2026-10-20T17:15:00Z',
      homologatedByUid: 'usr-lua-dir',
      homologatedByName: 'Inspector-Chefe Paulo Quifuxi',
      digitalSignatureHash: 'SIG-LUA-9F42A1B8'
    }
  },
  {
    admissionId: 'adm-rec-03',
    inmateId: 'inm-hb-045',
    fullName: 'Mateus Chissingui Calueio',
    matricula: 'HB-2024-0312',
    provinceId: 'huambo',
    establishmentId: 'est-huambo-1',
    courtName: 'Tribunal da Comarca do Huambo',
    crime: 'Furto Qualificado e Resistência à Autoridade',
    timestamp: new Date(Date.now() - 20 * 3600 * 1000).toISOString(),
    registeredBy: 'Oficial Penal Joaquim Chissingui',
    livroEntradaNumber: 'LE-HUA-2026-0119',
    processoIndividualNumber: 'PI-HUA-2026-0119',
    boletimBiograficoNumber: 'BB-HUA-2026-0119',
    modelo4Number: 'MOD4-HUA-2026-0119',
    modelo4ANumber: 'MOD4A-HUA-2026-0119',
    admissionModality: 'MANDADO_JUDICIAL_MP',
    warrantIssuerType: 'PGR',
    disposalAuthority: 'Procuradoria da Comarca do Huambo',
    mandateNumber: 'MAND-PGR-HUA-2026-077',
    processNumber: 'PROC-HUA-2026-0312',
    crimeFamily: 'CONTRA_PATRIMONIO',
    legalStatusAtEntry: 'PREVENTIVO',
    detentionCategory: 'DETIDO_PREVENTIVO',
    inmateGender: 'M',
    inmateDateOfBirth: '2003-06-12',
    inmateAgeAtEntry: 23,
    nationality: 'Angolana',
    isForeigner: false,
    familyNotifiedBy: 'RECLUSO',
    stage: 'CELA_TRIAGEM_ATRIBUIDA',
    triageAllocation: {
      pavilionId: 'pav-hua-a',
      pavilionName: 'Pavilhão A (Triagem / Preventivos)',
      blockId: 'blk-hua-a1',
      cellId: 'cel-hua-a1-01',
      allocationType: 'DEFINITIVA',
      physicalLocationLabel: 'Pavilhão A · Bloco 1 · Cela H1-01',
      updatedAt: new Date(Date.now() - 19 * 3600 * 1000).toISOString(),
      updatedBy: 'Oficial Penal Joaquim Chissingui'
    },
    intakeProperty: {
      receiptNumber: 'ESP-HUA-2026-0119',
      uniformAutoNumber: 'UNF-HUA-2026-0119',
      modelo12_17Number: 'M12-HUA-2026-0119',
      clothingItems: '1x Casaco bege, 1x Calça castanha',
      personalObjects: '1x Chave residência',
      mobilePhones: '1x Tecno Spark (arrecadação)',
      cashAoa: 4000,
      stateIssuance: {
        uniformDelivered: true,
        uniformColor: 'Castanho',
        uniformSetsCount: 2,
        beddingDelivered: true,
        hygieneKitDelivered: true,
        stateGoodsSignedByInmate: true
      },
      haircutCompleted: true,
      haircutWaivedFemale: false,
      postHaircutPhotoCaptured: true,
      rightsBookletDelivered: true,
      signedByInmate: true,
      internalIdCardNumber: 'CID-HUA26-00119',
      biometricsCaptured: true,
      leftProfileCaptured: true,
      rightProfileCaptured: false,
      fingerprintCaptured: true,
      collectedAt: new Date(Date.now() - 19.5 * 3600 * 1000).toISOString(),
      collectedByUid: 'usr-hua-penal',
      collectedByName: 'Oficial Penal Joaquim Chissingui'
    },
    medicalTriage72h: {
      status: 'PENDENTE',
      dueAt: new Date(Date.now() + 52 * 3600 * 1000).toISOString(),
      operationalRiskAlerts: []
    },
    courtRequestTask: {
      status: 'PENDENTE',
      dueAt15Days: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
      dueAt30Days: new Date(Date.now() + 29 * 24 * 3600 * 1000).toISOString()
    },
    observationConclusionAct: {
      status: 'PENDENTE',
      dueAt30Days: new Date(Date.now() + 29 * 24 * 3600 * 1000).toISOString()
    }
  }
];

// Histórico de Solturas & Fluxo NEP (Saídas Legais, Evasões e Óbitos)
export const MOCK_RELEASES: ReleaseRecord[] = [
  {
    releaseId: 'rel-2026-10',
    inmateId: 'inm-la-002',
    fullName: 'Domingos Sebastião Gaspar',
    matricula: 'LA-2024-0198',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    alvaraNumber: 'ALV-PROV-412/2026',
    judgeName: 'Dr. Mateus Cazevo (2.ª Secção Criminal · Tribunal da Comarca de Viana)',
    releaseDate: new Date().toISOString().split('T')[0],
    reason: 'LIBERDADE_PROVISORIA',
    resultingStatus: 'PENDENTE_ASSINATURA',
    workflowStage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
    registeredBy: 'Inspetor Prisional Carlos Morais',
    registeredAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    instructedByName: 'Inspetor Prisional Carlos Morais',
    instructedAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    exitChecklist: {
      warrantSignedAndStamped: true,
      warrantAttachmentRef: 'MAND-SOLT-TCV-412-2026.pdf',
      orderIssueDate: new Date().toISOString().split('T')[0],
      issuingAuthorityOrgan: 'Tribunal da Comarca de Viana',
      magistrateName: 'Dr. Mateus Cazevo',
      portariaBiometricVerified: true,
      propertyLiquidated: true,
      propertyReturnTermSignedByInmate: true,
      peculioBalanceAoa: 8500,
      peculioClosedAndDelivered: true,
      stateUniformAndBeddingReturned: true
    },
    stageHistory: [
      {
        stage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
        timestamp: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
        actorUid: 'usr-lua-penal',
        actorName: 'Inspetor Prisional Carlos Morais',
        actorRole: 'PENAL_CONTROL',
        detail: 'Mandado autenticado anexado e conferência de espólio/pecúlio preparada.'
      }
    ]
  },
  {
    releaseId: 'rel-2026-11',
    inmateId: 'inm-bg-088',
    fullName: 'Albano Catumbela Tchissola',
    matricula: 'BG-2024-0711',
    provinceId: 'benguela',
    establishmentId: 'comarca-cavaco',
    alvaraNumber: 'AUTO-EV-BEN-019/2026',
    judgeName: 'Subinspetor Benjamim Calueio (Chefe de Equipa de Escolta)',
    releaseDate: new Date(Date.now() - 24 * 3600 * 1000).toISOString().split('T')[0],
    reason: 'EVASAO',
    resultingStatus: 'EVADIDO',
    workflowStage: 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO',
    registeredBy: 'Subinspetor Benjamim Calueio',
    registeredAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
    escapeData: {
      escapeMode: 'CONDUCAO_EXTERNA',
      occurredAt: new Date(Date.now() - 19 * 3600 * 1000).toISOString().slice(0, 16),
      exactLocation: 'Saída Sul · Tribunal Provincial de Benguela',
      circumstancesAndMeans: 'Fuga aproveitando manobra de viatura após leitura de despacho.',
      dutyOfficersOrEscort: 'Subinspetor Benjamim Calueio e 2 guardas de escolta',
      sentenceCountSuspendedAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString().split('T')[0],
      alertsDispatchedTo: ['Direção Provincial', 'Direção-Geral', 'PGR', 'Polícia Nacional / SIC'],
      captureWarrantBulletinNumber: 'MCAP-BEN-2026-3104',
      internalInquiryNumber: 'INQ-BEN-2026-3104'
    },
    stageHistory: [
      {
        stage: 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO',
        timestamp: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
        actorUid: 'usr-ben-gate',
        actorName: 'Subinspetor Benjamim Calueio',
        actorRole: 'GATE_SECURITY',
        detail: 'Mandado Captura MCAP-BEN-2026-3104 e Inquérito INQ-BEN-2026-3104 emitidos.'
      }
    ]
  },
  {
    releaseId: 'rel-2026-12',
    inmateId: 'inm-hl-019',
    fullName: 'Joaquim Tyipinge Ndafenhoso',
    matricula: 'HL-2024-0091',
    provinceId: 'huila',
    establishmentId: 'penitenciaria-lubango',
    alvaraNumber: 'CERT-OB-HUL-088/2026',
    judgeName: 'Dra. Helena Caxito (OM-AO 4412)',
    releaseDate: new Date(Date.now() - 12 * 3600 * 1000).toISOString().split('T')[0],
    reason: 'OBITO',
    resultingStatus: 'PENDENTE_ASSINATURA',
    workflowStage: 'OBITO_ATESTADO_AGUARDA_OFICIOS',
    registeredBy: 'Dra. Helena Caxito',
    registeredAt: new Date(Date.now() - 10 * 3600 * 1000).toISOString(),
    deathData: {
      apparentCause: 'MORTE_NATURAL',
      deathDateTime: new Date(Date.now() - 12 * 3600 * 1000).toISOString().slice(0, 16),
      deathLocationType: 'HOSPITAL_EXTERNO',
      deathLocationDetail: 'Hospital Central do Lubango · Internamento Prolongado',
      attestingDoctorName: 'Dra. Helena Caxito',
      attestingDoctorOrderNumber: 'OM-AO-4412',
      healthUnitName: 'Hospital Central do Lubango',
      deathCertificateNumber: 'CERT-OB-HUL-088/2026',
      deathCertificateAttached: true,
      prolongedHospitalNaturalDeathConfirmed: true,
      autopsyMandatoryRequired: false,
      medicalAttestedAt: new Date(Date.now() - 10 * 3600 * 1000).toISOString(),
      medicalAttestedByUid: 'user-health-01',
      medicalAttestedByName: 'Dra. Helena Caxito'
    },
    stageHistory: [
      {
        stage: 'OBITO_ATESTADO_AGUARDA_OFICIOS',
        timestamp: new Date(Date.now() - 10 * 3600 * 1000).toISOString(),
        actorUid: 'user-health-01',
        actorName: 'Dra. Helena Caxito',
        actorRole: 'HEALTH_SPECIALIST',
        detail: 'Certificado Médico CERT-OB-HUL-088/2026 anexado. Aguarda ofícios ao Tribunal/PGR/Registo Civil.'
      }
    ]
  },
  {
    releaseId: 'rel-2024-09',
    inmateId: 'inm-la-099',
    fullName: 'Bernardo Simão Kwanza',
    matricula: 'LA-2022-0941',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    alvaraNumber: 'ALV-TCL-8891/2026',
    judgeName: 'Dr. Afonso Ndala (Juiz Presidente 3ª Vara)',
    releaseDate: '2026-11-11',
    reason: 'CUMPRIMENTO_PENA',
    resultingStatus: 'LIBERTADO',
    workflowStage: 'SOLTURA_HOMOLOGADA_CONCLUIDA',
    registeredBy: 'Oficial de Mandados EPV',
    registeredAt: '2026-11-11T10:30:00Z',
    approvedByDirector: 'Superintendente Prisional Paulo Quifuxi',
    validatedDirectorAt: '2026-11-11T11:00:00Z',
    releaseGuideNumber: 'GS-LUA-2026-44102',
    exitChecklist: {
      warrantSignedAndStamped: true,
      orderIssueDate: '2026-11-11',
      issuingAuthorityOrgan: '3.ª Vara Criminal · Tribunal da Comarca de Luanda',
      magistrateName: 'Dr. Afonso Ndala',
      effectiveExitDateTime: '2026-11-11T11:15',
      portariaBiometricVerified: true,
      propertyLiquidated: true,
      propertyReturnTermSignedByInmate: true,
      peculioBalanceAoa: 0,
      peculioClosedAndDelivered: true,
      stateUniformAndBeddingReturned: true,
      freedomCertificateNumber: 'CL-LUA-2026-44102',
      courtExecutionNoticeNumber: 'OFC-EX-LUA-4410'
    }
  }
];

// Visitantes e Visitas
export const MOCK_VISITORS: VisitorRecord[] = [
  {
    visitorId: 'vis-01',
    fullName: 'Maria Esperança dos Santos',
    biNumber: '001928374LA011',
    phone: '+244 923 445 112',
    relationship: 'Mãe',
    inmateId: 'inm-la-001',
    inmateName: 'António Manuel dos Santos',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    lastVisitDate: '2026-11-09',
    status: 'AUTORIZADO'
  },
  {
    visitorId: 'vis-02',
    fullName: 'Joana da Conceição Gaspar',
    biNumber: '002819281LA043',
    phone: '+244 931 998 440',
    relationship: 'Irmã',
    inmateId: 'inm-la-002',
    inmateName: 'Domingos Sebastião Gaspar',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    lastVisitDate: '2026-11-11',
    status: 'AUTORIZADO'
  }
];

export const MOCK_VISITS: VisitRecord[] = [
  {
    visitId: 'vst-001',
    visitorId: 'vis-02',
    visitorName: 'Joana da Conceição Gaspar',
    visitorBi: '004910212LA033',
    inmateId: 'inm-la-002',
    inmateName: 'Domingos Sebastião Gaspar',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    date: '2026-11-12',
    timeSlot: '10:00 - 11:30',
    inspectionPassed: true,
    dutyOfficer: 'Subinspetor Prisional André Kiala',
    status: 'CONCLUIDA',
    enteredAt: '2026-11-12T10:00:00Z',
    exitAt: '2026-11-12T11:30:00Z',
    exitRecordedByName: 'Subinspetor Prisional André Kiala'
  }
];

// Logs Globais e de Jurisdição
export const MOCK_AUDIT_LOGS: AuditLogEvent[] = [
  {
    eventId: 'log-001',
    timestamp: '2026-11-12T09:44:12Z',
    userId: 'user-luanda-01',
    userName: 'Superintendente Prisional Mateus de Oliveira',
    userRole: 'PROVINCIAL_COMMAND',
    userScopeProvince: 'luanda',
    action: 'NATIONAL_INDEX_QUERY',
    targetResource: 'nationalInmateIndex (Pesquisa por termo: Mateus)',
    details: 'Pesquisa federada realizada por Comando Provincial de Luanda. 1 resultado encontrado em Huambo.',
    ipAddress: '10.244.12.1',
    jurisdictionStatus: 'CROSS_PROVINCE_QUERY'
  },
  {
    eventId: 'log-002',
    timestamp: '2026-11-12T09:12:00Z',
    userId: 'user-luanda-01',
    userName: 'Superintendente Prisional Mateus de Oliveira',
    userRole: 'PROVINCIAL_COMMAND',
    userScopeProvince: 'luanda',
    action: 'VIEW_PROVINCIAL_DASHBOARD',
    targetResource: 'provinces/luanda/statistics',
    details: 'Visualização autorizada dos 4 estabelecimentos de Luanda.',
    ipAddress: '10.244.12.1',
    jurisdictionStatus: 'AUTHORIZED'
  },
  {
    eventId: 'log-003',
    timestamp: '2026-11-12T08:50:22Z',
    userId: 'user-luanda-01',
    userName: 'Superintendente Prisional Mateus de Oliveira',
    userRole: 'PROVINCIAL_COMMAND',
    userScopeProvince: 'luanda',
    action: 'BLOCKED_CROSS_PROVINCIAL_ACCESS',
    targetResource: 'provinces/huambo/establishments/penitenciaria-huambo/inmates/inm-hb-045/health',
    details: 'Tentativa de acesso direto a ficha clínica confidencial do Huambo bloqueada por isolamento de competência.',
    ipAddress: '10.244.12.1',
    jurisdictionStatus: 'BLOCKED_ATTEMPT'
  },
  {
    eventId: 'log-004',
    timestamp: '2026-11-12T08:15:30Z',
    userId: 'user-central-01',
    userName: 'Comissário-Chefe Sebastião Vigário',
    userRole: 'CENTRAL_ADMIN',
    userScopeProvince: 'all',
    action: 'CONSOLIDATED_NATIONAL_REPORT',
    targetResource: 'pnap/provinces/all',
    details: 'Consolidação das 21 províncias da RDPA 2024 emitida com sucesso.',
    ipAddress: '10.244.1.1',
    jurisdictionStatus: 'AUTHORIZED'
  }
];
