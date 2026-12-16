'use client';

import React, { useState, useEffect } from 'react';
import { 
  History,
  Search,
  Filter,
  Download,
  ChevronRight,
  ShieldCheck,
  Activity,
  Clock,
  Lock,
} from 'lucide-react';
import Link from 'next/link';
import { fetchAuditLogsAction } from '@/actions/admin_misc';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [moduleFilter, setModuleFilter] = useState<string | null>(null);
  const [isModuleMenuOpen, setIsModuleMenuOpen] = useState(false);

  useEffect(() => {
    loadLogs();
  }, []);

  async function loadLogs() {
    setLoading(true);
    const data = await fetchAuditLogsAction();
    setLogs(data);
    setLoading(false);
  }

  const today = new Date().toDateString();
  const acoesHoje = logs.filter(log => new Date(log.created_at).toDateString() === today).length;
  const ultimaAcao = logs[0]?.created_at ? new Date(logs[0].created_at).toLocaleString('pt-BR') : '—';

  const modules = [...new Set(logs.map(log => log.module).filter(Boolean))].sort();

  const filteredLogs = logs.filter(log => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = !term ||
      (log.action || '').toLowerCase().includes(term) ||
      (log.module || '').toLowerCase().includes(term) ||
      (log.profiles?.full_name || '').toLowerCase().includes(term);
    const matchesModule = !moduleFilter || log.module === moduleFilter;
    return matchesSearch && matchesModule;
  });

  function exportCsv() {
    const header = ['Data/Hora', 'Usuário', 'Email', 'Ação', 'Módulo', 'IP'];
    const rows = filteredLogs.map(log => [
      new Date(log.created_at).toLocaleString('pt-BR'),
      log.profiles?.full_name || 'Desconhecido',
      log.profiles?.email || '',
      log.action || '',
      log.module || '',
      log.ip_address || '',
    ]);
    const csv = [header, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `logs-auditoria-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/usuarios" className="hover:text-green-700 transition-colors">Usuários</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Logs de Auditoria</span>
      </div>

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">Logs de Auditoria</h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Rastreie cada ação realizada por administradores e parceiros. Garanta a transparência e segurança operacional do ecossistema.
          </p>
        </div>
        <div className="flex gap-4">
          <button
            onClick={exportCsv}
            disabled={filteredLogs.length === 0}
            className="px-8 py-4 bg-white border border-gray-200 rounded-[24px] font-bold text-gray-900 shadow-sm hover:bg-gray-50 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download size={20} />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Stats Bento */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm flex items-center gap-6">
          <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center shadow-sm">
            <Activity size={32} />
          </div>
          <div>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Ações Hoje</p>
            <p className="text-3xl font-black text-gray-900">{acoesHoje}</p>
          </div>
        </div>
        <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm flex items-center gap-6">
          <div className="w-16 h-16 bg-green-50 text-green-600 rounded-2xl flex items-center justify-center shadow-sm">
            <ShieldCheck size={32} />
          </div>
          <div>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Total de Registros</p>
            <p className="text-3xl font-black text-gray-900">{logs.length}</p>
          </div>
        </div>
        <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm flex items-center gap-6">
          <div className="w-16 h-16 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center shadow-sm">
            <Lock size={32} />
          </div>
          <div>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Última Ação</p>
            <p className="text-xl font-black text-gray-900">{ultimaAcao}</p>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex gap-4">
        <div className="flex-1 relative group">
          <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-green-700 transition-colors" />
          <input 
            type="text" 
            placeholder="Filtrar por ação, módulo ou usuário..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-4 bg-white border border-gray-100 rounded-2xl outline-none text-sm font-medium transition-all shadow-sm focus:ring-2 focus:ring-green-500/10"
          />
        </div>
        <div className="relative">
          <button
            onClick={() => setIsModuleMenuOpen(v => !v)}
            className={`px-6 py-4 bg-white border rounded-2xl font-bold flex items-center gap-2 hover:bg-gray-50 transition-all ${moduleFilter ? 'border-green-600 text-green-700' : 'border-gray-200 text-gray-600'}`}
          >
            <Filter size={20} />
            {moduleFilter || 'Módulos'}
          </button>
          {isModuleMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white border border-gray-100 rounded-2xl shadow-xl z-20 overflow-hidden">
              <button
                onClick={() => { setModuleFilter(null); setIsModuleMenuOpen(false); }}
                className="w-full text-left px-5 py-3 text-xs font-bold text-gray-500 hover:bg-gray-50 transition-all"
              >
                Todos os módulos
              </button>
              {modules.length === 0 ? (
                <p className="px-5 py-3 text-xs text-gray-400">Nenhum módulo registrado ainda.</p>
              ) : (
                modules.map(m => (
                  <button
                    key={m}
                    onClick={() => { setModuleFilter(m); setIsModuleMenuOpen(false); }}
                    className={`w-full text-left px-5 py-3 text-xs font-bold hover:bg-gray-50 transition-all ${moduleFilter === m ? 'text-green-700 bg-green-50/50' : 'text-gray-700'}`}
                  >
                    {m}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden">
        {/* Cards — mobile/tablet (a tabela não reflow, só corta colunas
            fora da tela; abaixo de md mostra cada log como card). */}
        <div className="md:hidden divide-y divide-gray-50">
          {loading ? (
            <div className="flex flex-col items-center gap-3 py-16">
              <div className="w-10 h-10 border-4 border-green-700 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-sm font-bold text-gray-400">Carregando logs...</p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16">
              <div className="p-4 bg-gray-50 rounded-full text-gray-300">
                <History size={40} />
              </div>
              <p className="text-sm font-bold text-gray-400">Nenhum log de auditoria encontrado.</p>
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div key={log.id} className="p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center text-gray-400 shrink-0">
                    <Clock size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-black text-gray-900">
                      {new Date(log.created_at).toLocaleTimeString('pt-BR')}
                    </p>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {new Date(log.created_at).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-green-50 text-green-700 rounded-full flex items-center justify-center font-black text-xs border border-green-100 shrink-0">
                    {log.profiles?.full_name?.charAt(0) || 'U'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">{log.profiles?.full_name || 'Desconhecido'}</p>
                    <p className="text-xs text-gray-400 truncate">{log.profiles?.email || 'N/A'}</p>
                  </div>
                </div>
                <div className="px-4 py-2 bg-gray-100 rounded-xl inline-block border border-gray-200">
                  <p className="text-xs font-black text-gray-700 tracking-tight">{log.action}</p>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                    <p className="text-sm font-bold text-gray-500 uppercase tracking-wider">{log.module}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-gray-900">{log.ip_address || '127.0.0.1'}</p>
                    <p className="text-[10px] font-medium text-gray-400 uppercase">Sistema / Chrome</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Tabela — md e acima */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 border-b border-gray-100">
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Evento / Timestamp</th>
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Usuário</th>
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Ação Realizada</th>
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Módulo</th>
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">IP / Device</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-10 h-10 border-4 border-green-700 border-t-transparent rounded-full animate-spin"></div>
                      <p className="text-sm font-bold text-gray-400">Carregando logs...</p>
                    </div>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="p-4 bg-gray-50 rounded-full text-gray-300">
                        <History size={40} />
                      </div>
                      <p className="text-sm font-bold text-gray-400">Nenhum log de auditoria encontrado.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50/50 transition-all group">
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center text-gray-400 shrink-0">
                          <Clock size={18} />
                        </div>
                        <div>
                          <p className="text-sm font-black text-gray-900">
                            {new Date(log.created_at).toLocaleTimeString('pt-BR')}
                          </p>
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                            {new Date(log.created_at).toLocaleDateString('pt-BR')}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-green-50 text-green-700 rounded-full flex items-center justify-center font-black text-xs border border-green-100">
                          {log.profiles?.full_name?.charAt(0) || 'U'}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">{log.profiles?.full_name || 'Desconhecido'}</p>
                          <p className="text-xs text-gray-400">{log.profiles?.email || 'N/A'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="px-4 py-2 bg-gray-100 rounded-xl inline-block border border-gray-200">
                        <p className="text-xs font-black text-gray-700 tracking-tight">{log.action}</p>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                        <p className="text-sm font-bold text-gray-500 uppercase tracking-wider">{log.module}</p>
                      </div>
                    </td>
                    <td className="px-8 py-6 text-right">
                      <div className="flex flex-col items-end">
                        <p className="text-sm font-bold text-gray-900">{log.ip_address || '127.0.0.1'}</p>
                        <p className="text-[10px] font-medium text-gray-400 uppercase">Sistema / Chrome</p>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Contagem */}
        <div className="px-8 py-5 bg-gray-50/50 flex items-center justify-between border-t border-gray-100">
          <p className="text-sm text-gray-400 font-medium">
            Mostrando <span className="text-gray-900 font-black">{filteredLogs.length}</span> de <span className="text-gray-900 font-black">{logs.length}</span> eventos
            {logs.length >= 100 && <span className="text-gray-400"> (exibindo os 100 mais recentes)</span>}
          </p>
        </div>
      </div>

    </div>
  );
}
