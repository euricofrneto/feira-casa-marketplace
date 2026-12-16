'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Check, X, Clock, Save, Plus, Loader2, ShieldCheck, AlertTriangle, Trash2 } from 'lucide-react';
import { fetchRolesAction, syncRoleAction, deleteRoleAction } from '@/actions/admin_roles';

// ─── Feature matrix definition ───────────────────────────────────────────────

interface Feature {
  key: string;
  label: string;
  defaultState?: PermState;
}
interface FeatureGroup {
  section: string;
  color: string;
  features: Feature[];
}

type PermState = 'allowed' | 'blocked' | 'wip';

const FEATURE_GROUPS: FeatureGroup[] = [
  {
    section: 'Portal Feirante',
    color: 'bg-green-50 text-green-800 border-green-200',
    features: [
      { key: 'feirante_dashboard',    label: 'Dashboard' },
      { key: 'feirante_pos',          label: 'Pontos de Venda' },
      { key: 'feirante_pedidos',      label: 'Meus Pedidos' },
      { key: 'feirante_relatorio',    label: 'Relatório de Ganhos',    defaultState: 'wip' },
      { key: 'feirante_devolucoes',   label: 'Devoluções',              defaultState: 'wip' },
      { key: 'feirante_divulgar',     label: 'Divulgar Loja / Promoções' },
      { key: 'feirante_assinatura',   label: 'Assinatura',              defaultState: 'wip' },
      { key: 'feirante_perfil',       label: 'Meu Perfil' },
    ],
  },
  {
    section: 'Portal Comprador',
    color: 'bg-orange-50 text-orange-800 border-orange-200',
    features: [
      { key: 'comprador_inicio',      label: 'Início / Feed' },
      { key: 'comprador_pedidos',     label: 'Meus Pedidos' },
      { key: 'comprador_favoritos',   label: 'Lista de Desejos' },
      { key: 'comprador_perfil',      label: 'Meu Perfil' },
      { key: 'comprador_cart',        label: 'Carrinho & Checkout' },
      { key: 'comprador_cupons',      label: 'Cupons de Desconto' },
    ],
  },
  {
    section: 'Portal Logístico',
    color: 'bg-blue-50 text-blue-800 border-blue-200',
    features: [
      { key: 'logistico_entregas',    label: 'Painel de Entregas',      defaultState: 'wip' },
      { key: 'logistico_rotas',       label: 'Gestão de Rotas',         defaultState: 'wip' },
      { key: 'logistico_faturamento', label: 'Faturamento',             defaultState: 'wip' },
    ],
  },
  {
    section: 'Painel Admin — Visão Geral',
    color: 'bg-gray-100 text-gray-800 border-gray-200',
    features: [
      { key: 'admin_overview',        label: 'Overview Global' },
      { key: 'admin_relatorios',      label: 'Relatórios Financeiros' },
    ],
  },
  {
    section: 'Painel Admin — Gestão',
    color: 'bg-gray-100 text-gray-800 border-gray-200',
    features: [
      { key: 'admin_usuarios',        label: 'Usuários & Perfis' },
      { key: 'admin_feirantes',       label: 'Gestão de Feirantes' },
      { key: 'admin_catalogo',        label: 'Catálogo Master' },
      { key: 'admin_franqueados',     label: 'Gestão de Franqueados' },
      { key: 'admin_b2b',             label: 'B2B & Atacado' },
    ],
  },
  {
    section: 'Painel Admin — Operações',
    color: 'bg-gray-100 text-gray-800 border-gray-200',
    features: [
      { key: 'admin_logistica',       label: 'Logística & Hub' },
      { key: 'admin_marketing',       label: 'Marketing & Banners' },
      { key: 'admin_crm',             label: 'CRM & Expansão' },
      { key: 'admin_financeiro',      label: 'Financeiro & ERP' },
      { key: 'admin_notas',           label: 'Notas Fiscais' },
    ],
  },
  {
    section: 'Painel Admin — Sistema',
    color: 'bg-gray-100 text-gray-800 border-gray-200',
    features: [
      { key: 'admin_configuracoes',   label: 'Configurações do Sistema' },
      { key: 'admin_modulos',         label: 'Módulos & Visibilidade' },
      { key: 'admin_smtp',            label: 'SMTP & E-mail' },
      { key: 'admin_gateway',         label: 'Gateways de Pagamento' },
      { key: 'admin_logs',            label: 'Logs de Auditoria' },
      { key: 'admin_termos',          label: 'Termos & LGPD',           defaultState: 'wip' },
    ],
  },
];

const ALL_FEATURES = FEATURE_GROUPS.flatMap(g => g.features);
const TOTAL = ALL_FEATURES.length;

// ─── Fallback roles (shown if DB table is empty) ──────────────────────────────

const FALLBACK_ROLES = [
  // ── Staff / Admin ─────────────────────────────────────────────────────────
  { id: 'f-1', name: 'Admin Master',         color: '#125d30', is_active: true, description: 'Acesso total e irrestrito a todos os módulos.',            permissions: { all: true } },
  { id: 'f-2', name: 'Financeiro',           color: '#2563eb', is_active: true, description: 'Faturamento, repasses e relatórios contábeis.',            permissions: { admin_financeiro: 'allowed', admin_relatorios: 'allowed', admin_notas: 'allowed' } },
  { id: 'f-3', name: 'Operador Logístico',   color: '#f97316', is_active: true, description: 'Rotas, delivery, feiras e frotas.',                        permissions: { admin_logistica: 'allowed', logistico_entregas: 'wip', logistico_rotas: 'wip' } },
  { id: 'f-4', name: 'Marketing & CRM',      color: '#9333ea', is_active: true, description: 'Banners, campanhas, cupons e leads.',                      permissions: { admin_marketing: 'allowed', admin_crm: 'allowed' } },
  { id: 'f-5', name: 'Suporte',              color: '#64748b', is_active: true, description: 'Atendimento ao cliente e visualização básica.',             permissions: { admin_usuarios: 'allowed', admin_feirantes: 'allowed' } },

  // ── Portal Feirante ───────────────────────────────────────────────────────
  { id: 'f-6', name: 'Feirante B2C',         color: '#16a34a', is_active: true,
    description: 'Vendedor varejista em feiras livres. Acesso ao portal de gestão de barraca, produtos e pedidos.',
    permissions: { feirante_dashboard: 'allowed', feirante_pos: 'allowed', feirante_pedidos: 'allowed', feirante_divulgar: 'allowed', feirante_perfil: 'allowed', feirante_relatorio: 'wip', feirante_devolucoes: 'wip', feirante_assinatura: 'wip' } },
  { id: 'f-7', name: 'Feirante B2B',         color: '#15803d', is_active: true,
    description: 'Vendedor com operação atacadista/B2B. Recursos de venda em volumes maiores.',
    permissions: { feirante_dashboard: 'allowed', feirante_pos: 'allowed', feirante_pedidos: 'allowed', feirante_divulgar: 'allowed', feirante_perfil: 'allowed', feirante_relatorio: 'wip', feirante_assinatura: 'wip', admin_b2b: 'allowed' } },

  // ── Portal Chef ───────────────────────────────────────────────────────────
  { id: 'f-8', name: 'Chef / Restaurante',   color: '#dc2626', is_active: true,
    description: 'Chef parceiro ou restaurante. Pedidos, receitas e cardápio B2B.',
    permissions: { feirante_pedidos: 'allowed', feirante_divulgar: 'allowed', feirante_perfil: 'allowed', admin_b2b: 'allowed', feirante_relatorio: 'wip' } },

  // ── Portal Comprador ──────────────────────────────────────────────────────
  { id: 'f-9', name: 'Comprador B2C',        color: '#f59e0b', is_active: true,
    description: 'Comprador final (pessoa física). Feed de produtos, carrinho, pedidos e perfil.',
    permissions: { comprador_inicio: 'allowed', comprador_pedidos: 'allowed', comprador_favoritos: 'allowed', comprador_perfil: 'allowed', comprador_cart: 'allowed', comprador_cupons: 'allowed' } },
  { id: 'f-10',name: 'Comprador Atacadista', color: '#ca8a04', is_active: true,
    description: 'Empresa compradora B2B em grandes volumes. Acesso ao módulo de atacado.',
    permissions: { comprador_inicio: 'allowed', comprador_pedidos: 'allowed', comprador_favoritos: 'allowed', comprador_perfil: 'allowed', comprador_cart: 'allowed', comprador_cupons: 'allowed', admin_b2b: 'allowed' } },

  // ── Parceiros ─────────────────────────────────────────────────────────────
  { id: 'f-11',name: 'Parceiro Franqueado',  color: '#0891b2', is_active: true,
    description: 'Franqueado regional. Visão de métricas regionais, logística e gestão de feiras.',
    permissions: { admin_overview: 'allowed', admin_logistica: 'allowed', admin_franqueados: 'allowed', admin_feirantes: 'allowed' } },
  { id: 'f-12',name: 'Parceiro Logístico',   color: '#0284c7', is_active: true,
    description: 'Empresa parceira de logística. Hub de rotas, entregas e faturamento.',
    permissions: { logistico_entregas: 'wip', logistico_rotas: 'wip', logistico_faturamento: 'wip', admin_logistica: 'allowed' } },
  { id: 'f-13',name: 'Parceiro Entregador',  color: '#7c3aed', is_active: true,
    description: 'Entregador autônomo ou last-mile. Entregas e rotas atribuídas.',
    permissions: { logistico_entregas: 'wip', logistico_rotas: 'wip' } },
];

// ─── Role display helpers ─────────────────────────────────────────────────────

const ROLE_META: Record<string, { abbrev: string; sub: string }> = {
  'Admin Master':         { abbrev: 'AD', sub: 'ADMIN'    },
  'Financeiro':           { abbrev: 'FI', sub: 'FINANC.'  },
  'Operador Logístico':   { abbrev: 'OL', sub: 'OPERADOR' },
  'Marketing & CRM':      { abbrev: 'MK', sub: 'MARKETING'},
  'Suporte':              { abbrev: 'SP', sub: 'SUPORTE'  },
  'Feirante B2C':         { abbrev: 'FB', sub: 'FEIRANTE B2C' },
  'Feirante B2B':         { abbrev: 'FA', sub: 'FEIRANTE B2B' },
  'Feirante':             { abbrev: 'FV', sub: 'FEIRANTE' },
  'Feirante Atacadista':  { abbrev: 'FA', sub: 'FEIRA.B2B'},
  'Chef / Restaurante':   { abbrev: 'CH', sub: 'CHEF/REST.'},
  'Comprador B2C':        { abbrev: 'CB', sub: 'COMPRADOR'},
  'Comprador Atacadista': { abbrev: 'CA', sub: 'COMP.B2B' },
  'Parceiro Franqueado':  { abbrev: 'PF', sub: 'FRANQUEADO'},
  'Franqueado Regional':  { abbrev: 'FR', sub: 'FRANQUEADO'},
  'Parceiro Logístico':   { abbrev: 'PL', sub: 'LOGÍSTICA'},
  'Parceiro Logística':   { abbrev: 'PL', sub: 'LOGÍSTICA'},
  'Parceiro Entregador':  { abbrev: 'PE', sub: 'ENTREGADOR'},
};

function getRoleMeta(name: string): { abbrev: string; sub: string } {
  return ROLE_META[name] || {
    abbrev: name.split(/[\s/&]+/).map(w => w[0]).join('').slice(0, 2).toUpperCase(),
    sub: name.split(' ').slice(0, 2).join(' ').toUpperCase(),
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

type PermMap = Record<string, PermState>;

function resolvePermState(val: any, defaultState?: PermState): PermState {
  if (val === 'allowed' || val === true)  return 'allowed';
  if (val === 'wip')                      return 'wip';
  if (val === false || val === 'blocked') return 'blocked';
  // Legacy object format: { view: true, edit: true }
  if (val && typeof val === 'object') {
    return (val.view === true || val.edit === true) ? 'allowed' : 'blocked';
  }
  return defaultState || 'blocked';
}

function defaultPermMap(role: any): PermMap {
  const out: PermMap = {};
  const isAll = role.permissions?.all === true || /^admin/i.test((role.name || '').trim());
  for (const f of ALL_FEATURES) {
    if (isAll) { out[f.key] = 'allowed'; continue; }
    const raw = role.permissions?.[f.key];
    out[f.key] = raw !== undefined ? resolvePermState(raw, f.defaultState) : (f.defaultState || 'blocked');
  }
  return out;
}

function countAllowed(map: PermMap) {
  return Object.values(map).filter(v => v === 'allowed').length;
}

type CellState = PermState;
const CYCLE: CellState[] = ['allowed', 'blocked', 'wip'];
function nextState(cur: CellState): CellState {
  return CYCLE[(CYCLE.indexOf(cur) + 1) % CYCLE.length];
}

// ─── Cell component ───────────────────────────────────────────────────────────

function Cell({ state, dirty, onClick }: { state: CellState; dirty: boolean; onClick: () => void }) {
  return (
    <td className="px-2 py-2 text-center" style={{ minWidth: 52 }}>
      <button
        onClick={onClick}
        className="relative mx-auto w-8 h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 active:scale-95"
        style={{
          background: state === 'allowed' ? '#dcfce7'
            : state === 'wip' ? '#fef9c3'
            : '#f3f4f6',
          border: `2px solid ${state === 'allowed' ? '#16a34a' : state === 'wip' ? '#ca8a04' : '#d1d5db'}`,
        }}
        title={state === 'allowed' ? 'Permitido — clique para mudar' : state === 'wip' ? 'Em breve' : 'Bloqueado'}
      >
        {state === 'allowed' ? <Check size={14} strokeWidth={3} style={{ color: '#16a34a' }} />
          : state === 'wip' ? <Clock size={13} style={{ color: '#ca8a04' }} />
          : <X size={14} strokeWidth={3} style={{ color: '#9ca3af' }} />}
        {dirty && (
          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-orange-400 border border-white" />
        )}
      </button>
    </td>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PerfisAcessoPage() {
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);

  // permMap[roleId][featureKey] = PermState
  const [permMaps, setPermMaps] = useState<Record<string, PermMap>>({});
  // dirtyMap[roleId][featureKey] = true if changed but not saved
  const [dirtyMap, setDirtyMap] = useState<Record<string, Set<string>>>({});

  // New role form
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState('#125d30');
  const [creating, setCreating] = useState(false);

  const COLORS = ['#125d30','#16a34a','#2563eb','#7c3aed','#f97316','#dc2626','#0891b2','#ca8a04','#64748b','#1c1917'];

  const loadRoles = useCallback(async () => {
    setLoading(true);
    const res = await fetchRolesAction();
    let loaded: any[] = (res?.success ? res.data : null) || [];

    // If DB is empty or missing roles, seed with defaults (includes all portal types)
    if (loaded.length === 0) loaded = FALLBACK_ROLES;
    setRoles(loaded);
    const maps: Record<string, PermMap> = {};
    for (const r of loaded) maps[r.id] = defaultPermMap(r);
    setPermMaps(maps);
    setDirtyMap(Object.fromEntries(loaded.map((r: any) => [r.id, new Set<string>()])));
    setLoading(false);
  }, []);

  useEffect(() => { loadRoles(); }, [loadRoles]);

  const toggleCell = (roleId: string, featureKey: string) => {
    setPermMaps(prev => {
      const cur = prev[roleId]?.[featureKey] || 'blocked';
      return { ...prev, [roleId]: { ...prev[roleId], [featureKey]: nextState(cur) } };
    });
    setDirtyMap(prev => {
      const s = new Set(prev[roleId] || []);
      s.add(featureKey);
      return { ...prev, [roleId]: s };
    });
  };

  const isDirty = Object.values(dirtyMap).some(s => s.size > 0);

  const handleSave = async () => {
    setSaving(true);
    for (const role of roles) {
      if (!dirtyMap[role.id]?.size) continue;
      const map = permMaps[role.id];
      const isAdminRole = role.permissions?.all === true || /^admin/i.test((role.name || '').trim());
      const res = await syncRoleAction({
        id: role.id,
        name: role.name,
        description: role.description,
        color: role.color,
        is_active: role.is_active,
        permissions: {
          ...(role.permissions || {}),
          ...Object.fromEntries(Object.entries(map).map(([k, v]) => [k, v])),
          ...(isAdminRole ? { all: true } : {}),
        },
      });
      if (!res.success) {
        setToast('Erro ao salvar permissões: ' + res.error);
        setTimeout(() => setToast(''), 4000);
        setSaving(false);
        return;
      }
    }
    // Clear dirty
    setDirtyMap(prev => Object.fromEntries(Object.keys(prev).map(k => [k, new Set<string>()])));
    setToast('Permissões salvas com sucesso!');
    setTimeout(() => setToast(''), 3000);
    setSaving(false);
  };

  const handleCreateRole = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    const res = await syncRoleAction({
      name: newName.trim(),
      description: newDesc,
      color: newColor,
      is_active: true,
      permissions: {},
    });
    if (!res.success) {
      setToast('Erro ao criar perfil: ' + res.error);
      setTimeout(() => setToast(''), 4000);
      setCreating(false);
      return;
    }
    setShowNew(false);
    setNewName(''); setNewDesc(''); setNewColor('#125d30');
    await loadRoles();
    setCreating(false);
  };

  const handleDeleteRole = async (id: string) => {
    if (!confirm('Tem certeza? Esta ação não pode ser desfeita.')) return;
    const res = await deleteRoleAction(id);
    if (!res.success) {
      setToast('Erro ao excluir perfil: ' + res.error);
      setTimeout(() => setToast(''), 4000);
      return;
    }
    await loadRoles();
  };

  if (loading) return (
    <div className="flex justify-center items-center h-[60vh]">
      <Loader2 className="animate-spin text-green-700" size={40} />
    </div>
  );

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">

      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-[36px] font-black text-gray-900 leading-tight">Perfis de Acesso</h1>
          <p className="text-gray-500 font-medium mt-1">Clique em cada célula para alternar as permissões por perfil. Salve no final.</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setShowNew(v => !v)}
            className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-200 text-gray-700 rounded-2xl font-bold text-sm hover:border-green-400 transition-all">
            <Plus size={16} /> Novo Perfil
          </button>
          <button onClick={handleSave} disabled={saving || !isDirty}
            className="flex items-center gap-2 px-6 py-3 bg-green-700 text-white rounded-2xl font-bold text-sm hover:bg-green-800 transition-all disabled:opacity-40 shadow-lg shadow-green-900/20">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? 'Salvando...' : 'Salvar Alterações'}
          </button>
        </div>
      </div>

      {/* New role form */}
      {showNew && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm animate-in slide-in-from-top-2 duration-200">
          <h3 className="font-black text-gray-900 mb-4">Novo Perfil de Acesso</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase text-gray-400 block mb-1">Nome do Perfil</label>
              <input type="text" value={newName} onChange={e => setNewName(e.target.value)}
                placeholder="Ex: Suporte Nível 2"
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none font-bold text-sm" />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase text-gray-400 block mb-1">Descrição</label>
              <input type="text" value={newDesc} onChange={e => setNewDesc(e.target.value)}
                placeholder="Responsabilidades do perfil..."
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none font-bold text-sm" />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase text-gray-400 block mb-1">Cor</label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map(c => (
                  <button key={c} onClick={() => setNewColor(c)}
                    className={`w-7 h-7 rounded-full transition-transform ${newColor === c ? 'scale-125 ring-2 ring-offset-1 ring-gray-400' : 'hover:scale-110'}`}
                    style={{ background: c }} />
                ))}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-4">
            <button onClick={() => setShowNew(false)} className="px-5 py-2.5 bg-gray-100 rounded-2xl font-bold text-sm text-gray-700 hover:bg-gray-200">Cancelar</button>
            <button onClick={handleCreateRole} disabled={creating || !newName.trim()}
              className="px-6 py-2.5 bg-green-700 text-white rounded-2xl font-bold text-sm disabled:opacity-40 flex items-center gap-2 hover:bg-green-800">
              {creating ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Criar Perfil
            </button>
          </div>
        </div>
      )}

      {/* Profile cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {roles.map(role => {
          const map = permMaps[role.id] || {};
          const allowed = countAllowed(map);
          const pct = TOTAL > 0 ? Math.round((allowed / TOTAL) * 100) : 0;
          const hasDirty = (dirtyMap[role.id]?.size || 0) > 0;
          const isSelected = selectedRoleId === role.id;
          return (
            <button key={role.id}
              onClick={() => setSelectedRoleId(isSelected ? null : role.id)}
              className={`bg-white rounded-2xl border-2 p-5 text-left transition-all hover:shadow-md ${isSelected ? 'border-gray-900 shadow-lg' : 'border-transparent hover:border-gray-200'}`}>
              <div className="flex items-center justify-between mb-3">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ background: role.color + '22', color: role.color }}>
                  <ShieldCheck size={16} />
                </div>
                {hasDirty && <span className="w-2.5 h-2.5 rounded-full bg-orange-400" title="Alterações não salvas" />}
              </div>
              <p className="font-black text-gray-900 text-sm leading-tight mb-1">{role.name}</p>
              <p className="text-[10px] text-gray-400 font-medium mb-3 line-clamp-2">{role.description}</p>
              <div className="w-full h-1.5 rounded-full bg-gray-100 mb-1.5">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: role.color }} />
              </div>
              <p className="text-[10px] font-black text-gray-500">{allowed}/{TOTAL} recursos</p>
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-6 text-xs font-bold text-gray-500 flex-wrap">
        <span className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded-full bg-green-100 border-2 border-green-600 flex items-center justify-center"><Check size={10} strokeWidth={3} className="text-green-600" /></span>
          Permitido
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded-full bg-gray-100 border-2 border-gray-300 flex items-center justify-center"><X size={10} strokeWidth={3} className="text-gray-400" /></span>
          Bloqueado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded-full bg-yellow-100 border-2 border-yellow-500 flex items-center justify-center"><Clock size={10} className="text-yellow-600" /></span>
          Em breve (WIP)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="relative w-5 h-5 rounded-full bg-gray-100 border-2 border-gray-300">
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-orange-400 border border-white" />
          </span>
          Alterado (não salvo)
        </span>
        <span className="ml-auto text-gray-400 font-medium">Clique nas células para alternar. Salve no botão acima.</span>
      </div>

      {/* Permission matrix */}
      <>
      {/* Cards — mobile/tablet (a matriz não reflow, só corta colunas
          fora da tela; abaixo de md mostra cada funcionalidade como card
          com um chip por perfil). */}
      <div className="md:hidden space-y-4">
        {FEATURE_GROUPS.map(group => (
          <div key={group.section} className="space-y-2">
            <span className={`inline-flex items-center px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border ${group.color}`}>
              {group.section}
            </span>
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-50">
              {group.features.map(feature => (
                <div key={feature.key} className="p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-gray-700">{feature.label}</span>
                    {feature.defaultState === 'wip' && (
                      <span className="text-[9px] bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded font-black uppercase">WIP</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {roles.map(role => {
                      const meta = getRoleMeta(role.name);
                      const state = permMaps[role.id]?.[feature.key] || feature.defaultState || 'blocked';
                      const dirty = dirtyMap[role.id]?.has(feature.key) || false;
                      return (
                        <button
                          key={role.id}
                          onClick={() => toggleCell(role.id, feature.key)}
                          title={role.name}
                          className="relative flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full border text-[10px] font-black transition-all active:scale-95"
                          style={{
                            background: state === 'allowed' ? '#dcfce7' : state === 'wip' ? '#fef9c3' : '#f3f4f6',
                            borderColor: state === 'allowed' ? '#16a34a' : state === 'wip' ? '#ca8a04' : '#d1d5db',
                            color: state === 'allowed' ? '#16a34a' : state === 'wip' ? '#ca8a04' : '#9ca3af',
                          }}
                        >
                          <span className="w-5 h-5 rounded-full flex items-center justify-center text-white font-black text-[9px]"
                            style={{ background: role.color }}>
                            {meta.abbrev}
                          </span>
                          {state === 'allowed' ? <Check size={11} strokeWidth={3} /> : state === 'wip' ? <Clock size={10} /> : <X size={11} strokeWidth={3} />}
                          {dirty && (
                            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-orange-400 border border-white" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Tabela — md e acima */}
      <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest sticky left-0 bg-white z-10" style={{ minWidth: 200 }}>
                  Funcionalidade
                </th>
                {roles.map(role => {
                  const meta = getRoleMeta(role.name);
                  return (
                    <th key={role.id} className="px-2 py-4 text-center group" style={{ minWidth: 64 }}>
                      <div className="flex flex-col items-center gap-1">
                        <div className="w-8 h-8 rounded-xl flex items-center justify-center text-white font-black text-[11px] shadow-sm"
                          style={{ background: role.color }}>
                          {meta.abbrev}
                        </div>
                        <span className="text-[8px] font-black text-gray-500 uppercase tracking-wide leading-tight text-center whitespace-pre-line" style={{ maxWidth: 60 }}>
                          {meta.sub.replace(' ', '\n')}
                        </span>
                        <button onClick={() => handleDeleteRole(role.id)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-300 hover:text-red-500 mt-0.5">
                          <Trash2 size={10} />
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {FEATURE_GROUPS.map((group, gi) => (
                <React.Fragment key={group.section}>
                  {/* Group header */}
                  <tr className="bg-gray-50/80">
                    <td colSpan={roles.length + 1} className="px-6 py-2.5 sticky left-0">
                      <span className={`inline-flex items-center px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border ${group.color}`}>
                        {group.section}
                      </span>
                    </td>
                  </tr>
                  {/* Feature rows */}
                  {group.features.map((feature, fi) => (
                    <tr key={feature.key}
                      className={`border-b border-gray-50 transition-colors hover:bg-gray-50/50 ${(gi + fi) % 2 === 0 ? '' : ''}`}>
                      <td className="px-6 py-3 sticky left-0 bg-white">
                        <span className="text-sm font-bold text-gray-700">{feature.label}</span>
                        {feature.defaultState === 'wip' && (
                          <span className="ml-2 text-[9px] bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded font-black uppercase">WIP</span>
                        )}
                      </td>
                      {roles.map(role => (
                        <Cell
                          key={role.id}
                          state={permMaps[role.id]?.[feature.key] || feature.defaultState || 'blocked'}
                          dirty={dirtyMap[role.id]?.has(feature.key) || false}
                          onClick={() => toggleCell(role.id, feature.key)}
                        />
                      ))}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-8 right-8 z-[200] flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl text-sm font-bold text-white bg-green-700 animate-in fade-in slide-in-from-bottom-5 duration-300">
          <Check size={18} /> {toast}
        </div>
      )}
    </div>
  );
}
