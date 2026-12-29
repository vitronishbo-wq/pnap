import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  EyeOff,
  FileCheck2,
  FlaskConical,
  Lock,
  Play,
  RotateCcw,
  Search,
  UserCheck
} from 'lucide-react';
import type {
  ArchiveCategoryId,
  Inmate,
  InmatePrecheckResult,
  PnapUser,
  ProvinceId,
  UserRole
} from '../../types/pnap';
import { MOCK_USERS, PROVINCES_DATA } from '../../data/mockPnapData';
import { ARCHIVE_CATEGORIES_META, resolveArchiveCategoryForInmate } from '../../utils/inmateSearch';
import {
  DevArchiveLabEngine,
  runAll12MandatoryScenarios,
  type ScenarioExecutionReport
} from '../../services/devLabSandbox';

interface DevArchiveLabViewProps {
  currentUser: PnapUser;
  onBackHome: () => void;
}

type LabMainTab = 'workspace' | 'scenarios' | 'audit';

const ROLE_SIMULATION_OPTIONS: Array<{ role: UserRole; label: string }> = [
  { role: 'PENAL_CONTROL', label: 'Controlo Penal (Admissões / Processos)' },
  { role: 'OPERATIONAL_OFFICER', label: 'Oficial Operacional / Registo' },
  { role: 'GATE_SECURITY', label: 'Portaria / Escolta / Movimentações' },
  { role: 'HEALTH_SPECIALIST', label: 'Saúde Prisional (Acesso Clínico)' },
  { role: 'PROVINCIAL_COMMAND', label: 'Comando Provincial' },
  { role: 'AUDITOR_INSPECTOR', label: 'Auditor / Inspector Nacional' },
  { role: 'CENTRAL_ADMIN', label: 'Direcção Geral (Visão Nacional)' }
];

const DEST_ESTABLISHMENTS: Record<ProvinceId, string> = {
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

export const DevArchiveLabView: React.FC<DevArchiveLabViewProps> = ({
  currentUser,
  onBackHome
}) => {
  const [engine] = useState(() => new DevArchiveLabEngine());
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);

  const [mainTab, setMainTab] = useState<LabMainTab>('workspace');
  const [simulatedRole, setSimulatedRole] = useState<UserRole>(currentUser.assignments.role);
  const [selectedCategory, setSelectedCategory] = useState<ArchiveCategoryId>('ALL');
  const [listFilterText, setListFilterText] = useState('');
  const [selectedInmateId, setSelectedInmateId] = useState<string>('lab-det-01');

  // Precheck inputs
  const [qBi, setQBi] = useState('');
  const [qMat, setQMat] = useState('');
  const [qName, setQName] = useState('');
  const [qFather, setQFather] = useState('');
  const [qDob, setQDob] = useState('');
  const [qBio, setQBio] = useState('');
  const [precheck, setPrecheck] = useState<InmatePrecheckResult | null>(null);

  // Action inputs
  const [actionNotice, setActionNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [targetProvince, setTargetProvince] = useState<ProvinceId>('huambo');
  const [processInput, setProcessInput] = useState('PROC-LAB-2026/950');
  const [courtInput, setCourtInput] = useState('Tribunal da Comarca');
  const [crimeInput, setCrimeInput] = useState('Novo Crime / Processo');
  const [docInput, setDocInput] = useState('GUIA-LAB-2026/01');
  const [editNeighborhood, setEditNeighborhood] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [humanReason, setHumanReason] = useState(
    'Conferência física de filiação e sinais particulares'
  );
  const [humanConfirmedBi, setHumanConfirmedBi] = useState('009991099CS046');

  // Scenarios output
  const [scenarioRun, setScenarioRun] = useState<{
    reports: ScenarioExecutionReport[];
    totalFursInitial: number;
    totalFursFinal: number;
    allPassed: boolean;
  } | null>(null);

  const simulatedActor: PnapUser = useMemo(() => {
    const matched = MOCK_USERS.find((u) => u.assignments.role === simulatedRole);
    if (matched) return matched;
    return {
      ...currentUser,
      assignments: { ...currentUser.assignments, role: simulatedRole }
    };
  }, [currentUser, simulatedRole]);

  const counts = engine.getCategoryCounts();
  const filteredList = engine.filterInmates(selectedCategory, listFilterText);
  const selectedInmate: Inmate | undefined =
    engine.getInmateById(selectedInmateId) || filteredList[0] || engine.getAllInmates()[0];

  const projectedView = selectedInmate
    ? engine.projectForRole(selectedInmate, simulatedRole)
    : null;
  const reuseDiff = selectedInmate ? engine.buildReuseDiff(selectedInmate) : null;
  const selectedProcs = selectedInmate ? engine.getProcessesForInmate(selectedInmate.inmateId) : [];
  const selectedMovs = selectedInmate ? engine.getMovementsForInmate(selectedInmate.inmateId) : [];
  const selectedTrfs = selectedInmate ? engine.getTransfersForInmate(selectedInmate.inmateId) : [];
  const auditLogs = engine.getAuditLogs();

  const handleSelectInmate = (inm: Inmate) => {
    setSelectedInmateId(inm.inmateId);
    setEditNeighborhood(inm.profile.neighborhood);
    setEditPhone(inm.profile.emergencyContact.phone);
    setActionNotice(null);
  };

  const handleRunPrecheck = (override?: {
    biNumber?: string;
    matricula?: string;
    fullName?: string;
    fatherName?: string;
    dateOfBirth?: string;
    biometricHash?: string;
  }) => {
    const query = override || {
      biNumber: qBi,
      matricula: qMat,
      fullName: qName,
      fatherName: qFather,
      dateOfBirth: qDob,
      biometricHash: qBio
    };
    const res = engine.runNationalPrecheck(simulatedActor, query);
    setPrecheck(res);
    if (res.inmate) {
      handleSelectInmate(res.inmate);
    }
    bump();
  };

  const handleSimulateDoubtfulPreset = () => {
    setQBi('');
    setQMat('');
    setQName('Sebastiao J Camba');
    setQFather('Joaquim Camba');
    setQDob('1989-07-18');
    setQBio('');
    handleRunPrecheck({
      fullName: 'Sebastiao J Camba',
      fatherName: 'Joaquim Camba',
      dateOfBirth: '1989-07-18'
    });
  };

  const handleResetSandbox = () => {
    engine.reset();
    setPrecheck(null);
    setActionNotice({ ok: true, text: 'Base sintética de 50 FURs reposta na memória local.' });
    setSelectedInmateId('lab-det-01');
    bump();
  };

  const handleRunScenarios = () => {
    const out = runAll12MandatoryScenarios(simulatedActor);
    setScenarioRun(out);
    setMainTab('scenarios');
  };

  const isReadOnlyRole = simulatedRole === 'AUDITOR_INSPECTOR';

  const runAction = (fn: () => { success: boolean; message: string }) => {
    if (isReadOnlyRole) {
      setActionNotice({
        ok: false,
        text: 'Perfil AUDITOR_INSPECTOR em modo de leitura: escrita bloqueada.'
      });
      return;
    }
    const r = fn();
    setActionNotice({ ok: r.success, text: r.message });
    bump();
  };

  return (
    <div className="flex-1 min-h-0 bg-[#081220] border border-blue-900/50 rounded-2xl flex flex-col overflow-hidden text-slate-100">
      {/* Cabeçalho Operacional do Laboratório (Exclusivo DEV) */}
      <div className="px-4 py-3 bg-[#0d1c32] border-b border-blue-900/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <FlaskConical className="w-4 h-4 shrink-0" />
              <span>LABORATÓRIO DE ARQUIVOS E INTERNAMENTOS · AMBIENTE DEV (SANDBOX EM MEMÓRIA)</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
              <span>Base unificada: <strong className="text-slate-200 tabular-nums">{counts.ALL}</strong> FURs · 21 Províncias RDPA 2024</span>
              <span>·</span>
              <span>Separação estrita: zero escrita em Firestore/Produção</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <span>Perfil Simulado:</span>
            <select
              value={simulatedRole}
              onChange={(e) => setSimulatedRole(e.target.value as UserRole)}
              className="bg-[#081220] border border-blue-800/70 rounded-lg px-2 py-1 text-xs text-white cursor-pointer"
            >
              {ROLE_SIMULATION_OPTIONS.map((o) => (
                <option key={o.role} value={o.role}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={handleRunScenarios}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Executar 12 Cenários</span>
          </button>

          <button
            type="button"
            onClick={handleResetSandbox}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Repor Base</span>
          </button>
        </div>
      </div>

      {/* Sub-navegação do Laboratório */}
      <div className="px-4 py-2 bg-[#0a1628] border-b border-blue-950 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMainTab('workspace')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              mainTab === 'workspace'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            Arquivo Unificado e Orquestração
          </button>
          <button
            type="button"
            onClick={() => setMainTab('scenarios')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer tabular-nums ${
              mainTab === 'scenarios'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            12 Cenários Obrigatórios {scenarioRun ? `(${scenarioRun.reports.filter((r) => r.passed).length}/12)` : ''}
          </button>
          <button
            type="button"
            onClick={() => setMainTab('audit')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer tabular-nums ${
              mainTab === 'audit'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            Auditoria Sandbox ({auditLogs.length})
          </button>
        </div>

        <div className="text-[11px] text-slate-400 flex items-center gap-2">
          <Database className="w-3.5 h-3.5 text-emerald-400" />
          <span>1 Pessoa = 1 FUR · Sem duplicação</span>
        </div>
      </div>

      {/* CONTEÚDO PRINCIPAL */}
      {mainTab === 'workspace' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Barra das 9 Categorias sobre a mesma Base Nacional */}
          <div className="px-4 py-2.5 bg-[#0b192c] border-b border-blue-950 flex items-center gap-1.5 overflow-x-auto shrink-0">
            {ARCHIVE_CATEGORIES_META.map((cat) => {
              const active = selectedCategory === cat.id;
              const cnt = counts[cat.id] || 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  title={cat.description}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'bg-blue-600 text-white border-blue-400'
                      : 'bg-[#081220] text-slate-300 border-blue-900/60 hover:bg-slate-800'
                  }`}
                >
                  {cat.label} ({cnt})
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* COLUNA ESQUERDA: Pesquisa / Pré-Check Nacional + Lista de FURs */}
            <div className="lg:col-span-5 border-r border-blue-950 flex flex-col min-h-0 overflow-hidden bg-[#091526]">
              {/* Painel de Consulta Prévia Nacional */}
              <div className="p-3 border-b border-blue-950 space-y-2 shrink-0 bg-[#0b192c]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5" />
                    Consulta Prévia Nacional (BI · Matrícula · Filiação · Biometria)
                  </span>
                  <button
                    type="button"
                    onClick={handleSimulateDoubtfulPreset}
                    className="text-[10px] font-semibold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                  >
                    Testar Caso Duvidoso
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <input
                    type="text"
                    value={qBi}
                    onChange={(e) => setQBi(e.target.value)}
                    placeholder="N.º BI (ex: 009991001LA041)"
                    className="bg-[#081220] border border-blue-900/70 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                  />
                  <input
                    type="text"
                    value={qMat}
                    onChange={(e) => setQMat(e.target.value)}
                    placeholder="Matrícula (ex: LAB-EVD-01)"
                    className="bg-[#081220] border border-blue-900/70 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                  />
                  <input
                    type="text"
                    value={qName}
                    onChange={(e) => setQName(e.target.value)}
                    placeholder="Nome completo / aproximado"
                    className="bg-[#081220] border border-blue-900/70 rounded-lg px-2.5 py-1.5 text-white text-[11px]"
                  />
                  <input
                    type="text"
                    value={qFather}
                    onChange={(e) => setQFather(e.target.value)}
                    placeholder="Filiação (Pai)"
                    className="bg-[#081220] border border-blue-900/70 rounded-lg px-2.5 py-1.5 text-white text-[11px]"
                  />
                  <input
                    type="text"
                    value={qDob}
                    onChange={(e) => setQDob(e.target.value)}
                    placeholder="Nascimento (AAAA-MM-DD)"
                    className="bg-[#081220] border border-blue-900/70 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                  />
                  <input
                    type="text"
                    value={qBio}
                    onChange={(e) => setQBio(e.target.value)}
                    placeholder="Hash Biométrico Demo"
                    className="bg-[#081220] border border-blue-900/70 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={listFilterText}
                    onChange={(e) => setListFilterText(e.target.value)}
                    placeholder="Filtrar lista abaixo por texto..."
                    className="flex-1 bg-[#081220] border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => handleRunPrecheck()}
                    className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg text-[11px] cursor-pointer shrink-0"
                  >
                    Verificar Identidade
                  </button>
                </div>

                {/* Resultado da Consulta Prévia */}
                {precheck && (
                  <div
                    className={`p-2.5 rounded-xl border text-[11px] space-y-1.5 ${
                      precheck.requiresHumanValidation
                        ? 'bg-amber-950/60 border-amber-600/60 text-amber-100'
                        : precheck.recommendedFlow === 'BLOCKED_TERMINAL_DECEASED'
                        ? 'bg-rose-950/60 border-rose-600/60 text-rose-100'
                        : 'bg-[#081220] border-blue-800/70 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span>
                        {precheck.found
                          ? `Correspondência ${precheck.matchConfidence} · ${precheck.recommendedFlow}`
                          : 'Sem registo nacional (1ª Admissão permitida)'}
                      </span>
                      {precheck.inmate && (
                        <span className="font-mono text-[10px] text-blue-300">
                          {precheck.inmate.profile.matricula}
                        </span>
                      )}
                    </div>
                    {precheck.matchedReasons && precheck.matchedReasons.length > 0 && (
                      <div className="text-[10px] text-slate-300">
                        Critérios: {precheck.matchedReasons.join(' · ')}
                      </div>
                    )}
                    {precheck.blockedReason && (
                      <div className="text-[10px] font-semibold text-amber-200">
                        {precheck.blockedReason}
                      </div>
                    )}

                    {/* Interface de Validação Humana para Correspondência Duvidosa/Provável */}
                    {precheck.requiresHumanValidation && precheck.inmate && (
                      <div className="pt-1.5 border-t border-amber-700/50 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase text-amber-300">
                          Validação Humana Obrigatória (Fusão Automática Bloqueada)
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={humanReason}
                            onChange={(e) => setHumanReason(e.target.value)}
                            placeholder="Justificação da decisão..."
                            className="bg-[#081220] border border-amber-700/60 rounded px-2 py-1 text-[10px] text-white"
                          />
                          <input
                            type="text"
                            value={humanConfirmedBi}
                            onChange={(e) => setHumanConfirmedBi(e.target.value)}
                            placeholder="BI confirmado (opcional)"
                            className="bg-[#081220] border border-amber-700/60 rounded px-2 py-1 text-[10px] font-mono text-white"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() => {
                                const r = engine.confirmDoubtfulMatch(
                                  simulatedActor,
                                  precheck.inmate!.inmateId,
                                  humanReason,
                                  humanConfirmedBi
                                );
                                if (r.success) setPrecheck(null);
                                return r;
                              })
                            }
                            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-2.5 py-1 rounded text-[10px] cursor-pointer"
                          >
                            Confirmar Mesma Pessoa (Usar FUR)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() => {
                                const r = engine.rejectDoubtfulMatchCreateNew(
                                  simulatedActor,
                                  precheck.inmate!.inmateId,
                                  humanReason,
                                  {
                                    fullName: qName || 'Cidadão Distinto Confirmado',
                                    biNumber: humanConfirmedBi || '009999888LA049',
                                    gender: 'M',
                                    provinceId: targetProvince,
                                    establishmentId: DEST_ESTABLISHMENTS[targetProvince],
                                    processNumber: processInput,
                                    courtName: courtInput,
                                    crimeCategory: crimeInput
                                  }
                                );
                                if (r.success && r.inmate) {
                                  setPrecheck(null);
                                  handleSelectInmate(r.inmate);
                                }
                                return r;
                              })
                            }
                            className="bg-rose-700 hover:bg-rose-600 text-white font-bold px-2.5 py-1 rounded text-[10px] cursor-pointer"
                          >
                            Rejeitar Fusão (Criar Nova FUR)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Lista Unificada de FURs */}
              <div className="flex-1 overflow-y-auto divide-y divide-blue-950/70">
                {filteredList.map((inm) => {
                  const active = selectedInmate?.inmateId === inm.inmateId;
                  const cat = resolveArchiveCategoryForInmate(inm);
                  const provName = PROVINCES_DATA[inm.provinceId]?.name || inm.provinceId;
                  return (
                    <button
                      key={inm.inmateId}
                      type="button"
                      onClick={() => handleSelectInmate(inm)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center gap-3 transition-colors cursor-pointer ${
                        active ? 'bg-blue-600/20' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <img
                        src={inm.profile.photoUrl}
                        alt={inm.profile.fullName}
                        className="w-10 h-10 rounded-xl object-cover shrink-0 border border-blue-900/60"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white truncate">
                            {inm.profile.fullName}
                          </span>
                          <span className="text-[10px] font-mono text-blue-300 shrink-0 tabular-nums">
                            {inm.profile.matricula}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate tabular-nums mt-0.5">
                          {provName} · {inm.custodyState || inm.currentStatus} · {inm.consolidatedLegalStatus || inm.legal.legalStatus}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate mt-0.5 tabular-nums">
                          BI: {inm.profile.biNumber} · Arquivo: {cat} · Ciclos: {(inm.admissionCycles || []).length} · Proc: {(inm.activeProcessesCount ?? 1)} ativos
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* COLUNA DIREITA: Inspetor de 5 Dimensões + Orquestração da FUR Selecionada */}
            <div className="lg:col-span-7 flex flex-col min-h-0 overflow-y-auto p-4 space-y-4 bg-[#081220]">
              {actionNotice && (
                <div
                  className={`px-3.5 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                    actionNotice.ok
                      ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
                      : 'bg-rose-950/70 border-rose-700/70 text-rose-200'
                  }`}
                >
                  <span>{actionNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setActionNotice(null)}
                    className="font-bold opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {selectedInmate && projectedView && reuseDiff && (
                <>
                  {/* Identidade da FUR Única */}
                  <div className="bg-[#0b192c] border border-blue-900/60 rounded-2xl p-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={selectedInmate.profile.photoUrl}
                        alt={selectedInmate.profile.fullName}
                        className="w-12 h-12 rounded-xl border border-blue-800/70 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-white truncate">
                            {selectedInmate.profile.fullName}
                          </h3>
                          <span className="text-xs font-mono text-blue-300 tabular-nums">
                            {selectedInmate.profile.matricula}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                          ID: {selectedInmate.inmateId} · BI: {selectedInmate.profile.biNumber} · Nasc: {selectedInmate.profile.dateOfBirth}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          Filiação: {selectedInmate.profile.fatherName} / {selectedInmate.profile.motherName}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleRunPrecheck({
                          biNumber: selectedInmate.profile.biNumber !== 'PENDENTE' ? selectedInmate.profile.biNumber : undefined,
                          matricula: selectedInmate.profile.matricula
                        })
                      }
                      className="text-[11px] font-semibold bg-blue-950 hover:bg-blue-900 text-blue-200 border border-blue-700/70 px-3 py-1.5 rounded-lg cursor-pointer"
                    >
                      Executar Pré-Check nesta FUR
                    </button>
                  </div>

                  {/* As 5 Dimensões Ortogonais (Sem confusão de estado) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2">
                    <div className="bg-[#0b192c] border border-blue-950 rounded-xl p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                        1. Situação Jurídica
                      </div>
                      <div className="text-xs font-bold text-white mt-1 tabular-nums">
                        {selectedInmate.consolidatedLegalStatus || selectedInmate.legal.legalStatus}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                        {selectedProcs.filter((p) => p.isActive).length} ativo(s) / {selectedProcs.length} total
                      </div>
                    </div>

                    <div className="bg-[#0b192c] border border-blue-950 rounded-xl p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                        2. Custódia
                      </div>
                      <div className="text-xs font-bold text-amber-300 mt-1 break-words">
                        {selectedInmate.custodyState}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {selectedInmate.isTerminalClosure ? 'Encerramento terminal' : 'Arquivo vivo / recuperável'}
                      </div>
                    </div>

                    <div className="bg-[#0b192c] border border-blue-950 rounded-xl p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                        3. Localização Física
                      </div>
                      <div className="text-xs font-bold text-white mt-1 truncate">
                        {PROVINCES_DATA[selectedInmate.provinceId]?.name}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate tabular-nums">
                        {selectedInmate.establishmentId} · {selectedInmate.cellId}
                      </div>
                    </div>

                    <div className="bg-[#0b192c] border border-blue-950 rounded-xl p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                        4. Ciclo Atual
                      </div>
                      <div className="text-xs font-bold text-emerald-300 mt-1 tabular-nums">
                        Ciclo #{(selectedInmate.admissionCycles || []).length} ·{' '}
                        {selectedInmate.admissionCycles?.[selectedInmate.admissionCycles.length - 1]?.status || 'ATIVO'}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {selectedInmate.admissionCycles?.[selectedInmate.admissionCycles.length - 1]?.entryReason}
                      </div>
                    </div>

                    <div className="bg-[#0b192c] border border-blue-950 rounded-xl p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                        5. Situação Histórica
                      </div>
                      <div className="text-xs font-bold text-white mt-1 tabular-nums">
                        Reentradas: {selectedInmate.reentryCount || 0}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {selectedInmate.judicialRecidivismStatus || 'PRIMARIO'}
                      </div>
                    </div>
                  </div>

                  {/* Proteção RBAC / Sigilo Clínico */}
                  <div className="bg-[#0b192c] border border-blue-950 rounded-xl p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-200 flex items-center gap-1.5">
                        {projectedView.clinicalRedacted ? (
                          <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        Sigilo Clínico e Alertas Operacionais ({simulatedRole})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {projectedView.clinicalRedacted ? 'Prontuário ocultado' : 'Acesso clínico autorizado'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Patologias/Medicação: <span className="font-mono text-slate-200">{projectedView.inmate.health.chronicDiseases.join(', ')}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Bandeiras não-clínicas (segurança/cela):{' '}
                      <strong className="text-slate-200">
                        {selectedInmate.healthAlerts?.hasActiveAlerts
                          ? [
                              selectedInmate.healthAlerts.infectiousRisk ? 'Risco Infecioso' : '',
                              selectedInmate.healthAlerts.mobilityRestricted ? 'Mobilidade Reduzida' : '',
                              ...(selectedInmate.healthAlerts.dietFlags || [])
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : 'Sem restrições operacionais'}
                      </strong>
                    </div>
                  </div>

                  {/* Orquestração Operacional Contextual + Dados Reutilizados vs Atualizáveis */}
                  <div className="bg-[#0b192c] border border-blue-800/60 rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-bold text-blue-300 uppercase tracking-wider">
                      Orquestração na Mesma FUR (Dados Reutilizados vs. Atualizáveis)
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                      <div className="bg-[#081220] border border-slate-800 rounded-xl p-2.5 space-y-1">
                        <div className="font-bold text-emerald-300">Dados Históricos Reutilizados</div>
                        {reuseDiff.reusedFields.map((f) => (
                          <div key={f.fieldPath} className="flex justify-between gap-2 text-slate-300">
                            <span className="text-slate-500">{f.fieldLabel}:</span>
                            <span className="font-medium text-right truncate">{f.currentValue}</span>
                          </div>
                        ))}
                      </div>

                      <div className="bg-[#081220] border border-slate-800 rounded-xl p-2.5 space-y-2">
                        <div className="font-bold text-amber-300">Campos Atualizáveis com Auditoria</div>
                        <div className="space-y-1.5">
                          <label className="block">
                            <span className="text-[10px] text-slate-400">Bairro Atual</span>
                            <input
                              type="text"
                              value={editNeighborhood || selectedInmate.profile.neighborhood}
                              onChange={(e) => setEditNeighborhood(e.target.value)}
                              className="w-full mt-0.5 bg-[#0b192c] border border-blue-900/60 rounded px-2 py-1 text-[11px] text-white"
                            />
                          </label>
                          <label className="block">
                            <span className="text-[10px] text-slate-400">Contacto de Emergência</span>
                            <input
                              type="text"
                              value={editPhone || selectedInmate.profile.emergencyContact.phone}
                              onChange={(e) => setEditPhone(e.target.value)}
                              className="w-full mt-0.5 bg-[#0b192c] border border-blue-900/60 rounded px-2 py-1 text-[11px] text-white font-mono"
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Parâmetros da Operação */}
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
                      <select
                        value={targetProvince}
                        onChange={(e) => setTargetProvince(e.target.value as ProvinceId)}
                        aria-label="Província da operação"
                        className="bg-[#081220] border border-blue-900/70 rounded-lg px-2 py-1.5 text-white cursor-pointer"
                      >
                        {Object.values(PROVINCES_DATA).map((p) => (
                          <option key={p.id} value={p.id}>
                            Prov: {p.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={processInput}
                        onChange={(e) => setProcessInput(e.target.value)}
                        placeholder="N.º Processo"
                        className="bg-[#081220] border border-blue-900/70 rounded-lg px-2 py-1.5 text-white font-mono"
                      />
                      <input
                        type="text"
                        value={courtInput}
                        onChange={(e) => setCourtInput(e.target.value)}
                        placeholder="Tribunal"
                        className="bg-[#081220] border border-blue-900/70 rounded-lg px-2 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={crimeInput}
                        onChange={(e) => setCrimeInput(e.target.value)}
                        placeholder="Tipologia Criminal"
                        aria-label="Tipologia Criminal"
                        className="bg-[#081220] border border-blue-900/70 rounded-lg px-2 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={docInput}
                        onChange={(e) => setDocInput(e.target.value)}
                        placeholder="N.º Guia / Despacho"
                        className="bg-[#081220] border border-blue-900/70 rounded-lg px-2 py-1.5 text-white font-mono"
                      />
                    </div>

                    {/* Botões Contextuais por Estado da FUR */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {selectedInmate.custodyState === 'FALECIDO' && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() =>
                              engine.executeReentryAfterRelease(simulatedActor, {
                                inmateId: selectedInmate.inmateId,
                                provinceId: targetProvince,
                                establishmentId: DEST_ESTABLISHMENTS[targetProvince],
                                reentryReason: 'REINTERNAMENTO_APOS_LIBERTACAO',
                                processNumber: processInput,
                                courtName: courtInput,
                                crimeCategory: crimeInput
                              })
                            )
                          }
                          className="flex items-center gap-1.5 bg-rose-700 hover:bg-rose-600 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Testar Bloqueio Terminal (Óbito)</span>
                        </button>
                      )}

                      {selectedInmate.custodyState === 'LIBERTADO' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                engine.executeReentryAfterRelease(simulatedActor, {
                                  inmateId: selectedInmate.inmateId,
                                  provinceId: targetProvince,
                                  establishmentId: DEST_ESTABLISHMENTS[targetProvince],
                                  reentryReason: 'REINTERNAMENTO_APOS_LIBERTACAO',
                                  processNumber: processInput,
                                  courtName: courtInput,
                                  crimeCategory: crimeInput,
                                  confirmedFields: ['Filiação', 'Data de Nascimento'],
                                  fieldUpdates: [
                                    {
                                      fieldPath: 'profile.neighborhood',
                                      fieldLabel: 'Bairro',
                                      previousValue: selectedInmate.profile.neighborhood,
                                      newValue: editNeighborhood || selectedInmate.profile.neighborhood
                                    },
                                    {
                                      fieldPath: 'profile.emergencyContact.phone',
                                      fieldLabel: 'Contacto Emergência',
                                      previousValue: selectedInmate.profile.emergencyContact.phone,
                                      newValue: editPhone || selectedInmate.profile.emergencyContact.phone
                                    }
                                  ]
                                })
                              )
                            }
                            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                          >
                            Restaurar FUR (Novo Ciclo)
                          </button>

                          {selectedProcs.some((p) => p.suspendedForParole) && (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(() =>
                                  engine.executeReentryAfterRelease(simulatedActor, {
                                    inmateId: selectedInmate.inmateId,
                                    provinceId: targetProvince,
                                    establishmentId: DEST_ESTABLISHMENTS[targetProvince],
                                    reentryReason: 'REVOGACAO_LIBERDADE_CONDICIONAL',
                                    processNumber: selectedInmate.admission.processNumber,
                                    courtName: courtInput,
                                    crimeCategory: selectedInmate.legal.crimeCategory,
                                    revocationOrderNumber: docInput
                                  })
                                )
                              }
                              className="bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                            >
                              Revogar Liberdade Condicional
                            </button>
                          )}
                        </>
                      )}

                      {selectedInmate.custodyState === 'EVADIDO' && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() =>
                              engine.executeRecaptureEvaded(simulatedActor, {
                                inmateId: selectedInmate.inmateId,
                                provinceId: targetProvince,
                                establishmentId: DEST_ESTABLISHMENTS[targetProvince],
                                captureReportNumber: docInput
                              })
                            )
                          }
                          className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                        >
                          Registar Recaptura em {PROVINCES_DATA[targetProvince]?.name}
                        </button>
                      )}

                      {selectedInmate.custodyState === 'HOSPITALIZADO_EXTERNO' && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() =>
                              engine.executeTemporaryMovement(simulatedActor, {
                                inmateId: selectedInmate.inmateId,
                                movementType: 'RETORNO_HOSPITAL',
                                documentNumber: docInput,
                                authorityOrEscort: simulatedActor.profile.fullName
                              })
                            )
                          }
                          className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                        >
                          Registar Retorno Hospitalar (Mesmo Ciclo)
                        </button>
                      )}

                      {selectedInmate.custodyState === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA' && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() =>
                              engine.executeTemporaryMovement(simulatedActor, {
                                inmateId: selectedInmate.inmateId,
                                movementType: 'RETORNO_ATIVIDADE_PRODUTIVA',
                                documentNumber: docInput,
                                authorityOrEscort: simulatedActor.profile.fullName
                              })
                            )
                          }
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                        >
                          Registar Retorno da Actividade Produtiva (Mesmo Ciclo)
                        </button>
                      )}

                      {selectedInmate.custodyState === 'EM_DILIGENCIA_EXTERNA' && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() =>
                              engine.executeTemporaryMovement(simulatedActor, {
                                inmateId: selectedInmate.inmateId,
                                movementType: 'RETORNO_DILIGENCIA',
                                documentNumber: docInput,
                                authorityOrEscort: simulatedActor.profile.fullName
                              })
                            )
                          }
                          className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                        >
                          Registar Retorno de Diligência
                        </button>
                      )}

                      {(selectedInmate.custodyState === 'EM_PASSE_EXTRAPENAL' ||
                        selectedInmate.custodyState === 'NAO_RETORNADO_PASSE') && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                engine.executePassReturn(simulatedActor, {
                                  inmateId: selectedInmate.inmateId,
                                  outcome: 'NO_PRAZO',
                                  documentNumber: docInput
                                })
                              )
                            }
                            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                          >
                            Regresso Passe (No Prazo)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                engine.executePassReturn(simulatedActor, {
                                  inmateId: selectedInmate.inmateId,
                                  outcome: 'APRESENTACAO_VOLUNTARIA',
                                  documentNumber: docInput
                                })
                              )
                            }
                            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                          >
                            Apresentação Voluntária
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                engine.executePassReturn(simulatedActor, {
                                  inmateId: selectedInmate.inmateId,
                                  outcome: 'CAPTURA',
                                  documentNumber: docInput,
                                  provinceId: targetProvince,
                                  establishmentId: DEST_ESTABLISHMENTS[targetProvince]
                                })
                              )
                            }
                            className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                          >
                            Captura Pós-Passe em {PROVINCES_DATA[targetProvince]?.name}
                          </button>
                        </>
                      )}

                      {selectedInmate.custodyState === 'EM_TRANSITO_TRANSFERENCIA' && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() =>
                              engine.executeTransferReception(simulatedActor, {
                                inmateId: selectedInmate.inmateId
                              })
                            )
                          }
                          className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                        >
                          Concluir Receção no Destino
                        </button>
                      )}

                      {selectedInmate.custodyState === 'ATIVO_NA_UNIDADE' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                engine.addJudicialProcessToFur(simulatedActor, {
                                  inmateId: selectedInmate.inmateId,
                                  processNumber: processInput,
                                  courtName: courtInput,
                                  crimeCategory: crimeInput,
                                  legalStatus: 'PREVENTIVO'
                                })
                              )
                            }
                            className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                          >
                            Vincular Novo Processo à FUR
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                engine.executeTemporaryMovement(simulatedActor, {
                                  inmateId: selectedInmate.inmateId,
                                  movementType: 'HOSPITALIZACAO_EXTERNA',
                                  documentNumber: docInput,
                                  authorityOrEscort: 'Escolta Sanitária'
                                })
                              )
                            }
                            className="bg-sky-700 hover:bg-sky-600 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                          >
                            Hospitalizar Externo
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                engine.executeTemporaryMovement(simulatedActor, {
                                  inmateId: selectedInmate.inmateId,
                                  movementType: 'SAIDA_ATIVIDADE_PRODUTIVA',
                                  documentNumber: docInput,
                                  authorityOrEscort: 'Brigada Produtiva'
                                })
                              )
                            }
                            className="bg-emerald-700 hover:bg-emerald-600 text-white font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                          >
                            Destacar Actividade Produtiva
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Processos + Ciclos + Auditoria por Campo */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="bg-[#0b192c] border border-blue-950 rounded-xl p-3 space-y-2">
                      <div className="font-bold text-slate-200 tabular-nums">
                        Processos Associados ({selectedProcs.length})
                      </div>
                      <div className="space-y-1.5">
                        {selectedProcs.map((p) => (
                          <div
                            key={p.processId}
                            className="bg-[#081220] border border-slate-800 rounded-lg p-2 text-[11px]"
                          >
                            <div className="flex justify-between gap-2 font-mono text-white">
                              <span>{p.processNumber}</span>
                              <span className={p.isActive ? 'text-emerald-300' : 'text-slate-400'}>
                                {p.legalStatus}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {p.crimeCategory} · {p.courtName}
                            </div>
                            {p.suspendedForParole && (
                              <div className="text-[10px] text-amber-300 mt-0.5">
                                Suspenso em Liberdade Condicional ({p.paroleAlvaraNumber})
                              </div>
                            )}
                            {p.revocationOrderNumber && (
                              <div className="text-[10px] text-rose-300 mt-0.5">
                                LC Revogada: {p.revocationOrderNumber}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-[#0b192c] border border-blue-950 rounded-xl p-3 space-y-2">
                      <div className="font-bold text-slate-200 tabular-nums">
                        Ciclos de Internamento ({(selectedInmate.admissionCycles || []).length})
                      </div>
                      <div className="space-y-1.5">
                        {(selectedInmate.admissionCycles || []).map((c) => (
                          <div
                            key={c.cycleId}
                            className="bg-[#081220] border border-slate-800 rounded-lg p-2 text-[11px] tabular-nums"
                          >
                            <div className="flex justify-between gap-2 font-bold text-white">
                              <span>Ciclo #{c.cycleNumber} · {c.entryReason}</span>
                              <span className="text-blue-300">{c.status}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {c.entryDate} · {c.provinceId.toUpperCase()} / {c.establishmentId}
                            </div>
                          </div>
                        ))}
                      </div>

                      {selectedTrfs.length > 0 && (
                        <div className="pt-2 border-t border-blue-950 space-y-1">
                          <div className="font-bold text-purple-300 text-[11px]">
                            Transferências ({selectedTrfs.length})
                          </div>
                          {selectedTrfs.map((t) => (
                            <div key={t.transferId} className="text-[10px] text-slate-300">
                              {t.originProvinceId.toUpperCase()} ➔ {t.destinationProvinceId.toUpperCase()} · {t.status}
                            </div>
                          ))}
                        </div>
                      )}

                      {selectedMovs.length > 0 && (
                        <div className="pt-2 border-t border-blue-950 space-y-1">
                          <div className="font-bold text-sky-300 text-[11px]">
                            Movimentações ({selectedMovs.length})
                          </div>
                          {selectedMovs.slice(0, 4).map((m) => (
                            <div key={m.movementId} className="text-[10px] text-slate-300 font-mono">
                              {m.type} · {m.documentNumber}
                            </div>
                          ))}
                        </div>
                      )}

                      {(selectedInmate.fieldAuditTrail || []).length > 0 && (
                        <div className="pt-2 border-t border-blue-950 space-y-1">
                          <div className="font-bold text-amber-300 text-[11px]">
                            Alterações de Dados Auditadas ({selectedInmate.fieldAuditTrail!.length})
                          </div>
                          {selectedInmate.fieldAuditTrail!.map((fa) => (
                            <div key={fa.auditId} className="text-[10px] text-slate-300">
                              {fa.fieldLabel} ({fa.action}): {fa.previousValue || '—'} ➔ {fa.newValue} ({fa.changedByName})
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 12 CENÁRIOS OBRIGATÓRIOS */}
      {mainTab === 'scenarios' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {!scenarioRun ? (
            <div className="bg-[#0b192c] border border-blue-900/60 rounded-2xl p-6 text-center space-y-3">
              <FileCheck2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <div className="text-sm font-bold text-white">
                Suíte Automatizada dos 12 Cenários Obrigatórios
              </div>
              <p className="text-xs text-slate-400 max-w-xl mx-auto">
                Executa os 12 cenários completos sobre uma cópia limpa em memória da base sintética de 50 FURs, comprovando ausência de duplicação e zero impacto em produção.
              </p>
              <button
                type="button"
                onClick={handleRunScenarios}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-xl text-xs cursor-pointer"
              >
                Executar Agora os 12 Cenários
              </button>
            </div>
          ) : (
            <>
              <div className="bg-[#0b192c] border border-emerald-700/60 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
                <div className="flex items-center gap-2 font-bold text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Resultado: {scenarioRun.reports.filter((r) => r.passed).length}/12 Cenários Aprovados
                  </span>
                </div>
                <div className="text-slate-300">
                  FURs antes: <strong className="text-white">{scenarioRun.totalFursInitial}</strong> · FURs após execução:{' '}
                  <strong className="text-white">{scenarioRun.totalFursFinal}</strong> (0 duplicações)
                </div>
              </div>

              <div className="space-y-2.5">
                {scenarioRun.reports.map((rep) => (
                  <div
                    key={rep.scenarioNumber}
                    className={`bg-[#0b192c] border rounded-xl p-3.5 text-xs space-y-2 ${
                      rep.passed ? 'border-blue-900/60' : 'border-rose-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white tabular-nums">
                        Caso {rep.scenarioNumber}: {rep.title}
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          rep.passed ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {rep.passed ? 'APROVADO' : 'FALHOU'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-300">
                      <div><strong className="text-slate-400">Estado anterior:</strong> {rep.initialState}</div>
                      <div><strong className="text-slate-400">Pesquisa:</strong> {rep.searchPerformed}</div>
                      <div><strong className="text-slate-400">FUR localizada:</strong> <span className="font-mono">{rep.locatedFur}</span> ({rep.matchConfidence})</div>
                      <div><strong className="text-slate-400">Decisão:</strong> {rep.systemDecision}</div>
                      <div><strong className="text-slate-400">Operação:</strong> {rep.operationExecuted}</div>
                      <div><strong className="text-slate-400">Estado final:</strong> {rep.finalState}</div>
                      <div><strong className="text-slate-400">Reutilizados:</strong> {rep.reusedData.join(', ')}</div>
                      <div><strong className="text-slate-400">Novos dados:</strong> {rep.newData.join(', ')}</div>
                    </div>
                    <div className="text-[10px] font-mono text-blue-300 border-t border-blue-950 pt-1.5">
                      Auditoria [{rep.auditEventAction}]: {rep.auditEventDetails}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: AUDITORIA DO SANDBOX */}
      {mainTab === 'audit' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
          {auditLogs.length === 0 ? (
            <div className="text-xs text-slate-400 text-center py-8">
              Nenhum evento no sandbox ainda. Realize uma consulta prévia ou operação no Laboratório.
            </div>
          ) : (
            auditLogs.map((evt) => (
              <div
                key={evt.eventId}
                className="bg-[#0b192c] border border-blue-950 rounded-xl p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-blue-300">{evt.action}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums">{evt.timestamp}</span>
                </div>
                <div className="text-[11px] text-slate-200">{evt.details}</div>
                <div className="text-[10px] text-slate-400">
                  Operador: {evt.userName} ({evt.userRole}) · {evt.jurisdictionStatus}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
