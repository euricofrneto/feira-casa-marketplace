'use client';

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, CheckCircle2, Loader2, Package, AlertTriangle,
  Leaf, Archive, Factory, HelpCircle, ChevronDown, ChevronUp, RotateCcw,
} from 'lucide-react';
import { useRouter, useParams } from 'next/navigation';
import {
  fetchPosProductsForCloseAction,
  createPosStockClosureAction,
} from '@/actions/estoque';

const FRESHNESS_ICONS: Record<string, React.ReactNode> = {
  fresco:          <Leaf size={14} className="text-green-500" />,
  conserva:        <Archive size={14} className="text-amber-500" />,
  industrializado: <Factory size={14} className="text-gray-400" />,
  outro:           <HelpCircle size={14} className="text-gray-400" />,
};

const FRESHNESS_LABELS: Record<string, string> = {
  fresco: 'Fresco',
  conserva: 'Conserva',
  industrializado: 'Industrial',
  outro: 'Outro',
};

type Entrada = {
  productId: string;
  title: string;
  unit: string;
  stock: number;
  freshness: string;
  shelfDays: number | null;
  sobra: string;
  skip: boolean;
};

export default function FecharFeiraPage() {
  const router = useRouter();
  const { posId } = useParams<{ posId: string }>();

  const [posName, setPosName] = useState('');
  const [entradas, setEntradas] = useState<Entrada[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    fetchPosProductsForCloseAction(posId).then(res => {
      if (res.success) {
        setPosName(res.posName);
        setEntradas(
          (res.data ?? []).map(p => ({
            productId: p.id,
            title: p.title,
            unit: p.unit,
            stock: p.stock,
            freshness: p.freshness_category ?? 'outro',
            shelfDays: p.shelf_life_days ?? null,
            sobra: '',
            skip: false,
          }))
        );
      }
      setLoading(false);
    });
  }, [posId]);

  function update(id: string, field: keyof Entrada, value: any) {
    setEntradas(prev =>
      prev.map(e => e.productId === id ? { ...e, [field]: value } : e)
    );
  }

  async function handleSave() {
    const incomplete = entradas.some(e => !e.skip && e.sobra.trim() === '');
    if (incomplete) {
      setError('Informe uma quantidade inteira para cada produto ou marque “sem sobra”.');
      return;
    }

    const items = entradas.map(e => ({
      productId: e.productId,
      quantity: e.skip ? 0 : Number(e.sobra.replace(',', '.')),
    }));
    if (items.some(item => !Number.isInteger(item.quantity) || item.quantity < 0)) {
      setError('Confira as quantidades informadas.');
      return;
    }

    setSaving(true);
    setError('');
    const result = await createPosStockClosureAction(posId, items);
    setSaving(false);
    if (!result.success) {
      setError(result.error || 'Não foi possível registrar o fechamento.');
    } else {
      setDone(true);
    }
  }

  /* ── DONE STATE ─────────────────────────────────────────────────── */
  if (done) {
    const recorded = entradas.filter(e => !e.skip && Number(e.sobra.replace(',', '.')) > 0);

    return (
      <div className="flex flex-col h-screen bg-[#f8f9f8] font-['Be_Vietnam_Pro']">
        <div className="flex-none bg-white border-b border-[#efeee9] px-4 pt-4 pb-3 flex items-center gap-3">
          <div className="flex-1">
            <p className="text-xs text-[#707a6f] font-semibold uppercase tracking-wider">Feira Encerrada</p>
            <h1 className="font-black text-[#1b1c19] text-lg">{posName}</h1>
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-4">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
            <CheckCircle2 size={36} className="text-[#059669]" />
          </div>
          <div>
            <p className="font-black text-xl text-[#1b1c19]">Fechamento registrado!</p>
            <p className="text-sm text-[#707a6f] mt-1">
              <strong>{recorded.length} {recorded.length === 1 ? 'produto' : 'produtos'}</strong> com sobra registrada.
            </p>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 max-w-xs">
            <p className="text-sm text-amber-800 font-semibold">
              As sobras foram salvas no relatório e o estoque foi atualizado com as quantidades informadas.
            </p>
          </div>
        </div>

        <div className="flex-none bg-white border-t border-[#efeee9] px-4 py-4 flex flex-col gap-2">
          <button
            onClick={() => router.push(`/portal/feirante/pos/${posId}/vender`)}
            className="w-full flex items-center justify-center gap-2 bg-[#1b1c19] text-white font-bold py-3 rounded-xl hover:bg-black transition-colors"
          >
            Nova venda
          </button>
          <button
            onClick={() => router.push('/portal/feirante')}
            className="w-full flex items-center justify-center gap-2 text-[#707a6f] font-semibold py-2 text-sm hover:text-[#1b1c19] transition-colors"
          >
            Ver painel de desperdício →
          </button>
        </div>
      </div>
    );
  }

  /* ── LOADING ─────────────────────────────────────────────────────── */
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#f8f9f8]">
        <Loader2 size={32} className="animate-spin text-[#fc6c29]" />
      </div>
    );
  }

  /* ── EMPTY STATE ─────────────────────────────────────────────────── */
  if (entradas.length === 0) {
    return (
      <div className="flex flex-col h-screen bg-[#f8f9f8] font-['Be_Vietnam_Pro']">
        <div className="flex-none bg-white border-b border-[#efeee9] px-4 pt-4 pb-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-gray-100 text-gray-600">
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-black text-[#1b1c19] text-lg">Fechar Feira — {posName}</h1>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
          <Package size={40} className="text-gray-300" />
          <p className="font-bold text-gray-500">Nenhum produto ativo vinculado a este ponto de venda.</p>
          <button onClick={() => router.back()} className="text-[#fc6c29] font-bold text-sm">
            Voltar
          </button>
        </div>
      </div>
    );
  }

  /* ── MAIN FORM ───────────────────────────────────────────────────── */
  const fresca = entradas.filter(e => e.freshness === 'fresco');
  const outras = entradas.filter(e => e.freshness !== 'fresco');

  const renderProduct = (e: Entrada) => {
    const isOpen = expandedId === e.productId;
    const hasSobra = e.sobra !== '' && parseFloat(e.sobra) > 0;

    return (
      <div
        key={e.productId}
        className={`bg-white rounded-2xl border transition-all ${
          e.skip ? 'border-gray-200 opacity-50' :
          hasSobra ? 'border-amber-300' : 'border-[#efeee9]'
        }`}
      >
        {/* Header row */}
        <button
          className="w-full flex items-center gap-3 p-4 text-left"
          onClick={() => setExpandedId(isOpen ? null : e.productId)}
        >
          <div className="flex flex-col items-center gap-0.5 shrink-0">
            {FRESHNESS_ICONS[e.freshness]}
            {e.shelfDays && (
              <span className={`text-[9px] font-black ${
                e.freshness === 'fresco' ? 'text-orange-500' : 'text-gray-400'
              }`}>{e.shelfDays}d</span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm text-[#1b1c19] truncate">{e.title}</p>
            <p className="text-xs text-[#707a6f]">
              Estoque atual: {e.stock} {e.unit}
              {hasSobra && ` · Sobra: ${e.sobra} ${e.unit}`}
              {e.skip && ' · Pulando'}
            </p>
          </div>
          {e.freshness === 'fresco' && !e.skip && !hasSobra && (
            <AlertTriangle size={16} className="text-amber-500 shrink-0" />
          )}
          {isOpen ? <ChevronUp size={16} className="text-gray-400 shrink-0" /> : <ChevronDown size={16} className="text-gray-400 shrink-0" />}
        </button>

        {/* Expanded form */}
        {isOpen && (
          <div className="px-4 pb-4 space-y-3 border-t border-[#efeee9] pt-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={e.skip}
                onChange={ev => update(e.productId, 'skip', ev.target.checked)}
                className="w-4 h-4 rounded text-[#fc6c29]"
              />
              <span className="text-sm text-[#707a6f] font-medium">Sem sobra (tudo vendido / não trouxe)</span>
            </label>

            {!e.skip && (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-black uppercase tracking-widest text-[#707a6f]">
                    Quanto sobrou? ({e.unit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={e.sobra}
                    onChange={ev => update(e.productId, 'sobra', ev.target.value)}
                    placeholder={`Ex: 1.5`}
                    className="w-full bg-[#f8f9f8] rounded-xl px-4 py-2.5 border border-[#efeee9] text-sm font-bold outline-none focus:border-[#fc6c29]/50"
                  />
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-screen bg-[#f8f9f8] font-['Be_Vietnam_Pro']">
      {/* Top bar */}
      <div className="flex-none bg-white border-b border-[#efeee9] px-4 pt-4 pb-3 flex items-center gap-3">
        <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-gray-100 text-gray-600">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <p className="text-xs text-[#707a6f] font-semibold uppercase tracking-wider">Fechar a Feira</p>
          <h1 className="font-black text-[#1b1c19] text-lg leading-tight">{posName}</h1>
        </div>
      </div>

      {/* Instructions */}
      <div className="flex-none px-4 py-3 bg-amber-50 border-b border-amber-200">
        <p className="text-xs text-amber-800 font-semibold leading-relaxed">
          Informe a quantidade que restou de cada produto. O fechamento será salvo no histórico e atualizará o estoque para a próxima feira.
        </p>
      </div>

      {/* Product list */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {fresca.length > 0 && (
          <>
            <div className="flex items-center gap-2 mt-1 mb-1">
              <Leaf size={13} className="text-green-500" />
              <p className="text-xs font-black uppercase tracking-widest text-green-600">Frescos — Registrar com prioridade</p>
            </div>
            {fresca.map(renderProduct)}
          </>
        )}

        {outras.length > 0 && (
          <>
            {fresca.length > 0 && (
              <div className="flex items-center gap-2 mt-3 mb-1">
                <Archive size={13} className="text-amber-500" />
                <p className="text-xs font-black uppercase tracking-widest text-amber-600">Outros produtos</p>
              </div>
            )}
            {outras.map(renderProduct)}
          </>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="flex-none px-4 pb-2">
          <div className="flex items-start gap-2 bg-red-50 text-red-700 px-4 py-3 rounded-xl text-sm font-semibold">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" /> {error}
          </div>
        </div>
      )}

      {/* Bottom action */}
      <div className="flex-none bg-white border-t border-[#efeee9] px-4 py-4">
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 bg-[#1b1c19] text-white font-bold py-3.5 rounded-xl hover:bg-black transition-colors disabled:opacity-60"
        >
          {saving ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
          Salvar fechamento da feira
        </button>
      </div>
    </div>
  );
}
