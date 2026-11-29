import React, { useState } from 'react';
import type { RecaptureDocumentsBundle } from '../../types/pnap';
import { FileText, Printer, ShieldAlert, X, Scale, CheckCircle2 } from 'lucide-react';

interface RecaptureDocumentsModalProps {
  bundle: RecaptureDocumentsBundle;
  onClose: () => void;
}

type DocTab = 'auto' | 'liquidacao' | 'oficio' | 'cancelamento';

const DOC_TABS: Array<{ id: DocTab; label: string }> = [
  { id: 'auto', label: '1. Auto de Reingresso / Captura' },
  { id: 'liquidacao', label: '2. Certidão de Nova Liquidação' },
  { id: 'oficio', label: '3. Ofício Tribunal / PGR' },
  { id: 'cancelamento', label: '4. Cancelamento Mandado' }
];

export const RecaptureDocumentsModal: React.FC<RecaptureDocumentsModalProps> = ({
  bundle,
  onClose
}) => {
  const [activeDoc, setActiveDoc] = useState<DocTab>('auto');
  const liq = bundle.liquidation;

  const docNumberByTab: Record<DocTab, string> = {
    auto: bundle.autoReingressoNumber,
    liquidacao: bundle.certidaoLiquidacaoNumber,
    oficio: bundle.oficioTribunalPgrNumber,
    cancelamento: bundle.cancelamentoMandadoNumber
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm print:bg-white print:p-0"
    >
      <div className="bg-white text-slate-900 w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col max-h-[92dvh] print:shadow-none print:border-0 print:max-h-none">
        <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2 text-xs font-bold min-w-0">
            <FileText className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="truncate">
              Pacote Oficial de Reingresso / Captura · {bundle.matricula} ({bundle.inmateFullName})
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Documento</span>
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

        {/* Seletor dos 4 documentos gerados */}
        <div className="flex flex-wrap gap-1.5 px-4 py-2.5 bg-slate-100 border-b border-slate-200 print:hidden">
          {DOC_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveDoc(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                activeDoc === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs leading-relaxed">
          {/* Cabeçalho institucional */}
          <div className="text-center border-b border-slate-300 pb-3 space-y-0.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              República de Angola · Ministério do Interior · Serviço Penitenciário (PNAP)
            </div>
            <h2 className="text-base font-bold text-slate-900 uppercase">
              {DOC_TABS.find((t) => t.id === activeDoc)?.label.replace(/^\d+\.\s*/, '')}
            </h2>
            <div className="text-[11px] font-mono text-slate-700 tabular-nums">
              Doc. N.º {docNumberByTab[activeDoc]} · {bundle.establishmentName} ({bundle.provinceName}) ·{' '}
              {bundle.generatedAt.slice(0, 16).replace('T', ' ')}
            </div>
          </div>

          {/* Identificação Única na FUR */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px]">
            <div>
              <span className="text-slate-500 block">Recluso (Mesma FUR)</span>
              <strong className="text-slate-900">{bundle.inmateFullName}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Matrícula Única</span>
              <strong className="font-mono text-slate-900">{bundle.matricula}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">BI / Documento</span>
              <strong className="font-mono text-slate-900">{bundle.biNumber}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Origem da Evasão</span>
              <strong className="text-slate-900">{bundle.originEscapeUnitLabel}</strong>
            </div>
          </div>

          {bundle.isTransferReentry && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-2.5 text-[11px] text-amber-900 font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Reingresso com Transferência Automática na mesma FUR: recolhido em{' '}
                {bundle.establishmentName} ({bundle.provinceName}).
              </span>
            </div>
          )}

          {/* Conteúdo específico por documento */}
          {activeDoc === 'auto' && (
            <div className="space-y-3">
              <div className="border border-slate-200 rounded-xl p-3 space-y-1.5">
                <div className="font-bold text-slate-800 uppercase text-[10px]">
                  1. Dados da Captura / Reingresso ({bundle.reentryModeLabel})
                </div>
                <p className="text-slate-800">{bundle.captureSummary}</p>
              </div>

              <div className="border border-slate-200 rounded-xl p-3 space-y-1.5">
                <div className="font-bold text-slate-800 uppercase text-[10px]">
                  2. Ordem Interna, Revista & Exame Médico de Entrada (Art. 13.º NEP)
                </div>
                <p className="text-slate-800">{bundle.medicalSummary}</p>
              </div>

              <div className="border border-slate-200 rounded-xl p-3 space-y-1.5">
                <div className="font-bold text-slate-800 uppercase text-[10px]">
                  3. Enquadramento Disciplinar, Regime & Licenças (Art. 171.º–175.º NEP)
                </div>
                <p className="text-slate-800">{bundle.disciplinaryAndRegimeSummary}</p>
              </div>

              {bundle.newCrimeSummary && (
                <div className="border border-rose-300 bg-rose-50 rounded-xl p-3 space-y-1">
                  <div className="font-bold text-rose-800 uppercase text-[10px]">
                    4. Novo Processo Criminal Conexo ("Cadeia a Cadeia")
                  </div>
                  <p className="text-rose-900">{bundle.newCrimeSummary}</p>
                </div>
              )}
            </div>
          )}

          {activeDoc === 'liquidacao' && (
            <div className="space-y-3">
              <div className="bg-slate-50 border border-slate-300 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-slate-700" />
                    Cômputo de Suspensão da Pena durante a Evasão (Art. 76.º Lei n.º 8/08)
                  </span>
                  <span className="font-mono text-[11px] bg-rose-100 text-rose-800 px-2 py-0.5 rounded font-bold">
                    +{liq.daysInEscape} dia(s) descontados
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1 font-mono">
                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <span className="text-slate-500 block font-sans">Início Cumprimento</span>
                    <strong>{liq.sentenceStartDate}</strong>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <span className="text-slate-500 block font-sans">Dias Cumpridos Antes</span>
                    <strong>{liq.servedDaysBeforeEscape} dias</strong>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <span className="text-slate-500 block font-sans">Data Evasão (D_ev)</span>
                    <strong>{liq.escapeDate}</strong>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <span className="text-slate-500 block font-sans">Data Captura (D_cap)</span>
                    <strong>{liq.captureDate}</strong>
                  </div>
                </div>
              </div>

              {liq.isCondemnedSentence ? (
                <table className="w-full border border-slate-300 text-[11px]">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="text-left p-2 border-b border-slate-300">Marco Penal</th>
                      <th className="text-left p-2 border-b border-slate-300">Data Anterior</th>
                      <th className="text-left p-2 border-b border-slate-300">Desconto (Fuga)</th>
                      <th className="text-left p-2 border-b border-slate-300">Nova Data Recalculada</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    <tr className="border-b border-slate-200">
                      <td className="p-2 font-sans font-semibold">1/4 da Pena (Licenças)</td>
                      <td className="p-2">{liq.previousQuarterDate || 'N/D'}</td>
                      <td className="p-2 text-rose-700">+{liq.daysInEscape}d</td>
                      <td className="p-2 font-bold text-slate-900">{liq.newQuarterDate || 'N/D'}</td>
                    </tr>
                    <tr className="border-b border-slate-200">
                      <td className="p-2 font-sans font-semibold">1/2 da Pena (Lib. Condicional)</td>
                      <td className="p-2">{liq.previousHalfDate || 'N/D'}</td>
                      <td className="p-2 text-rose-700">+{liq.daysInEscape}d</td>
                      <td className="p-2 font-bold text-slate-900">{liq.newHalfDate || 'N/D'}</td>
                    </tr>
                    <tr className="border-b border-slate-200">
                      <td className="p-2 font-sans font-semibold">2/3 da Pena (Lib. Condicional)</td>
                      <td className="p-2">{liq.previousTwoThirdsDate || 'N/D'}</td>
                      <td className="p-2 text-rose-700">+{liq.daysInEscape}d</td>
                      <td className="p-2 font-bold text-slate-900">{liq.newTwoThirdsDate || 'N/D'}</td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td className="p-2 font-sans font-bold">Termo Integral da Pena</td>
                      <td className="p-2">{liq.previousEndDate || 'N/D'}</td>
                      <td className="p-2 text-rose-700 font-bold">+{liq.daysInEscape}d</td>
                      <td className="p-2 font-bold text-rose-800">{liq.newEndDate || 'N/D'}</td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-700">
                  Recluso em Prisão Preventiva: registada suspensão de custódia por {liq.daysInEscape} dia(s) para efeitos de controlo de prazos processuais.
                </div>
              )}

              <div className="text-[11px] text-slate-600 flex items-center justify-between pt-2">
                <span>Elaborado por Controlo Penal: <strong>{liq.calculatedBy}</strong></span>
                <span>Homologação do Diretor do EP: ____________________________</span>
              </div>
            </div>
          )}

          {activeDoc === 'oficio' && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="font-bold text-slate-900">
                Ao Meritíssimo Juiz da Causa & Digníssimo Procurador da República (PGR)
              </div>
              <p>
                Cumpre-nos comunicar formalmente que o recluso <strong>{bundle.inmateFullName}</strong>,
                matrícula nacional única <strong>{bundle.matricula}</strong>, BI <strong>{bundle.biNumber}</strong>,
                que se encontrava em situação de evasão desde <strong>{liq.escapeDate}</strong>, deu
                reingresso sob custódia prisional em <strong>{liq.captureDate}</strong> no{' '}
                <strong>{bundle.establishmentName} ({bundle.provinceName})</strong>.
              </p>
              <p>{bundle.captureSummary}</p>
              <p>{bundle.medicalSummary}</p>
              {liq.isCondemnedSentence && (
                <p>
                  Nos termos do Art. 24.º e 76.º da Lei n.º 8/08, foi efetuada nova liquidação de pena
                  descontando <strong>{liq.daysInEscape} dia(s)</strong> de ausência, fixando-se o novo
                  termo integral em <strong>{liq.newEndDate}</strong> (1/2 em {liq.newHalfDate}; 2/3 em{' '}
                  {liq.newTwoThirdsDate}).
                </p>
              )}
              {bundle.newCrimeSummary && <p className="font-semibold text-rose-800">{bundle.newCrimeSummary}</p>}
            </div>
          )}

          {activeDoc === 'cancelamento' && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>Ordem de Cancelamento de Mandado de Captura & Alerta Nacional</span>
              </div>
              <div className="text-[11px] font-semibold text-slate-600">
                Destinatários: Polícia Nacional (PN) · SIC · Direcção Provincial · Direcção Geral PNAP
              </div>
              <p>
                Pelo presente instrumento oficial n.º <strong>{bundle.cancelamentoMandadoNumber}</strong>,
                determina-se o <strong>imediato cancelamento do Mandado de Captura</strong> e remoção da
                situação de procurado emitida contra <strong>{bundle.inmateFullName}</strong> (Matrícula{' '}
                <strong>{bundle.matricula}</strong> · BI <strong>{bundle.biNumber}</strong>), por ter
                regressado efetivamente à custódia penitenciária em{' '}
                <strong>{bundle.establishmentName} ({bundle.provinceName})</strong>.
              </p>
              <p>{bundle.captureSummary}</p>
              <p>{bundle.disciplinaryAndRegimeSummary}</p>
            </div>
          )}

          {/* Assinaturas */}
          <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-200 text-center text-[10px] text-slate-600">
            <div>
              <div className="border-t border-slate-400 pt-1">Controlo Penal</div>
            </div>
            <div>
              <div className="border-t border-slate-400 pt-1">Ordem Interna / Saúde</div>
            </div>
            <div>
              <div className="border-t border-slate-400 pt-1">O Diretor do Estabelecimento</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
