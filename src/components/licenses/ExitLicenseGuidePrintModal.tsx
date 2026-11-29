import React, { useState } from 'react';
import { ExtrapenalPassInfo, Inmate } from '../../types/pnap';
import { PROVINCES_DATA } from '../../data/mockPnapData';
import { EXIT_LICENSE_TYPE_LABELS } from '../../utils/exitLicenseWorkflow';
import { Printer, X, ShieldCheck } from 'lucide-react';

interface ExitLicenseGuidePrintModalProps {
  inmate: Inmate;
  pass: ExtrapenalPassInfo;
  establishmentName?: string;
  onClose: () => void;
}

export const ExitLicenseGuidePrintModal: React.FC<ExitLicenseGuidePrintModalProps> = ({
  inmate,
  pass,
  establishmentName,
  onClose
}) => {
  const [imgError, setImgError] = useState(false);
  const license = pass.licenseData;
  const provName = PROVINCES_DATA[inmate.provinceId]?.name || inmate.provinceId.toUpperCase();
  const destProvName =
    (license?.destProvinceId && PROVINCES_DATA[license.destProvinceId]?.name) || provName;
  const guideCode = pass.guideNumber || pass.documentNumber;

  const initials = inmate.profile.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm print:bg-white print:p-0"
    >
      <div className="bg-white text-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col max-h-[90dvh] print:shadow-none print:border-0 print:max-h-none">
        <div className="px-5 py-3 bg-slate-900 text-white flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2 text-xs font-bold">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <span>Guia de Licença de Saída · Art. 73.º, n.º 2 (Lei n.º 8/08)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Guia</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="text-slate-300 hover:text-white p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs leading-relaxed">
          <div className="text-center border-b border-slate-300 pb-3 space-y-0.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              República de Angola · Ministério do Interior · Serviço Penitenciário
            </div>
            <h2 className="text-base font-bold text-slate-900">
              GUIA OFICIAL DE LICENÇA DE SAÍDA
            </h2>
            <div className="text-[11px] font-mono text-slate-700 tabular-nums">
              Guia N.º {guideCode} · Despacho/Doc: {pass.documentNumber} · {establishmentName || inmate.establishmentId} ({provName})
            </div>
          </div>

          <div className="flex items-start gap-4 border border-slate-200 rounded-xl p-3 bg-slate-50">
            {inmate.profile.photoUrl && !imgError ? (
              <img
                src={inmate.profile.photoUrl}
                alt={inmate.profile.fullName}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-20 h-24 object-cover rounded-lg border border-slate-300 shrink-0"
              />
            ) : (
              <div className="w-20 h-24 rounded-lg border border-slate-300 bg-slate-200 flex items-center justify-center font-bold text-lg text-slate-700 shrink-0">
                {initials}
              </div>
            )}
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 flex-1 text-[11px]">
              <div className="col-span-2 text-sm font-bold text-slate-900">
                {inmate.profile.fullName}
              </div>
              <div>
                <span className="text-slate-500">Matrícula:</span>{' '}
                <strong className="font-mono">{inmate.profile.matricula}</strong>
              </div>
              <div>
                <span className="text-slate-500">BI/Doc:</span>{' '}
                <strong className="font-mono">{inmate.profile.biNumber}</strong>
              </div>
              <div>
                <span className="text-slate-500">Situação Penal:</span>{' '}
                <strong>{inmate.consolidatedLegalStatus || inmate.legal.legalStatus}</strong>
              </div>
              <div>
                <span className="text-slate-500">Cela Reservada:</span>{' '}
                <strong className="font-mono">{pass.reservedCellId || inmate.cellId}</strong>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500">Modalidade:</span>{' '}
                <strong>
                  {pass.licenseType ? EXIT_LICENSE_TYPE_LABELS[pass.licenseType] : 'Licença de Saída'}
                </strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border border-slate-200 rounded-xl p-3">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500">Saída Autorizada</div>
              <div className="font-mono font-bold tabular-nums">
                {pass.issuedAt.replace('T', ' ')}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500">Regresso Obrigatório Até</div>
              <div className="font-mono font-bold text-rose-700 tabular-nums">
                {pass.returnDueAt.replace('T', ' ')}
              </div>
            </div>
            <div className="col-span-2">
              <div className="text-[10px] font-bold uppercase text-slate-500">Local de Permanência</div>
              <div>
                {license
                  ? `${license.destStreet}, ${license.destNeighborhood}, ${license.destMunicipality} (${destProvName}) · Tel: ${license.destPhone}`
                  : pass.destinationAddress || 'Conforme despacho anexo'}
              </div>
            </div>
            {license && (
              <div className="col-span-2">
                <div className="text-[10px] font-bold uppercase text-slate-500">Familiar Acolhedor</div>
                <div>
                  {license.hostFamilyName} ({license.hostFamilyRelationship}) · BI {license.hostFamilyBi}
                </div>
              </div>
            )}
          </div>

          {license && (
            <div className="border border-slate-200 rounded-xl p-3 space-y-1">
              <div className="text-[10px] font-bold uppercase text-slate-500">
                Condições de Execução e Custódia
              </div>
              <div>Motivo: {license.detailedReason}</div>
              {license.policeReportingCondition && (
                <div>Apresentação Esquadra PN: {license.policeReportingCondition}</div>
              )}
              {license.prohibitedLocations && (
                <div>Restrições de Locais/Contactos: {license.prohibitedLocations}</div>
              )}
              {license.underEscort && (
                <div className="font-bold text-slate-800">
                  Sob Escolta Permanente: Chefe {license.escortCommanderName} · Efetivo: {license.escortAgents}
                </div>
              )}
            </div>
          )}

          <div className="border border-slate-300 rounded-xl p-3 bg-slate-50 text-[11px] space-y-2">
            <div>
              <strong>Advertência Legal (Art. 76.º Lei n.º 8/08):</strong> O incumprimento injustificado da hora de regresso determina a revogação da licença, conversão em evasão e emissão imediata de mandado de captura.
            </div>
            <div className="grid grid-cols-2 gap-4 pt-3 text-center">
              <div className="border-t border-slate-400 pt-1">
                O Titular ({inmate.profile.fullName})
              </div>
              <div className="border-t border-slate-400 pt-1">
                Autoridade Competente ({pass.authorizedBy})
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
