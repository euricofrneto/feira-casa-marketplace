'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  ChevronRight,
  ShieldCheck,
  Truck,
  History,
  Clock,
  Loader2,
} from 'lucide-react';
import Link from 'next/link';
import { fetchRolesAction, syncRoleAction, logAuditAction } from '@/actions/admin_roles';
import { fetchFranqueadoRoleStatsAction } from '@/actions/franqueados';
import { withAuthRetry } from '@/lib/clientRetry';

const ROLE_NAME = 'Parceiro Franqueado';

export default function AdminFranqueadoDetailPage() {
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<any>(null);
  const [perms, setPerms] = useState({ p1: false, p2: false, p3: false });
  const [userCount, setUserCount] = useState(0);
  const [logs, setLogs] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const rolesRes = await withAuthRetry(fetchRolesAction);
    const found = (rolesRes.data || []).find((r: any) => r.name === ROLE_NAME) ?? null;
    setRole(found);
    if (found) {
      const p = found.permissions || {};
      setPerms({
        p1: p.franqueado_frotas === 'allowed',
        p2: p.franqueado_aprovacao_feiras === 'allowed',
        p3: p.franqueado_taxas_entrega === 'allowed',
      });

      const statsRes = await withAuthRetry(() => fetchFranqueadoRoleStatsAction(found.id));
      const userCountRes = statsRes.success ? statsRes.data?.userCount : 0;
      const logData = statsRes.success ? statsRes.data?.logs : [];
      setUserCount(userCountRes ?? 0);
      setLogs((logData ?? []).filter((l: any) => l.module?.toLowerCase().includes('franqueado')).slice(0, 4));
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const toggle = (k: keyof typeof perms) => setPerms(p => ({ ...p, [k]: !p[k] }));

  const handleSave = async () => {
    if (!role) return;
    setSaving(true);
    const updatedPermissions = {
      ...(role.permissions || {}),
      franqueado_frotas: perms.p1 ? 'allowed' : 'blocked',
      franqueado_aprovacao_feiras: perms.p2 ? 'allowed' : 'blocked',
      franqueado_taxas_entrega: perms.p3 ? 'allowed' : 'blocked',
    };
    const res = await withAuthRetry(() => syncRoleAction({ id: role.id, name: role.name, permissions: updatedPermissions }));
    if (res.success) {
      setRole(res.data);
      await logAuditAction({ action: 'update_role_permissions', module: 'franqueados', details: { role: ROLE_NAME, permissions: updatedPermissions } });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
    setSaving(false);
  };

  if (loading) {
    return <div className="flex items-center justify-center py-32"><Loader2 size={32} className="animate-spin text-green-700" /></div>;
  }

  if (!role) {
    return (
      <div className="p-10 bg-white rounded-[32px] border border-gray-100 text-center">
        <p className="font-black text-gray-900">Perfil "{ROLE_NAME}" não encontrado.</p>
        <p className="text-sm text-gray-400 mt-1">Verifique se a migração supabase/migration_seed_roles.sql já foi rodada.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/franqueados" className="hover:text-green-700 transition-colors">Gestão de Franqueados</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Perfil de Acesso</span>
      </div>

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">{ROLE_NAME}</h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Este perfil possui autonomia para orquestrar a logística regional e validar o crescimento da rede através da aprovação de novos expositores.
          </p>
        </div>
        <button onClick={handleSave} disabled={saving} className={`px-8 py-4 rounded-[20px] font-bold shadow-lg transition-all active:scale-95 disabled:opacity-60 ${saved ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-[#125d30] text-white hover:bg-green-800 shadow-green-900/10'}`}>
          {saving ? <Loader2 size={18} className="animate-spin inline mr-2" /> : null}
          {saved ? 'Salvo!' : 'Salvar Alterações'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

        {/* Main Content: Matriz de Permissões */}
        <div className="lg:col-span-8 bg-white dark:bg-gray-900 p-10 rounded-[40px] border border-gray-100 dark:border-gray-800 shadow-sm">
          <div className="flex items-center gap-4 mb-10">
            <ShieldCheck size={28} className="text-green-700" />
            <h3 className="text-2xl font-black text-gray-900 dark:text-white">Matriz de Permissões</h3>
          </div>

          <div className="space-y-8">
            {/* Monitoramento de Frotas */}
            <div className={`p-8 bg-[#f8f9f8] dark:bg-gray-800/50 rounded-[32px] border relative overflow-hidden group transition-all ${perms.p1 ? 'border-green-600/20 shadow-sm' : 'border-gray-200 opacity-60'}`}>
              <div className="flex justify-between items-start gap-8 mb-6 relative z-10">
                <div className="flex-1 min-w-0">
                  <h4 className="text-xl font-black text-gray-900 dark:text-white mb-2 leading-tight">Monitoramento de Frotas Regionais</h4>
                  <p className="text-sm text-gray-500 font-medium leading-relaxed">Acesso em tempo real ao posicionamento e status de carga dos entregadores parceiros.</p>
                </div>
                <button onClick={() => toggle('p1')} className={`relative w-11 h-6 rounded-full transition-all shrink-0 mt-1 ${perms.p1 ? 'bg-[#125d30]' : 'bg-gray-200'}`}>
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${perms.p1 ? 'left-5' : 'left-0.5'}`} />
                </button>
              </div>
              <Truck size={120} className="absolute -bottom-6 -right-6 text-gray-900/5 dark:text-white/5 -rotate-12 group-hover:rotate-0 transition-transform duration-700" />
            </div>

            {/* Aprovação de Novas Feiras */}
            <div className={`p-8 bg-[#f8f9f8] dark:bg-gray-800/50 rounded-[32px] border transition-all group ${perms.p2 ? 'border-green-600/10 shadow-sm' : 'border-gray-200 opacity-60'}`}>
              <div className="flex justify-between items-start gap-8">
                <div className="flex-1 min-w-0">
                  <h4 className="text-xl font-black text-gray-900 dark:text-white mb-2 leading-tight">Aprovação de Novas Feiras</h4>
                  <p className="text-sm text-gray-500 font-medium leading-relaxed">Poder de veto e homologação para expansão de novos pontos de venda físicos na região.</p>
                </div>
                <button onClick={() => toggle('p2')} className={`relative w-11 h-6 rounded-full transition-all shrink-0 mt-1 ${perms.p2 ? 'bg-[#125d30]' : 'bg-gray-200'}`}>
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${perms.p2 ? 'left-5' : 'left-0.5'}`} />
                </button>
              </div>
            </div>

            {/* Gestão de Taxas */}
            <div className={`p-8 bg-[#f8f9f8] dark:bg-gray-800/50 rounded-[32px] border transition-all ${perms.p3 ? 'border-green-600/10 shadow-sm' : 'border-gray-200 opacity-60'}`}>
              <div className="flex justify-between items-start gap-8">
                <div className="flex-1 min-w-0">
                  <h4 className="text-xl font-black text-gray-900 dark:text-white mb-2 leading-tight">Gestão de Taxas de Entrega Locais</h4>
                  <p className="text-sm text-gray-500 font-medium leading-relaxed">Ajustes dinâmicos de valores baseados em zoneamento e horários de pico.</p>
                </div>
                <button onClick={() => toggle('p3')} className={`relative w-11 h-6 rounded-full transition-all shrink-0 mt-1 ${perms.p3 ? 'bg-[#125d30]' : 'bg-gray-200'}`}>
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${perms.p3 ? 'left-5' : 'left-0.5'}`} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar Widgets */}
        <div className="lg:col-span-4 space-y-6">

          {/* Status do Perfil */}
          <div className="bg-white dark:bg-gray-900 p-8 rounded-[40px] border border-gray-100 dark:border-gray-800 shadow-sm">
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-6">STATUS DO PERFIL</p>
            <div className="flex items-center gap-4 mb-8">
              <div className="p-4 bg-green-50 dark:bg-green-900/20 text-green-600 rounded-2xl">
                <ShieldCheck size={32} />
              </div>
              <div>
                <h4 className="text-lg font-black text-gray-900 dark:text-white leading-tight">{role.is_active ? 'Perfil Ativo' : 'Perfil Inativo'}</h4>
                <p className="text-xs text-gray-400 font-medium">
                  Última revisão: {role.updated_at ? new Date(role.updated_at).toLocaleString('pt-BR') : '—'}
                </p>
              </div>
            </div>
            <div className="space-y-4">
              <div className="flex justify-between items-center text-sm font-bold">
                <span className="text-gray-400">Usuários com este perfil:</span>
                <span className="text-gray-900 dark:text-white font-black">{userCount}</span>
              </div>
            </div>
          </div>

          {/* Log de Segurança */}
          <div className="bg-[#fcfcfc] dark:bg-gray-900 p-8 rounded-[40px] border border-gray-100 dark:border-gray-800 shadow-sm">
            <div className="flex items-center gap-3 mb-8">
              <History size={20} className="text-gray-400" />
              <h3 className="text-lg font-black text-gray-900 dark:text-white">LOG DE SEGURANÇA</h3>
            </div>
            {logs.length === 0 ? (
              <p className="text-sm text-gray-400 font-medium">Nenhum registro de auditoria para este perfil ainda.</p>
            ) : (
              <div className="space-y-8">
                {logs.map((log, i) => (
                  <div key={log.id ?? i} className="flex gap-4 relative">
                    {i < logs.length - 1 && <div className="absolute left-[9px] top-6 w-[2px] h-10 bg-gray-100 dark:bg-gray-800"></div>}
                    <div className="p-1 bg-white dark:bg-gray-900 rounded-full border-2 border-gray-100 dark:border-gray-800 z-10">
                      <Clock size={12} className="text-gray-300" />
                    </div>
                    <div>
                      <p className="text-sm font-black text-gray-900 dark:text-white">{log.action}</p>
                      <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">
                        {new Date(log.created_at).toLocaleString('pt-BR')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
