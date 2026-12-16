'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ChevronLeft, FileText, ChevronRight, Loader2, Download, BarChart3, Receipt } from 'lucide-react';
import { fetchMarketingKpisAction } from '@/actions/bim';
import { withAuthRetry } from '@/lib/clientRetry';

const EXISTING_REPORTS = [
  { title: 'DRE — Demonstrativo de Resultado', href: '/admin/financeiro/dre', icon: BarChart3, desc: 'Receita, custos e margem consolidados da plataforma.' },
  { title: 'Relatório do Contador', href: '/admin/relatorios/contador', icon: Receipt, desc: 'Exportação contábil de vendas e repasses.' },
];

export default function RelatoriosPage() {
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState<any>(null);

  useEffect(() => {
    withAuthRetry(fetchMarketingKpisAction).then(res => {
      if (res.success) setKpis(res.data);
      setLoading(false);
    });
  }, []);

  const rows = kpis ? [
    ['Pedidos (total)', kpis.totalPedidos],
    ['Pedidos (mês)', kpis.pedidosMes],
    ['Receita Total', `R$ ${kpis.receitaTotal.toFixed(2)}`],
    ['Receita do Mês', `R$ ${kpis.receitaMes.toFixed(2)}`],
    ['Ticket Médio', `R$ ${kpis.ticketMedio.toFixed(2)}`],
    ['Clientes Únicos', kpis.clientesUnicos],
    ['Novos Clientes (mês)', kpis.novosClientesMes],
    ['Taxa de Recompra', `${kpis.recompraRate.toFixed(1)}%`],
    ['LTV Médio', `R$ ${kpis.ltvMedio.toFixed(2)}`],
    ['Acessos ao Site (mês)', kpis.manual.siteVisits],
    ['Visitantes Únicos (mês)', kpis.manual.uniqueVisitors],
    ['Verba de Marketing (mês)', `R$ ${kpis.manual.marketingSpend.toFixed(2)}`],
    ['Taxa de Conversão', `${kpis.taxaConversao.toFixed(2)}%`],
    ['CAC', kpis.cac > 0 ? `R$ ${kpis.cac.toFixed(2)}` : '—'],
    ['ROI', kpis.roi !== 0 ? `${kpis.roi.toFixed(1)}%` : '—'],
  ] : [];

  const handleExportCsv = () => {
    if (!kpis) return;
    const csv = ['Indicador,Valor', ...rows.map(([label, value]) => `"${label}","${value}"`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-marketing-${kpis.manual.refMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
          <Link href="/admin/bim" className="hover:text-[#125d30] transition-colors flex items-center">
            <ChevronLeft className="w-4 h-4 mr-1" /> BIM
          </Link>
          <span>/</span>
          <span className="text-gray-900 font-medium">Relatórios</span>
        </div>
        <h1 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight flex items-center gap-2">
          <FileText size={30} className="text-[#125d30]" />
          Relatórios
        </h1>
        <p className="text-gray-500 font-medium mt-1">Relatórios financeiros e de marketing da plataforma.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {EXISTING_REPORTS.map(r => (
          <Link key={r.href} href={r.href} className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6 flex items-center gap-5 hover:border-[#125d30]/30 hover:shadow-md transition-all">
            <div className="w-14 h-14 rounded-2xl bg-[#125d30]/10 flex items-center justify-center shrink-0">
              <r.icon size={26} className="text-[#125d30]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-black text-gray-900">{r.title}</p>
              <p className="text-sm text-gray-500 font-medium mt-0.5">{r.desc}</p>
            </div>
            <ChevronRight size={20} className="text-gray-300 shrink-0" />
          </Link>
        ))}
      </div>

      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <h2 className="text-lg font-black text-gray-900">Relatório de Marketing Consolidado (Mês Atual)</h2>
          <button onClick={handleExportCsv} disabled={loading}
            className="px-5 py-2.5 bg-[#125d30] text-white rounded-2xl font-bold text-sm flex items-center gap-2 hover:bg-[#0e4d27] transition-all disabled:opacity-50 whitespace-nowrap">
            <Download size={16} /> Exportar CSV
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Loader2 size={28} className="animate-spin text-[#125d30]" /></div>
        ) : (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {rows.map(([label, value]) => (
              <div key={label as string} className="py-3 px-2 flex items-center justify-between gap-4">
                <span className="text-sm font-bold text-gray-600">{label}</span>
                <span className="text-sm font-black text-gray-900 text-right">{value}</span>
              </div>
            ))}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <tbody className="divide-y divide-gray-50">
                {rows.map(([label, value]) => (
                  <tr key={label as string}>
                    <td className="py-3 px-2 text-sm font-bold text-gray-600">{label}</td>
                    <td className="py-3 px-2 text-sm font-black text-gray-900 text-right">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
