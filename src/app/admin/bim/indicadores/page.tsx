'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ChevronLeft, TrendingUp, Loader2, ShoppingBag, DollarSign, Repeat, Target,
  Users, MousePointerClick, Percent, Wallet, Save, Plus, Trash2, Star, FileText,
  Lightbulb, TrendingDown, AlertTriangle, Info
} from 'lucide-react';
import { MODAL_LABEL, MODAL_INPUT } from '@/components/admin/Modal';
import {
  fetchMarketingKpisAction, saveManualMetricsAction,
  fetchNorthStarAction, saveNorthStarAction,
  computeHeartScoresAction, saveHeartNotesAction,
  fetchIceIdeasAction, saveIceIdeaAction, deleteIceIdeaAction,
  importWooCommerceOrdersAction, debugSessionAction, fetchInsightsAction
} from '@/actions/bim';
import { withAuthRetry } from '@/lib/clientRetry';
import Modal from '@/components/admin/Modal';

const HEART_LABELS: Record<string, string> = {
  happiness: 'Happiness (Satisfação)',
  engagement: 'Engagement (Engajamento)',
  adoption: 'Adoption (Adoção)',
  retention: 'Retention (Retenção)',
  task_success: 'Task Success (Sucesso na Tarefa)',
};

function iceScore(i: number, c: number, e: number) {
  return (i + c + e) / 3;
}

const INSIGHT_STYLE: Record<string, { icon: any; bg: string; text: string }> = {
  positive: { icon: TrendingUp, bg: 'bg-green-50', text: 'text-green-700' },
  negative: { icon: TrendingDown, bg: 'bg-red-50', text: 'text-red-600' },
  warning: { icon: AlertTriangle, bg: 'bg-amber-50', text: 'text-amber-700' },
  neutral: { icon: Info, bg: 'bg-gray-50', text: 'text-gray-500' },
};

export default function IndicadoresPage() {
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState<any>(null);
  const [kpisError, setKpisError] = useState<string | null>(null);
  const [authDebugInfo, setAuthDebugInfo] = useState<any>(null);
  const [manualForm, setManualForm] = useState({ siteVisits: 0, uniqueVisitors: 0, marketingSpend: 0 });
  const [savingManual, setSavingManual] = useState(false);

  const [northStar, setNorthStar] = useState<any>(null);
  const [nsForm, setNsForm] = useState({ metricName: '', currentValue: 0, targetValue: 0, unit: '' });
  const [savingNs, setSavingNs] = useState(false);

  const [heart, setHeart] = useState<any[]>([]);
  const [savingHeart, setSavingHeart] = useState<string | null>(null);

  const [insights, setInsights] = useState<any[]>([]);

  const [iceIdeas, setIceIdeas] = useState<any[]>([]);
  const [newIdea, setNewIdea] = useState({ title: '', description: '', impact: 5, confidence: 5, ease: 5 });
  const [savingIdea, setSavingIdea] = useState(false);

  // WooCommerce Import State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    const [k, ns, h, ice, ins] = await Promise.all([
      withAuthRetry(fetchMarketingKpisAction),
      withAuthRetry(fetchNorthStarAction),
      withAuthRetry(computeHeartScoresAction),
      withAuthRetry(fetchIceIdeasAction),
      withAuthRetry(fetchInsightsAction),
    ]);
    if (k.success && k.data) {
      setKpis(k.data);
      setKpisError(null);
      setManualForm({
        siteVisits: k.data.manual.siteVisits,
        uniqueVisitors: k.data.manual.uniqueVisitors,
        marketingSpend: k.data.manual.marketingSpend,
      });
    } else {
      setKpisError(k.error || 'Erro desconhecido.');
      const debugRes = await debugSessionAction();
      setAuthDebugInfo(debugRes);
    }
    if (ns.success && ns.data) {
      setNorthStar(ns.data);
      setNsForm({
        metricName: ns.data.metric_name || '',
        currentValue: ns.data.current_value || 0,
        targetValue: ns.data.target_value || 0,
        unit: ns.data.unit || '',
      });
    }
    if (h.success) setHeart(h.data);
    if (ice.success) setIceIdeas(ice.data);
    if (ins.success) setInsights(ins.data);
    setLoading(false);
  };

  useEffect(() => { loadAll(); }, []);

  const handleSaveManual = async () => {
    setSavingManual(true);
    await saveManualMetricsAction(manualForm);
    const k = await fetchMarketingKpisAction();
    if (k.success) setKpis(k.data);
    setSavingManual(false);
  };

  const handleSaveNorthStar = async () => {
    setSavingNs(true);
    await saveNorthStarAction({ id: northStar?.id, ...nsForm });
    setSavingNs(false);
    loadAll();
  };

  const handleSaveHeartNotes = async (dimension: string, notes: string) => {
    setSavingHeart(dimension);
    await saveHeartNotesAction(dimension, notes);
    setHeart(prev => prev.map(h => h.dimension === dimension ? { ...h, notes } : h));
    setSavingHeart(null);
  };

  const handleAddIdea = async () => {
    if (!newIdea.title.trim()) return;
    setSavingIdea(true);
    await saveIceIdeaAction(newIdea);
    setNewIdea({ title: '', description: '', impact: 5, confidence: 5, ease: 5 });
    setSavingIdea(false);
    const ice = await fetchIceIdeasAction();
    if (ice.success) setIceIdeas(ice.data);
  };

  const handleDeleteIdea = async (id: string) => {
    await deleteIceIdeaAction(id);
    setIceIdeas(prev => prev.filter(i => i.id !== id));
  };

  const sortedIdeas = [...iceIdeas].sort((a, b) => iceScore(b.impact, b.confidence, b.ease) - iceScore(a.impact, a.confidence, a.ease));

  const handleImportCsv = async () => {
    if (!csvFile) return;
    setImporting(true);
    setImportStatus(null);
    try {
      const text = await csvFile.text();
      // Basic CSV parser (split by newline, then split by comma, ignoring commas inside quotes)
      const rows = text.split('\n').filter(r => r.trim().length > 0);
      if (rows.length < 2) {
        throw new Error('CSV inválido ou vazio.');
      }
      
      const headers = rows[0].split(',').map(h => h.replace(/^["']|["']$/g, '').trim().toLowerCase());
      
      // Look for essential columns like 'pedido', 'status', 'data', 'total', 'cliente'
      const colStatus = headers.findIndex(h => h.includes('status'));
      const colDate = headers.findIndex(h => h.includes('data') || h.includes('date'));
      const colTotal = headers.findIndex(h => h.includes('total') || h.includes('valor'));
      const colEmail = headers.findIndex(h => h.includes('email') || h.includes('cliente'));
      
      if (colStatus === -1 || colDate === -1 || colTotal === -1) {
        throw new Error('As colunas de Data, Status ou Total não foram encontradas no CSV.');
      }
      
      const parsedOrders = [];
      for (let i = 1; i < rows.length; i++) {
        // Regex to split by comma, ignoring commas inside quotes
        const cols = rows[i].match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || rows[i].split(',');
        if (cols.length < 3) continue;
        
        const cleanCol = (val: string) => val ? val.replace(/^["']|["']$/g, '').trim() : '';
        const status = cleanCol(cols[colStatus] || '');
        const dateRaw = cleanCol(cols[colDate] || '');
        const totalRaw = cleanCol(cols[colTotal] || '0').replace(',', '.');
        const emailRaw = colEmail !== -1 ? cleanCol(cols[colEmail] || '') : 'guest@example.com';
        
        // WooCommerce export might have format "2024-06-01 10:00:00" or similar
        let dateObj = new Date(dateRaw);
        if (isNaN(dateObj.getTime())) {
          dateObj = new Date(); // fallback
        }
        
        parsedOrders.push({
          status: status.toLowerCase() === 'processing' ? 'completed' : status,
          created_at: dateObj.toISOString(),
          total_amount: parseFloat(totalRaw) || 0,
          customer_email: emailRaw,
        });
      }
      
      const res = await importWooCommerceOrdersAction(parsedOrders);
      if (res.success) {
        setImportStatus({ type: 'success', message: `Importação de ${parsedOrders.length} pedidos concluída com sucesso!` });
        setCsvFile(null);
        loadAll(); // Reload KPIs
      } else {
        throw new Error(res.error || 'Erro desconhecido ao importar');
      }
    } catch (e: any) {
      setImportStatus({ type: 'error', message: 'Erro na importação: ' + e.message });
    }
    setImporting(false);
  };

  if (loading) {
    return <div className="flex justify-center py-24"><Loader2 size={32} className="animate-spin text-[#125d30]" /></div>;
  }

  if (kpisError) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center p-6 text-center w-full">
        <h2 className="text-xl font-bold text-gray-900 mb-2">Não foi possível carregar os indicadores.</h2>
        <p className="text-gray-500 mb-4">Tente atualizar a página ou verificar sua conexão.</p>
        <div className="p-4 bg-red-50 text-red-600 rounded-lg text-sm w-full max-w-2xl text-left overflow-auto break-words shadow-sm border border-red-100">
          <p className="font-bold mb-2 text-center text-red-700">Error: {kpisError}</p>
          {authDebugInfo && (
            <pre className="mt-4 text-xs bg-red-100/50 p-4 rounded-xl overflow-x-auto text-red-900 whitespace-pre-wrap">
              DEBUG INFO: {JSON.stringify(authDebugInfo, null, 2)}
            </pre>
          )}
        </div>
      </div>
    );
  }

  const realCards = [
    { label: 'Pedidos (total)', value: kpis.totalPedidos, icon: ShoppingBag, color: '#125d30' },
    { label: 'Ticket Médio', value: `R$ ${kpis.ticketMedio.toFixed(2)}`, icon: DollarSign, color: '#fc6c29' },
    { label: 'Clientes Únicos', value: kpis.clientesUnicos, icon: Users, color: '#2563eb' },
    { label: 'Novos Clientes (mês)', value: kpis.novosClientesMes, icon: Users, color: '#0891b2' },
    { label: 'Taxa de Recompra', value: `${kpis.recompraRate.toFixed(1)}%`, icon: Repeat, color: '#9333ea' },
    { label: 'LTV Médio', value: `R$ ${kpis.ltvMedio.toFixed(2)}`, icon: Target, color: '#dc2626' },
  ];

  const derivedCards = [
    { label: 'Taxa de Conversão', value: `${kpis.taxaConversao.toFixed(2)}%`, icon: Percent, sub: 'pedidos do mês ÷ visitantes únicos' },
    { label: 'CAC', value: kpis.cac > 0 ? `R$ ${kpis.cac.toFixed(2)}` : '—', icon: Wallet, sub: 'verba do mês ÷ novos clientes' },
    { label: 'ROI', value: kpis.roi !== 0 ? `${kpis.roi.toFixed(1)}%` : '—', icon: TrendingUp, sub: '(receita do mês − verba) ÷ verba' },
  ];

  return (
    <div className="space-y-8 pb-16 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
          <Link href="/admin/bim" className="hover:text-[#125d30] transition-colors flex items-center">
            <ChevronLeft className="w-4 h-4 mr-1" /> BIM
          </Link>
          <span>/</span>
          <span className="text-gray-900 font-medium">Indicadores</span>
        </div>
        <div className="flex justify-between items-start">
          <h1 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight flex items-center gap-2">
            <TrendingUp size={30} className="text-[#125d30]" />
            Indicadores
          </h1>
          <button 
            onClick={() => setImportModalOpen(true)}
            className="px-4 py-2 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-xl font-bold text-sm transition-colors flex items-center gap-2"
          >
            <Save size={16} /> Importar WooCommerce
          </button>
        </div>
        <p className="text-gray-500 font-medium mt-1">KPIs reais de pedidos e retenção, métricas manuais mensais, HEART, ICE Score e North Star Metric.</p>
      </div>

      {/* KPIs reais */}
      <section>
        <h2 className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-3">Dados reais (pedidos)</h2>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {realCards.map(c => (
            <div key={c.label} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{c.label}</span>
                <div className="w-9 h-9 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${c.color}15` }}>
                  <c.icon size={18} style={{ color: c.color }} />
                </div>
              </div>
              <p className="text-2xl font-black text-gray-900">{c.value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Métricas manuais + derivadas */}
      <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7">
        <div className="flex items-center gap-2 mb-1">
          <MousePointerClick size={20} className="text-[#125d30]" />
          <h2 className="text-lg font-black text-gray-900">Acessos, Visitantes e Verba do Mês</h2>
        </div>
        <p className="text-xs text-gray-400 font-medium mb-5">
          Sem integração de analytics ainda — preencha manualmente todo mês para calcular conversão, CAC e ROI.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
          <div>
            <label className={MODAL_LABEL}>Número de Acessos ao Site</label>
            <input type="number" min={0} value={manualForm.siteVisits}
              onChange={e => setManualForm(f => ({ ...f, siteVisits: Number(e.target.value) }))}
              className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Visitantes Únicos do Mês</label>
            <input type="number" min={0} value={manualForm.uniqueVisitors}
              onChange={e => setManualForm(f => ({ ...f, uniqueVisitors: Number(e.target.value) }))}
              className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Verba de Marketing Investida (R$)</label>
            <input type="number" min={0} step="0.01" value={manualForm.marketingSpend}
              onChange={e => setManualForm(f => ({ ...f, marketingSpend: Number(e.target.value) }))}
              className={MODAL_INPUT} />
          </div>
        </div>
        <button onClick={handleSaveManual} disabled={savingManual}
          className="px-6 py-3 bg-[#125d30] text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-[#0e4d27] transition-all disabled:opacity-50">
          {savingManual ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Salvar e Recalcular
        </button>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 pt-6 border-t border-gray-50">
          {derivedCards.map(c => (
            <div key={c.label} className="bg-gray-50 rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-1">
                <c.icon size={15} className="text-[#125d30]" />
                <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{c.label}</span>
              </div>
              <p className="text-xl font-black text-gray-900">{c.value}</p>
              <p className="text-[10px] text-gray-400 font-medium mt-0.5">{c.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* North Star Metric */}
      <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7">
        <div className="flex items-center gap-2 mb-5">
          <Target size={20} className="text-[#125d30]" />
          <h2 className="text-lg font-black text-gray-900">North Star Metric</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-5">
          <div className="md:col-span-2">
            <label className={MODAL_LABEL}>Nome da Métrica</label>
            <input value={nsForm.metricName} onChange={e => setNsForm(f => ({ ...f, metricName: e.target.value }))}
              placeholder="Ex: Pedidos entregues por semana" className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Valor Atual</label>
            <input type="number" value={nsForm.currentValue} onChange={e => setNsForm(f => ({ ...f, currentValue: Number(e.target.value) }))} className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Meta</label>
            <input type="number" value={nsForm.targetValue} onChange={e => setNsForm(f => ({ ...f, targetValue: Number(e.target.value) }))} className={MODAL_INPUT} />
          </div>
        </div>
        <div className="flex items-end gap-4">
          <div className="flex-1 max-w-[200px]">
            <label className={MODAL_LABEL}>Unidade</label>
            <input value={nsForm.unit} onChange={e => setNsForm(f => ({ ...f, unit: e.target.value }))} placeholder="Ex: pedidos, R$, %" className={MODAL_INPUT} />
          </div>
          <button onClick={handleSaveNorthStar} disabled={savingNs || !nsForm.metricName.trim()}
            className="px-6 py-3.5 bg-[#125d30] text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-[#0e4d27] transition-all disabled:opacity-50">
            {savingNs ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Salvar
          </button>
        </div>
      </section>

      {/* HEART */}
      <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7">
        <div className="flex items-center gap-2 mb-1">
          <Star size={20} className="text-[#125d30]" />
          <h2 className="text-lg font-black text-gray-900">HEART Framework</h2>
        </div>
        <p className="text-xs text-gray-400 font-medium mb-5">
          Calculado automaticamente a partir de pedidos, devoluções e favoritos reais — sem GA4/Pixel ainda
          (nenhuma credencial configurada). Cada score mostra a conta usada, para auditoria.
        </p>
        <div className="space-y-5">
          {heart.map(h => (
            <HeartRow key={h.dimension} row={h} saving={savingHeart === h.dimension} onSave={handleSaveHeartNotes} />
          ))}
        </div>
      </section>

      {/* ICE Score */}
      <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7">
        <div className="flex items-center gap-2 mb-5">
          <TrendingUp size={20} className="text-[#125d30]" />
          <h2 className="text-lg font-black text-gray-900">ICE Score — Backlog de Ideias de Growth</h2>
        </div>

        <div className="bg-gray-50 rounded-2xl p-5 mb-6 space-y-3">
          <input value={newIdea.title} onChange={e => setNewIdea(f => ({ ...f, title: e.target.value }))}
            placeholder="Título da ideia..." className={MODAL_INPUT} />
          <input value={newIdea.description} onChange={e => setNewIdea(f => ({ ...f, description: e.target.value }))}
            placeholder="Descrição breve..." className={MODAL_INPUT} />
          <div className="grid grid-cols-3 gap-3">
            {(['impact', 'confidence', 'ease'] as const).map(k => (
              <div key={k}>
                <label className={MODAL_LABEL}>{k === 'impact' ? 'Impact' : k === 'confidence' ? 'Confidence' : 'Ease'} (1-10)</label>
                <input type="number" min={1} max={10} value={(newIdea as any)[k]}
                  onChange={e => setNewIdea(f => ({ ...f, [k]: Math.min(10, Math.max(1, Number(e.target.value))) }))}
                  className={MODAL_INPUT} />
              </div>
            ))}
          </div>
          <button onClick={handleAddIdea} disabled={savingIdea || !newIdea.title.trim()}
            className="px-5 py-2.5 bg-[#125d30] text-white rounded-2xl font-bold text-sm flex items-center gap-2 hover:bg-[#0e4d27] transition-all disabled:opacity-50">
            {savingIdea ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            Adicionar Ideia
          </button>
        </div>

        <div className="space-y-2">
          {sortedIdeas.length === 0 && <p className="text-sm text-gray-400 text-center py-6">Nenhuma ideia cadastrada ainda.</p>}
          {sortedIdeas.map(idea => (
            <div key={idea.id} className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl">
              <div className="w-12 h-12 rounded-xl bg-[#125d30] text-white flex items-center justify-center font-black text-sm shrink-0">
                {iceScore(idea.impact, idea.confidence, idea.ease).toFixed(1)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-900 text-sm truncate">{idea.title}</p>
                {idea.description && <p className="text-xs text-gray-500 truncate">{idea.description}</p>}
                <p className="text-[10px] text-gray-400 font-bold mt-0.5">I:{idea.impact} · C:{idea.confidence} · E:{idea.ease}</p>
              </div>
              <button onClick={() => handleDeleteIdea(idea.id)} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors shrink-0">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Insights automáticos */}
      <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7">
        <div className="flex items-center gap-2 mb-1">
          <Lightbulb size={20} className="text-[#125d30]" />
          <h2 className="text-lg font-black text-gray-900">Insights Automáticos</h2>
        </div>
        <p className="text-xs text-gray-400 font-medium mb-5">
          Gerados a partir de comparações mês a mês e limiares sobre pedidos, devoluções e os scores HEART acima —
          sem entrada manual.
        </p>
        <div className="space-y-3">
          {insights.map((insight, i) => {
            const style = INSIGHT_STYLE[insight.type] || INSIGHT_STYLE.neutral;
            return (
              <div key={i} className={`flex items-start gap-3 p-4 rounded-2xl ${style.bg}`}>
                <style.icon size={18} className={`shrink-0 mt-0.5 ${style.text}`} />
                <div>
                  <p className={`font-black text-sm ${style.text}`}>{insight.title}</p>
                  <p className="text-xs text-gray-500 font-medium mt-0.5">{insight.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* WooCommerce Import Modal */}
      <Modal isOpen={importModalOpen} onClose={() => setImportModalOpen(false)} title="Importar Histórico do WooCommerce">
        <div className="p-6">
          <p className="text-sm text-gray-500 font-medium mb-4 leading-relaxed">
            Faça upload do arquivo <strong className="text-gray-800">CSV</strong> exportado do seu WooCommerce antigo (em <em>Análises &gt; Pedidos &gt; Download</em>). O sistema irá importar as métricas para compor seus KPIs, tratando pedidos "em processamento" como concluídos.
          </p>
          
          <div className="border-2 border-dashed border-gray-200 rounded-2xl p-8 text-center mb-6">
            <input 
              type="file" 
              accept=".csv" 
              onChange={e => setCsvFile(e.target.files?.[0] || null)}
              className="hidden" 
              id="csv-upload"
            />
            <label htmlFor="csv-upload" className="cursor-pointer flex flex-col items-center">
              <div className="w-12 h-12 bg-green-50 rounded-full flex items-center justify-center text-green-700 mb-3">
                <FileText size={24} />
              </div>
              <span className="text-sm font-bold text-gray-700">
                {csvFile ? csvFile.name : 'Clique para selecionar o CSV'}
              </span>
              {!csvFile && <span className="text-xs text-gray-400 mt-1">Apenas formato .csv</span>}
            </label>
          </div>

          {importStatus && (
            <div className={`p-4 rounded-xl mb-6 text-sm font-medium ${importStatus.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
              {importStatus.message}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button 
              onClick={() => setImportModalOpen(false)}
              className="px-5 py-2.5 text-gray-500 font-bold hover:bg-gray-100 rounded-xl transition-colors"
            >
              Fechar
            </button>
            <button 
              onClick={handleImportCsv}
              disabled={!csvFile || importing}
              className="px-6 py-2.5 bg-[#125d30] text-white rounded-xl font-bold flex items-center gap-2 hover:bg-[#0e4d27] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {importing ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              Importar Dados
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function HeartRow({ row, saving, onSave }: { row: any; saving: boolean; onSave: (dimension: string, notes: string) => void }) {
  const [notes, setNotes] = useState(row.notes || '');
  const dirty = notes !== (row.notes || '');

  return (
    <div className="flex flex-col md:flex-row md:items-center gap-3 p-4 bg-gray-50 rounded-2xl">
      <div className="md:w-64 shrink-0">
        <p className="font-black text-gray-900 text-sm">{HEART_LABELS[row.dimension] || row.dimension}</p>
        {row.formula_label && <p className="text-[10px] text-gray-400 font-medium mt-0.5">{row.formula_label}</p>}
      </div>
      <input type="range" min={0} max={100} value={row.score} disabled className="flex-1 accent-[#125d30] opacity-70 cursor-not-allowed" />
      <span className="w-10 text-center font-black text-[#125d30] text-sm">{row.score}</span>
      <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Notas do admin..." className="flex-1 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:border-[#125d30]/30" />
      <button onClick={() => onSave(row.dimension, notes)} disabled={!dirty || saving}
        className="px-4 py-2 bg-[#125d30] text-white rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-[#0e4d27] transition-all disabled:opacity-40 shrink-0">
        {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
        Salvar
      </button>
    </div>
  );
}
