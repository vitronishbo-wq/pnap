import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface ModalBackButtonProps {
  onClick: () => void;
  label?: string;
  title?: string;
}

export const ModalBackButton: React.FC<ModalBackButtonProps> = ({
  onClick,
  label = 'Voltar',
  title = 'Voltar ao ecrã anterior'
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={label}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700/80 text-xs font-semibold transition-colors cursor-pointer shrink-0"
    >
      <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </button>
  );
};
