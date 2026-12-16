'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  ChevronRight, Stethoscope, CheckCircle2, XCircle, AlertTriangle,
  Copy, Check, ChevronDown, Loader2, RotateCcw, FileCode,
} from 'lucide-react';
import Link from 'next/link';
import {
  fetchAuditItemsAction,
  markAuditItemResolvedAction,
  reopenAuditItemAction,
  type AuditItem,
} from '@/actions/system_audit';

const STATUS_META: Record<string, { label: string; badge: string; icon: React.ElementType }> = {
  ok:      { label: 'Funcionando', badge: 'bg-green-50 text-green-700 border-green-100',  icon: CheckCircle2 },
  broken:  { label: 'Quebrado',    badge: 'bg-red-50 text-red-600 border-red-100',        icon: XCircle },
  missing: { label: 'Faltando',    badge: 'bg-orange-50 text-orange-600 border-orange-100', icon: AlertTriangle },
};

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {}
      }}
      className="px-3 py-1.5 bg-gray-900 hover:bg-black text-white rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all shrink-0"
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
      {copied ? 'Copiado!' : label}
    </button>
  );
}

function AuditRow({ item, onChanged }: { item: AuditItem & { id: string }; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const meta = STATUS_META[item.status] || STATUS_META.broken;
  const Icon = meta.icon;
  const hasDetails = !!(item.fix_prompt || item.fix_sql);

  const toggleResolved = async () => {
    setBusy(true);
    const res = item.status === 'ok'
      ? await reopenAuditItemAction(item.id, 'broken')
      : await markAuditItemResolvedAction(item.id);
    setBusy(false);
    if (!res.success) {
      alert('Erro: ' + res.error);
      return;
    }
    onChanged();
  };

  return (
    <div className="bg-white border border-gray-100 rounded-[24px] overflow-hidden">
      <div className="p-5 flex items-start gap-4">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${meta.badge}`}>
          <Icon size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-black text-gray-900 text-sm">{item.item}</p>
            <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-widest border ${meta.badge}`}>
              {meta.label}
            </span>
          </div>
          {item.file_path && (
            <p className="text-[11px] text-gray-400 font-mono mt-1 flex items-center gap-1">
              <FileCode size={11} /> {item.file_path}
            </p>
          )}
          <p className="text-xs text-gray-600 font-medium mt-2 leading-relaxed">{item.summary}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hasDetails && (
            <button
              onClick={() => setOpen(v => !v)}
              className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-all"
            >
              <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          )}
          <button
            onClick={toggleResolved}
            disabled={busy}
            className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 disabled:opacity-50 ${
              item.status === 'ok'
                ? 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                : 'bg-green-700 text-white hover:bg-green-800'
            }`}
          >
            {busy ? <Loader2 size={12} className="animate-spin" /> : item.status === 'ok' ? <RotateCcw size={12} /> : <Check size={12} />}
            {item.status === 'ok' ? 'Reabrir' : 'Marcar resolvido'}
          </button>
        </div>
      </div>

      {open && hasDetails && (
        <div className="border-t border-gray-100 bg-gray-50/50 p-5 space-y-4">
          {item.fix_prompt && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Prompt para a IA resolver</p>
                <CopyButton text={item.fix_prompt} label="Copiar Prompt" />
              </div>
              <p className="text-xs text-gray-700 bg-white border border-gray-100 rounded-2xl p-4 leading-relaxed whitespace-pre-wrap">
                {item.fix_prompt}
              </p>
            </div>
          )}
          {item.fix_sql && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">SQL necessário</p>
                <CopyButton text={item.fix_sql} label="Copiar SQL" />
              </div>
              <pre className="text-[11px] text-green-300 bg-gray-900 border border-gray-800 rounded-2xl p-4 leading-relaxed whitespace-pre-wrap overflow-x-auto font-mono">
                {item.fix_sql}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SystemAuditPage() {
  const [items, setItems] = useState<(AuditItem & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ok' | 'broken' | 'missing'>('todos');
  const [areaFilter, setAreaFilter] = useState<string>('todas');
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchAuditItemsAction();
    if (res.success) {
      setItems(res.data as any);
      setLoadError(null);
    } else {
      setLoadError(res.error || 'Erro ao carregar auditoria.');
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const areas = ['todas', ...Array.from(new Set(items.map(i => i.area)))];
  const filtered = items.filter(i =>
    (statusFilter === 'todos' || i.status === statusFilter) &&
    (areaFilter === 'todas' || i.area === areaFilter)
  );

  const counts = {
    total: items.length,
    ok: items.filter(i => i.status === 'ok').length,
    broken: items.filter(i => i.status === 'broken').length,
    missing: items.filter(i => i.status === 'missing').length,
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/configuracoes" className="hover:text-green-700 transition-colors">Configurações</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Auditoria do Sistema</span>
      </div>

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">Auditoria do Sistema</h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            O que já bate no banco de dados de verdade, o que estava quebrado (e foi corrigido), e o que ainda falta ligar — com o prompt pronto e o SQL necessário pra cada item pendente.
          </p>
        </div>
      </div>

      {/* Stats Bento */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        {[
          { label: 'Itens Auditados', value: counts.total, icon: Stethoscope, color: 'text-gray-700 bg-gray-100' },
          { label: 'Funcionando', value: counts.ok, icon: CheckCircle2, color: 'text-green-700 bg-green-50' },
          { label: 'Quebrado', value: counts.broken, icon: XCircle, color: 'text-red-600 bg-red-50' },
          { label: 'Faltando', value: counts.missing, icon: AlertTriangle, color: 'text-orange-600 bg-orange-50' },
        ].map((s) => (
          <div key={s.label} className="bg-white p-6 rounded-[32px] border border-gray-100 shadow-sm flex items-center gap-4">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${s.color}`}>
              <s.icon size={22} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{s.label}</p>
              <p className="text-2xl font-black text-gray-900">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="flex gap-2 bg-white p-1.5 rounded-2xl border border-gray-100">
          {(['todos', 'ok', 'broken', 'missing'] as const).map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all ${
                statusFilter === s ? 'bg-gray-900 text-white' : 'text-gray-400 hover:bg-gray-50'
              }`}
            >
              {s === 'todos' ? 'Todos' : STATUS_META[s].label}
            </button>
          ))}
        </div>
        <select
          value={areaFilter}
          onChange={e => setAreaFilter(e.target.value)}
          className="px-4 py-2.5 bg-white border border-gray-100 rounded-2xl text-xs font-bold text-gray-700 outline-none"
        >
          {areas.map(a => <option key={a} value={a}>{a === 'todas' ? 'Todas as áreas' : a}</option>)}
        </select>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 size={32} className="animate-spin text-green-700" />
          <p className="text-xs font-bold uppercase tracking-widest text-gray-400">Carregando auditoria...</p>
        </div>
      ) : loadError ? (
        <div className="bg-red-50 border border-red-100 rounded-[32px] p-8 text-center space-y-3">
          <p className="text-sm font-bold text-red-700">{loadError}</p>
          <p className="text-xs text-red-500">
            Não foi possível consultar os registros de auditoria no momento. Tente atualizar a página.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-gray-50/50 border border-gray-100 border-dashed rounded-[32px] p-16 text-center">
          <p className="text-sm font-bold text-gray-400">Nenhum item encontrado com esse filtro.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(item => (
            <AuditRow key={item.id} item={item} onChanged={load} />
          ))}
        </div>
      )}
    </div>
  );
}
