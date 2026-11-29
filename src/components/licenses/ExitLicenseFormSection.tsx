import React, { useEffect, useMemo } from 'react';
import {
  EstablishmentProfile,
  ExitLicenseRequestData,
  ExitLicenseType,
  ExitLicenseUrgencyKinship,
  Inmate,
  JudicialProcess,
  PnapUser,
  ProvinceId
} from '../../types/pnap';
import { PROVINCES_DATA } from '../../data/mockPnapData';
import { PROVINCE_MUNICIPALITIES } from '../../data/angolaGeography';
import {
  EXIT_LICENSE_KINSHIP_LABELS,
  EXIT_LICENSE_SHORT_LABELS,
  ExitLicenseValidationResult,
  MAX_ORDINARY_ANNUAL_COUNT,
  MAX_PROLONGED_ANNUAL_DAYS,
  evaluateExitLicenseEligibility,
  validateExitLicenseRequest
} from '../../utils/exitLicenseWorkflow';
import { AlertTriangle, CheckCircle2, Lock, ShieldAlert } from 'lucide-react';

interface ExitLicenseFormSectionProps {
  inmate?: Inmate;
  establishment?: EstablishmentProfile | null;
  processes: JudicialProcess[];
  currentUser: PnapUser;
  value: ExitLicenseRequestData;
  onChange: (next: ExitLicenseRequestData) => void;
  onValidationChange?: (res: ExitLicenseValidationResult | null) => void;
}

const ALL_PROVINCES = Object.values(PROVINCES_DATA);

export const ExitLicenseFormSection: React.FC<ExitLicenseFormSectionProps> = ({
  inmate,
  establishment,
  processes,
  currentUser,
  value,
  onChange,
  onValidationChange
}) => {
  const eligibility = useMemo(() => {
    if (!inmate) return null;
    return evaluateExitLicenseEligibility(inmate, establishment, processes, {
      preventiveCreditDays: value.preventiveCreditDays
    });
  }, [inmate, establishment, processes, value.preventiveCreditDays]);

  const validation = useMemo(() => {
    if (!inmate) return null;
    return validateExitLicenseRequest(inmate, establishment, processes, value);
  }, [inmate, establishment, processes, value]);

  useEffect(() => {
    onValidationChange?.(validation);
  }, [validation, onValidationChange]);

  // Se o tipo selecionado ficou bloqueado para este recluso, comuta automaticamente para o primeiro permitido (ex.: EXTRAORDINARIA)
  useEffect(() => {
    if (!eligibility) return;
    if (!eligibility.byType[value.licenseType].allowed) {
      const firstAllowed = (['ORDINARIA', 'PROLONGADA', 'EXTRAORDINARIA'] as ExitLicenseType[]).find(
        (t) => eligibility.byType[t].allowed
      );
      if (firstAllowed && firstAllowed !== value.licenseType) {
        onChange({
          ...value,
          licenseType: firstAllowed,
          underEscort: firstAllowed === 'EXTRAORDINARIA' ? true : value.underEscort
        });
      }
    }
  }, [eligibility, value.licenseType]);

  if (!inmate || !eligibility) {
    return (
      <div className="bg-[#0b192c] border border-amber-700/50 rounded-xl p-3 text-[11px] text-amber-200">
        Selecione um recluso ativo na unidade para calcular elegibilidade legal (Lei n.º 8/08, Art. 72.º–76.º).
      </div>
    );
  }

  const municipalities = PROVINCE_MUNICIPALITIES[value.destProvinceId] || [];
  const isDirectorOrCommand = [
    'CENTRAL_ADMIN',
    'PROVINCIAL_COMMAND',
    'ESTABLISHMENT_DIRECTOR'
  ].includes(currentUser.assignments.role);
  const requiresJudge =
    value.licenseType === 'PROLONGADA' ||
    (value.licenseType === 'EXTRAORDINARIA' && eligibility.isPreventiveOnly);

  const patch = (partial: Partial<ExitLicenseRequestData>) =>
    onChange({ ...value, ...partial });

  const patchOpinions = (
    partial: Partial<ExitLicenseRequestData['technicalOpinions']>
  ) =>
    onChange({
      ...value,
      technicalOpinions: { ...value.technicalOpinions, ...partial }
    });

  const handleSelectType = (type: ExitLicenseType) => {
    if (!eligibility.byType[type].allowed) return;
    onChange({
      ...value,
      licenseType: type,
      underEscort: type === 'EXTRAORDINARIA' ? true : false
    });
  };

  return (
    <div className="space-y-3 bg-[#0b192c] border border-amber-700/50 rounded-2xl p-3 text-xs">
      {/* Resumo Automático de Elegibilidade (Art. 72.º-75.º) */}
      <div className="border-b border-blue-900/60 pb-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-amber-300">
            Elegibilidade Legal · Lei n.º 8/08 (Art. 72.º–76.º)
          </span>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 tabular-nums">
            <span>
              {eligibility.isPreventiveOnly
                ? 'Prisão Preventiva'
                : `Condenado (${eligibility.totalSentenceMonths}m)`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Cumprido: <strong className="text-white">{eligibility.percentServed}%</strong>
            </span>
            {!eligibility.isPreventiveOnly && (
              <>
                <span aria-hidden="true">·</span>
                <span className={eligibility.quarterReached ? 'text-emerald-300' : 'text-rose-300'}>
                  1/4: {eligibility.eligibilityDate}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              Ord: {eligibility.usedOrdinaryCount}/{MAX_ORDINARY_ANNUAL_COUNT}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Prol: {eligibility.usedProlongedDays}/{MAX_PROLONGED_ANNUAL_DAYS}d
            </span>
          </div>
        </div>

        {inmate.pendingExitLicense && (
          <div className="flex items-center gap-2 text-[11px] text-amber-300 bg-amber-950/50 border border-amber-700/60 rounded-lg px-2.5 py-1.5">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              Pedido pendente de despacho do Diretor ({inmate.pendingExitLicense.guideNumber}). Conclua o despacho na aba Licenças antes de instruir novo pedido.
            </span>
          </div>
        )}

        {(eligibility.hasActiveDisciplinarySanction || eligibility.hasRevocationBan) && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-rose-300 bg-rose-950/50 border border-rose-700/60 rounded-lg px-2.5 py-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {eligibility.hasActiveDisciplinarySanction
                ? `Sanção ativa: ${eligibility.activeSanctionDetail}. `
                : ''}
              {eligibility.hasRevocationBan
                ? `Interdição por revogação anterior até ${eligibility.revocationBanUntil}.`
                : ''}
            </span>
          </div>
        )}
      </div>

      {/* Seletor de Tipo de Licença com Bloqueios Explícitos */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(['ORDINARIA', 'PROLONGADA', 'EXTRAORDINARIA'] as ExitLicenseType[]).map((type) => {
            const gate = eligibility.byType[type];
            const selected = value.licenseType === type;
            return (
              <button
                key={type}
                type="button"
                disabled={!gate.allowed}
                onClick={() => handleSelectType(type)}
                className={`px-3 py-2 rounded-xl border text-left transition-colors ${
                  !gate.allowed
                    ? 'bg-slate-900/60 border-slate-800 text-slate-500 cursor-not-allowed opacity-70'
                    : selected
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold cursor-pointer'
                    : 'bg-[#10233f] border-blue-900/70 text-slate-200 hover:border-amber-500/60 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="truncate">{EXIT_LICENSE_SHORT_LABELS[type]}</span>
                  {!gate.allowed && <Lock className="w-3 h-3 text-rose-400 shrink-0" />}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                  {type === 'ORDINARIA'
                    ? 'Diretor EP · 5x/ano'
                    : type === 'PROLONGADA'
                    ? 'Juiz · 20–60d/ano'
                    : eligibility.isPreventiveOnly
                    ? 'Juiz/MP · c/ Escolta'
                    : 'Diretor EP · c/ Escolta'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Motivos de bloqueio para tipos desativados */}
        {(['ORDINARIA', 'PROLONGADA'] as ExitLicenseType[]).some(
          (t) => !eligibility.byType[t].allowed
        ) && (
          <div className="text-[10px] text-rose-300/90 space-y-0.5 px-1">
            {(['ORDINARIA', 'PROLONGADA'] as ExitLicenseType[]).map((t) =>
              !eligibility.byType[t].allowed ? (
                <div key={t}>
                  <strong>{EXIT_LICENSE_SHORT_LABELS[t]} bloqueada:</strong>{' '}
                  {eligibility.byType[t].reasons[0]}
                </div>
              ) : null
            )}
          </div>
        )}
      </div>

      {/* Pedido, Destino e Familiar Acolhedor */}
      <div className="space-y-2 pt-1 border-t border-blue-900/50">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Pedido, Destino e Familiar Acolhedor
        </div>
        <input
          type="text"
          value={value.detailedReason}
          onChange={(e) => patch({ detailedReason: e.target.value })}
          placeholder="Motivo detalhado do pedido de licença *"
          className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
          required
        />

        {value.licenseType === 'EXTRAORDINARIA' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={value.urgencyKinship || ''}
              onChange={(e) =>
                patch({ urgencyKinship: (e.target.value || undefined) as ExitLicenseUrgencyKinship | undefined })
              }
              aria-label="Parentesco urgente"
              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-3 py-1.5 text-white"
              required
            >
              <option value="">Parentesco Urgente (Art. 74.º) *</option>
              {Object.entries(EXIT_LICENSE_KINSHIP_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={value.urgencyDocumentRef || ''}
              onChange={(e) => patch({ urgencyDocumentRef: e.target.value })}
              placeholder="Ref. Atestado Médico / Certidão Óbito *"
              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-3 py-1.5 text-white font-mono"
              required
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={value.destProvinceId}
            onChange={(e) => {
              const nextProv = e.target.value as ProvinceId;
              const nextMun = PROVINCE_MUNICIPALITIES[nextProv]?.[0] || '';
              patch({ destProvinceId: nextProv, destMunicipality: nextMun });
            }}
            aria-label="Província de destino"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
            required
          >
            {ALL_PROVINCES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {municipalities.length > 0 ? (
            <select
              value={value.destMunicipality}
              onChange={(e) => patch({ destMunicipality: e.target.value })}
              aria-label="Município de destino"
              className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
              required
            >
              <option value="">Município *</option>
              {municipalities.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={value.destMunicipality}
              onChange={(e) => patch({ destMunicipality: e.target.value })}
              placeholder="Município *"
              className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
              required
            />
          )}

          <input
            type="text"
            value={value.destNeighborhood}
            onChange={(e) => patch({ destNeighborhood: e.target.value })}
            placeholder="Bairro *"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={value.destStreet}
            onChange={(e) => patch({ destStreet: e.target.value })}
            placeholder="Rua / Casa / Referência *"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
            required
          />
          <input
            type="text"
            value={value.destPhone}
            onChange={(e) => patch({ destPhone: e.target.value })}
            placeholder="Telefone de Contacto *"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white font-mono"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={value.hostFamilyName}
            onChange={(e) => patch({ hostFamilyName: e.target.value })}
            placeholder="Familiar Acolhedor (Nome) *"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
            required
          />
          <input
            type="text"
            value={value.hostFamilyRelationship}
            onChange={(e) => patch({ hostFamilyRelationship: e.target.value })}
            placeholder="Parentesco *"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
            required
          />
          <input
            type="text"
            value={value.hostFamilyBi}
            onChange={(e) => patch({ hostFamilyBi: e.target.value })}
            placeholder="BI do Familiar *"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white font-mono"
            required
          />
        </div>

        {/* Datas Exatas & Dias de Detenção Preventiva Descontados */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">
              Data/Hora Saída *
            </label>
            <input
              type="datetime-local"
              value={value.exitDateTime}
              onChange={(e) => patch({ exitDateTime: e.target.value })}
              className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white tabular-nums"
              required
            />
          </div>
          <div>
            <label className="block text-[10px] text-amber-300 mb-1">
              Data/Hora Limite Regresso *
            </label>
            <input
              type="datetime-local"
              value={value.returnDueAt}
              onChange={(e) => patch({ returnDueAt: e.target.value })}
              className="w-full bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white tabular-nums"
              required
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">
              Dias Preventiva Descontados
            </label>
            <input
              type="number"
              min={0}
              value={value.preventiveCreditDays ?? 0}
              onChange={(e) => patch({ preventiveCreditDays: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white font-mono tabular-nums"
            />
          </div>
        </div>

        {validation && validation.computedHours > 0 && (
          <div className="text-[11px] text-slate-300 tabular-nums">
            Duração calculada: <strong className="text-white">{validation.computedHours}h</strong> ({validation.computedDays} dia(s))
          </div>
        )}
      </div>

      {/* Pareceres Técnicos Obrigatórios (Art. 73.º) */}
      <div className="space-y-2 pt-2 border-t border-blue-900/50">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Pareceres Técnicos Obrigatórios (Art. 73.º Lei n.º 8/08)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={value.technicalOpinions.rehabEvolutionRating}
            onChange={(e) =>
              patchOpinions({
                rehabEvolutionRating: e.target.value as 'POSITIVA' | 'NEUTRA' | 'DESFAVORAVEL'
              })
            }
            aria-label="Evolução do Plano Individual"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
          >
            <option value="POSITIVA">Evolução Plano: Positiva</option>
            <option value="NEUTRA">Evolução Plano: Neutra</option>
            <option value="DESFAVORAVEL">Evolução Plano: Desfavorável</option>
          </select>
          <select
            value={value.technicalOpinions.rehabRiskLevel}
            onChange={(e) =>
              patchOpinions({ rehabRiskLevel: e.target.value as 'BAIXO' | 'MEDIO' | 'ALTO' })
            }
            aria-label="Avaliação de risco"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
          >
            <option value="BAIXO">Risco: Baixo</option>
            <option value="MEDIO">Risco: Médio</option>
            <option value="ALTO">Risco: Alto</option>
          </select>
          <input
            type="text"
            value={value.technicalOpinions.rehabSpecialistName}
            onChange={(e) => patchOpinions({ rehabSpecialistName: e.target.value })}
            placeholder="Especialista Reabilitação/Psicologia *"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
            required
          />
        </div>
        <input
          type="text"
          value={value.technicalOpinions.rehabPsychOpinion}
          onChange={(e) => patchOpinions({ rehabPsychOpinion: e.target.value })}
          placeholder="Parecer de Reabilitação / Psicologia (comportamento e integração familiar) *"
          className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={value.technicalOpinions.internalOrderOfficerName}
            onChange={(e) => patchOpinions({ internalOrderOfficerName: e.target.value })}
            placeholder="Oficial Ordem Interna / Controlo Penal *"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
            required
          />
          <input
            type="text"
            value={value.technicalOpinions.internalOrderOpinion}
            onChange={(e) => patchOpinions({ internalOrderOpinion: e.target.value })}
            placeholder="Parecer Ordem Interna / Controlo Penal *"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
            required
          />
        </div>
        <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={value.technicalOpinions.disciplinaryClearConfirmed}
            onChange={(e) => patchOpinions({ disciplinaryClearConfirmed: e.target.checked })}
            className="accent-emerald-500"
          />
          <span>Confirmada regularidade disciplinar e ausência de impedimentos de segurança</span>
        </label>
      </div>

      {/* Decisão Judicial / Diretor, Condições e Escolta */}
      <div className="space-y-2 pt-2 border-t border-blue-900/50">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          {requiresJudge ? 'Despacho Judicial / MP (Obrigatório)' : 'Competência do Diretor & Condições'}
        </div>

        {requiresJudge ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={value.judicialDispatchNumber || ''}
              onChange={(e) => patch({ judicialDispatchNumber: e.target.value })}
              placeholder="N.º Despacho / Mandado Juiz-MP *"
              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-3 py-1.5 text-white font-mono"
              required
            />
            <input
              type="text"
              value={value.judicialAuthorityName || ''}
              onChange={(e) => patch({ judicialAuthorityName: e.target.value })}
              placeholder="Juiz / Procurador Titular *"
              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-3 py-1.5 text-white"
              required
            />
            <input
              type="text"
              value={value.judicialDispatchAttachmentRef || ''}
              onChange={(e) => patch({ judicialDispatchAttachmentRef: e.target.value })}
              placeholder="Ref. Ficheiro / Anexo Despacho *"
              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-3 py-1.5 text-white font-mono"
              required
            />
          </div>
        ) : (
          <div className="text-[11px] text-slate-300">
            {isDirectorOrCommand
              ? 'Despacho imediato pelo Diretor do EP / Comando.'
              : 'Instrução será enviada para despacho final do Diretor do EP antes da saída física.'}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={value.policeReportingCondition || ''}
            onChange={(e) => patch({ policeReportingCondition: e.target.value })}
            placeholder="Condição: Apresentação na Esquadra PN (opcional)"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
          />
          <input
            type="text"
            value={value.prohibitedLocations || ''}
            onChange={(e) => patch({ prohibitedLocations: e.target.value })}
            placeholder="Condição: Proibição de locais / contactos (opcional)"
            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
          />
        </div>

        {(value.licenseType === 'EXTRAORDINARIA' || value.underEscort) && (
          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-[11px] text-amber-200">
              <input
                type="checkbox"
                checked={value.licenseType === 'EXTRAORDINARIA' ? true : value.underEscort}
                disabled={value.licenseType === 'EXTRAORDINARIA'}
                onChange={(e) => patch({ underEscort: e.target.checked })}
                className="accent-amber-500"
              />
              <span>Saída sob custódia / escolta permanente (Obrigatório até 12h · Art. 74.º)</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={value.escortCommanderName || ''}
                onChange={(e) => patch({ escortCommanderName: e.target.value })}
                placeholder="Chefe da Escolta *"
                className="bg-[#10233f] border border-amber-700/70 rounded-xl px-3 py-1.5 text-white"
                required={value.licenseType === 'EXTRAORDINARIA'}
              />
              <input
                type="text"
                value={value.escortAgents || ''}
                onChange={(e) => patch({ escortAgents: e.target.value })}
                placeholder="Agentes da Escolta e Viatura *"
                className="bg-[#10233f] border border-amber-700/70 rounded-xl px-3 py-1.5 text-white"
                required={value.licenseType === 'EXTRAORDINARIA'}
              />
            </div>
          </div>
        )}
      </div>

      {/* Painel de Bloqueios ou Prontidão */}
      {validation && !validation.valid ? (
        <div className="bg-rose-950/60 border border-rose-700/70 rounded-xl p-2.5 space-y-1 text-[11px] text-rose-200">
          <div className="font-bold flex items-center gap-1.5 text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Bloqueios Ativos ({validation.errors.length})</span>
          </div>
          <ul className="list-disc pl-4 space-y-0.5">
            {validation.errors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="bg-emerald-950/40 border border-emerald-700/60 rounded-xl px-3 py-2 flex items-center gap-2 text-[11px] text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Requisitos legais da Lei n.º 8/08 verificados para emissão da Guia de Licença de Saída.</span>
        </div>
      )}
    </div>
  );
};
