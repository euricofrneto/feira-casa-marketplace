'use client';

import React, { useEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Loader2, X } from 'lucide-react';
import { saveMyDocumentAction } from '@/actions/account';
import { validateCPF, validateCNPJ } from '@/lib/validations';

interface DocumentRequiredModalProps {
  kind: 'cpf' | 'cnpj';  // pessoa física pede CPF; comprador B2B pede CNPJ
  onSaved: () => void;   // CPF salvo: quem abriu o modal continua o que estava fazendo
  onCancel: () => void;
}

function maskCpf(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

function maskCnpj(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

// Aparece no checkout quando o comprador não tem documento válido: a nota fiscal
// exige CPF (pessoa física) ou CNPJ (B2B). Fica salvo no cadastro, então não é
// pedido de novo nas próximas compras.
export default function DocumentRequiredModal({ kind, onSaved, onCancel }: DocumentRequiredModalProps) {
  const label = kind === 'cnpj' ? 'CNPJ' : 'CPF';
  const mask = kind === 'cnpj' ? maskCnpj : maskCpf;
  const isValid = kind === 'cnpj' ? validateCNPJ : validateCPF;
  const digitsNeeded = kind === 'cnpj' ? 14 : 11;
  const [cpf, setCpf] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    inputRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onCancel]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid(cpf)) { setError(`${label} inválido. Confira os ${digitsNeeded} dígitos.`); return; }
    setError('');
    startTransition(async () => {
      const res = await saveMyDocumentAction(cpf);
      if (res.success) onSaved();
      else setError(res.error || `Não foi possível salvar o ${label}.`);
    });
  };

  return createPortal(
    <div
      onClick={onCancel}
      style={{ position: 'fixed', inset: 0, zIndex: 100000, background: 'rgba(15,23,15,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="doc-modal-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        style={{ width: '100%', maxWidth: 440, background: 'white', borderRadius: 24, padding: 28, boxShadow: '0 24px 80px rgba(0,0,0,0.35)', fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <div style={{ width: 48, height: 48, borderRadius: 14, background: '#eef7f2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FileText size={24} color="#125d30" />
          </div>
          <button type="button" onClick={onCancel} aria-label="Fechar" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#707a6b' }}>
            <X size={20} />
          </button>
        </div>

        <h2 id="doc-modal-title" style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 800, color: '#1b1c19' }}>
          Informe seu {label}
        </h2>
        <p style={{ margin: '0 0 18px', fontSize: 14, color: '#707a6b', lineHeight: 1.5 }}>
          O {label} é obrigatório para a emissão da nota fiscal da sua compra. Ele fica salvo no seu cadastro e você não precisa informar de novo.
        </p>

        <label htmlFor="doc-input" style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#40493c', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>
          {label}
        </label>
        <input
          id="doc-input"
          ref={inputRef}
          value={cpf}
          onChange={(e) => { setCpf(mask(e.target.value)); setError(''); }}
          inputMode="numeric"
          autoComplete="off"
          placeholder={kind === 'cnpj' ? '00.000.000/0000-00' : '000.000.000-00'}
          style={{ width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: 12, border: `1px solid ${error ? '#ba1a1a' : '#e1e4e1'}`, fontSize: 16, outline: 'none' }}
        />
        {error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 700, color: '#ba1a1a' }}>{error}</p>}

        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          <button type="button" onClick={onCancel} style={{ flex: 1, padding: '14px', borderRadius: 99, border: '1px solid #e1e4e1', background: 'white', fontWeight: 700, cursor: 'pointer' }}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={pending}
            style={{ flex: 2, padding: '14px', borderRadius: 99, border: 'none', background: '#0b612e', color: 'white', fontWeight: 800, cursor: pending ? 'default' : 'pointer', opacity: pending ? 0.7 : 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            {pending && <Loader2 size={16} className="animate-spin" />} Salvar e continuar a compra
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
