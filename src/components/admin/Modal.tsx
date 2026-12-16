'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

// Shared field/button styling — import these into any modal so every
// dialog in /admin uses the same inputs, selects, textareas and buttons.
export const MODAL_LABEL = 'text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2';
export const MODAL_INPUT = 'w-full px-5 py-3.5 bg-gray-50 border border-transparent focus:border-primary/30 focus:bg-white rounded-2xl outline-none font-bold text-sm transition-all text-gray-900 placeholder:text-gray-400 placeholder:font-medium';
export const MODAL_SELECT = 'w-full pl-5 pr-12 py-3.5 bg-gray-50 border border-transparent focus:border-primary/30 focus:bg-white rounded-2xl outline-none appearance-none font-bold text-sm transition-all text-gray-900';
export const MODAL_TEXTAREA = `${MODAL_INPUT} resize-none`;
export const MODAL_BTN_PRIMARY = 'px-8 py-4 bg-primary text-white rounded-[20px] font-bold shadow-lg shadow-primary/20 hover:bg-primary-container transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-60';
export const MODAL_BTN_SECONDARY = 'px-8 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900 hover:bg-gray-50 transition-all';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'md' | 'lg' | 'xl';
  footer?: React.ReactNode;
  children: React.ReactNode;
  // Sobrescreve as classes do wrapper do corpo — use quando o conteúdo
  // precisa gerenciar sua própria rolagem (ex: duas colunas cada uma com
  // scroll independente) em vez do scroll único padrão do corpo do modal.
  bodyClassName?: string;
}

const DEFAULT_BODY_CLASSNAME = 'flex-1 px-6 py-6 md:px-10 md:py-10 overflow-y-auto custom-scrollbar';

const SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'md:w-[90vw] max-w-2xl',
  lg: 'md:w-[90vw] max-w-[1800px]',
  xl: 'md:w-[90vw] max-w-[1800px]',
};

export default function Modal({ isOpen, onClose, title, subtitle, size = 'lg', footer, children, bodyClassName }: ModalProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4 md:p-8">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300"
        onClick={onClose}
      />

      {/* Modal Content */}
      <div className={`bg-white dark:bg-gray-900 w-full ${SIZE_CLASSES[size]} h-full sm:h-[90vh] rounded-none sm:rounded-[32px] shadow-2xl relative z-10 flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-300`}>
        {/* Header */}
        <div className="flex-none px-6 py-6 md:px-10 md:py-8 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/50">
          <div className="min-w-0">
            <h3 className="text-lg md:text-2xl font-black text-gray-900 dark:text-white tracking-tight truncate">{title}</h3>
            {subtitle && <p className="text-[10px] md:text-xs text-gray-400 font-black uppercase tracking-widest mt-1">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="flex-none p-2.5 md:p-3 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-2xl transition-all text-gray-400 hover:text-gray-900 dark:hover:text-white ml-4"
          >
            <X size={22} />
          </button>
        </div>

        {/* Body */}
        <div className={bodyClassName ?? DEFAULT_BODY_CLASSNAME}>
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="flex-none px-6 py-5 md:px-10 md:py-8 border-t border-gray-100 dark:border-gray-800 flex flex-col-reverse sm:flex-row justify-end sm:justify-between gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
