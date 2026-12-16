'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  Search,
  Plus,
  Shield,
  Mail,
  Loader2,
  ChevronLeft,
  X,
  CheckCircle2,
  Edit2,
  Trash2,
  KeyRound,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import { fetchTeamMembersAction, inviteTeamMemberAction, updateTeamMemberRoleAction, deleteTeamMemberAction, resetTempPasswordAction } from '@/actions/admin_team';
import { fetchRolesAction } from '@/actions/admin_roles';
import { generateTempPassword } from '@/lib/generatePassword';

interface Role {
  id: string;
  name: string;
  color: string;
}

interface TeamMember {
  id: string;
  email: string;
  full_name: string | null;
  user_type: string;
  role_id: string | null;
  created_at: string;
  mktplace_feira_roles?: {
    id: string;
    name: string;
    color: string;
  } | null;
}

export default function AdminEquipePage() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Modals
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);

  // Form states
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('');
  const [inviteTempPassword, setInviteTempPassword] = useState('');
  const [showInviteTempPassword, setShowInviteTempPassword] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState<{ email: string; tempPassword: string } | null>(null);
  const [editRoleId, setEditRoleId] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Reset de senha temporária (membro existente)
  const [resetPasswordResult, setResetPasswordResult] = useState<{ email: string; tempPassword: string } | null>(null);

  // Toast
  const [toast, setToast] = useState('');
  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const copyToClipboard = async (text: string) => {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        showToast('Senha copiada!');
      } catch (err) {
        showToast('Erro ao copiar senha.');
      }
    } else {
      try {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        textArea.remove();
        showToast('Senha copiada!');
      } catch (err) {
        showToast('Erro ao copiar senha neste ambiente.');
      }
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [membersRes, rolesRes] = await Promise.all([
        fetchTeamMembersAction(),
        fetchRolesAction()
      ]);

      if (membersRes.success && membersRes.data) {
        setMembers(membersRes.data as unknown as TeamMember[]);
      } else {
        console.error('Failed to fetch members:', membersRes.error);
      }

      if (rolesRes.success && rolesRes.data) {
        setRoles(rolesRes.data as unknown as Role[]);
      } else {
        console.error('Failed to fetch roles:', rolesRes.error);
      }
    } catch (e) {
      console.error('Error loading data:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openInviteModal = () => {
    setInviteEmail('');
    setInviteName('');
    setInviteRoleId('');
    setInviteTempPassword(generateTempPassword());
    setShowInviteTempPassword(false);
    setInviteSuccess(null);
    setShowInviteModal(true);
  };

  const closeInviteModal = () => {
    setShowInviteModal(false);
    setInviteSuccess(null);
    loadData();
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail || !inviteRoleId || !inviteTempPassword) return;

    setActionLoading(true);
    const res = await inviteTeamMemberAction(inviteEmail, inviteName, inviteRoleId, inviteTempPassword);
    setActionLoading(false);

    if (res.success) {
      setInviteSuccess({ email: inviteEmail, tempPassword: inviteTempPassword });
    } else {
      alert('Erro ao criar acesso: ' + res.error);
    }
  };

  const handleResetPassword = async (member: TeamMember) => {
    if (!window.confirm(`Gerar uma nova senha temporária para ${member.email}? A senha atual deixará de funcionar.`)) return;

    const newTempPassword = generateTempPassword();
    setActionLoading(true);
    const res = await resetTempPasswordAction(member.id, newTempPassword);
    setActionLoading(false);

    if (res.success) {
      setResetPasswordResult({ email: member.email, tempPassword: newTempPassword });
    } else {
      alert('Erro ao gerar nova senha: ' + res.error);
    }
  };

  const handleEditRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember || !editRoleId) return;

    setActionLoading(true);
    const res = await updateTeamMemberRoleAction(selectedMember.id, editRoleId);
    setActionLoading(false);

    if (res.success) {
      showToast('Perfil atualizado com sucesso!');
      setShowEditModal(false);
      setSelectedMember(null);
      setEditRoleId('');
      loadData();
    } else {
      alert('Erro ao atualizar perfil: ' + res.error);
    }
  };

  const openEditModal = (member: TeamMember) => {
    setSelectedMember(member);
    setEditRoleId(member.role_id || '');
    setShowEditModal(true);
  };

  const handleDelete = async (userId: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este membro? Esta ação não pode ser desfeita.')) return;
    
    setActionLoading(true);
    const res = await deleteTeamMemberAction(userId);
    setActionLoading(false);

    if (res.success) {
      showToast('Membro excluído com sucesso!');
      loadData();
    } else {
      alert('Erro ao excluir membro: ' + res.error);
    }
  };

  const filteredMembers = members.filter(m => 
    (m.full_name?.toLowerCase().includes(search.toLowerCase()) || '') ||
    m.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      
      {toast && (
        <div className="fixed top-4 right-4 bg-gray-900 text-white px-4 py-3 rounded-lg shadow-xl flex items-center gap-3 z-50 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-5 h-5 text-green-400" />
          <p className="font-medium">{toast}</p>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
            <Link href="/admin/configuracoes" className="hover:text-primary transition-colors flex items-center">
              <ChevronLeft className="w-4 h-4 mr-1" /> Configurações
            </Link>
            <span>/</span>
            <span className="text-gray-900 font-medium">Equipe & Acessos</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-primary" />
            Gestão de Equipe Interna
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Convide administradores, moderadores e defina seus níveis de acesso à plataforma.
          </p>
        </div>

        <button
          onClick={openInviteModal}
          className="bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus className="w-5 h-5" />
          Convidar Membro
        </button>
      </div>

      {/* Tabela e Filtros */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <div className="relative w-full max-w-md">
            <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input 
              type="text" 
              placeholder="Buscar por nome ou e-mail..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-gray-500">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-primary" />
            Carregando equipe...
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="py-12 text-center text-gray-500">
            Nenhum membro encontrado.
          </div>
        ) : (
          <>
          {/* Cards — mobile/tablet (a tabela não reflow, só corta colunas
              fora da tela; abaixo de md mostra cada membro como card). */}
          <div className="md:hidden divide-y divide-gray-50">
            {filteredMembers.map(member => (
              <div key={`card-${member.id}`} className="p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0">
                    {member.full_name ? member.full_name.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-900 truncate">{member.full_name || 'Sem nome'}</p>
                    <p className="text-xs text-gray-500">ID: {member.id.substring(0, 8)}...</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-gray-600 text-sm">
                  <Mail className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className="truncate">{member.email}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {member.mktplace_feira_roles ? (
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
                      style={{ backgroundColor: `${member.mktplace_feira_roles.color}20`, color: member.mktplace_feira_roles.color }}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      {member.mktplace_feira_roles.name}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                      <Shield className="w-3.5 h-3.5" />
                      Admin (Sem Perfil Específico)
                    </span>
                  )}
                  <span className="text-xs text-gray-500">
                    Cadastrado em {new Date(member.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>

                <div className="flex items-center gap-1 pt-1">
                  <button
                    onClick={() => handleResetPassword(member)}
                    className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                    title="Gerar Nova Senha Temporária"
                  >
                    <KeyRound className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => openEditModal(member)}
                    className="p-2 text-gray-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                    title="Alterar Categoria"
                  >
                    <Edit2 className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => handleDelete(member.id)}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    title="Excluir Membro"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-gray-50/50 border-b border-gray-100 text-sm font-semibold text-gray-600">
                <th className="py-4 px-6">Usuário</th>
                <th className="py-4 px-6">E-mail</th>
                <th className="py-4 px-6">Categoria / Perfil</th>
                <th className="py-4 px-6">Cadastrado em</th>
                <th className="py-4 px-6 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredMembers.map(member => (
                  <tr key={member.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                          {member.full_name ? member.full_name.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{member.full_name || 'Sem nome'}</p>
                          <p className="text-xs text-gray-500">ID: {member.id.substring(0, 8)}...</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-2 text-gray-600 text-sm">
                        <Mail className="w-4 h-4 text-gray-400" />
                        {member.email}
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      {member.mktplace_feira_roles ? (
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
                          style={{ backgroundColor: `${member.mktplace_feira_roles.color}20`, color: member.mktplace_feira_roles.color }}
                        >
                          <Shield className="w-3.5 h-3.5" />
                          {member.mktplace_feira_roles.name}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                          <Shield className="w-3.5 h-3.5" />
                          Admin (Sem Perfil Específico)
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6 text-sm text-gray-500">
                      {new Date(member.created_at).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      <button
                        onClick={() => handleResetPassword(member)}
                        className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Gerar Nova Senha Temporária"
                      >
                        <KeyRound className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => openEditModal(member)}
                        className="p-2 text-gray-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                        title="Alterar Categoria"
                      >
                        <Edit2 className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => handleDelete(member.id)}
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Excluir Membro"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          </div>
          </>
        )}
      </div>

      {/* Modal Convidar */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black/60 z-[999] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-[95%] md:w-[450px] flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-xl">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Mail className="w-5 h-5 text-primary" /> {inviteSuccess ? 'Acesso Criado' : 'Convidar Membro'}
              </h2>
              <button onClick={closeInviteModal} className="text-gray-400 hover:text-gray-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            {inviteSuccess ? (
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="flex items-start gap-3 bg-green-50 border border-green-100 rounded-lg p-4">
                  <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
                  <p className="text-sm text-green-800">
                    Acesso criado! Copie a senha temporária abaixo e repasse ao novo membro por um canal seguro
                    (ela não ficará visível novamente). No primeiro login, ele será obrigado a trocá-la.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">E-mail</label>
                  <p className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-800">{inviteSuccess.email}</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Senha Temporária</label>
                  <div className="flex items-center gap-2">
                    <p className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-mono text-gray-800 tracking-wide">
                      {inviteSuccess.tempPassword}
                    </p>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(inviteSuccess.tempPassword)}
                      className="p-2.5 border border-gray-200 rounded-lg text-gray-500 hover:text-primary hover:bg-gray-50 transition-colors"
                      title="Copiar senha"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="pt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={closeInviteModal}
                    className="px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary-dark rounded-lg transition-colors"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleInvite} className="p-6 space-y-4 overflow-y-auto">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nome Completo</label>
                  <input
                    type="text"
                    value={inviteName}
                    onChange={e => setInviteName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    placeholder="Ex: João da Silva"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">E-mail <span className="text-red-500">*</span></label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={e => setInviteEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    placeholder="email@exemplo.com"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Categoria (Perfil de Acesso) <span className="text-red-500">*</span></label>
                  <select
                    required
                    value={inviteRoleId}
                    onChange={e => setInviteRoleId(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                  >
                    <option value="" disabled>Selecione um cargo...</option>
                    {roles.map(role => (
                      <option key={role.id} value={role.id}>{role.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Senha Temporária <span className="text-red-500">*</span></label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showInviteTempPassword ? 'text' : 'password'}
                        required
                        value={inviteTempPassword}
                        onChange={e => setInviteTempPassword(e.target.value)}
                        className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowInviteTempPassword(v => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showInviteTempPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInviteTempPassword(generateTempPassword())}
                      className="p-2.5 border border-gray-200 rounded-lg text-gray-500 hover:text-primary hover:bg-gray-50 transition-colors shrink-0"
                      title="Gerar nova senha"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    Uma senha já foi gerada automaticamente. O usuário entra com e-mail + esta senha e é obrigado a
                    trocá-la no primeiro login.
                  </p>
                </div>

                <div className="pt-4 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={closeInviteModal}
                    className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading || !inviteEmail || !inviteRoleId || !inviteTempPassword}
                    className="px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary-dark rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Criar Acesso
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Nova Senha Temporária (resultado) */}
      {resetPasswordResult && (
        <div className="fixed inset-0 bg-black/60 z-[999] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-[95%] md:w-[450px] flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-xl">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-primary" /> Nova Senha Temporária
              </h2>
              <button onClick={() => setResetPasswordResult(null)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3 bg-green-50 border border-green-100 rounded-lg p-4">
                <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
                <p className="text-sm text-green-800">
                  Copie a senha abaixo e repasse a <strong>{resetPasswordResult.email}</strong> por um canal seguro.
                  A senha anterior deixou de funcionar e esta é obrigatória de trocar no próximo login.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Senha Temporária</label>
                <div className="flex items-center gap-2">
                  <p className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-mono text-gray-800 tracking-wide">
                    {resetPasswordResult.tempPassword}
                  </p>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(resetPasswordResult.tempPassword)}
                    className="p-2.5 border border-gray-200 rounded-lg text-gray-500 hover:text-primary hover:bg-gray-50 transition-colors"
                    title="Copiar senha"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setResetPasswordResult(null)}
                  className="px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary-dark rounded-lg transition-colors"
                >
                  Concluir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Alterar Categoria */}
      {showEditModal && selectedMember && (
        <div className="fixed inset-0 bg-black/60 z-[999] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-[95%] md:w-[450px] flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-xl">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Shield className="w-5 h-5 text-primary" /> Alterar Categoria
              </h2>
              <button onClick={() => setShowEditModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleEditRole} className="p-6 space-y-4">
              <div className="bg-gray-50 p-4 rounded-lg mb-4">
                <p className="font-medium text-gray-900">{selectedMember.full_name || 'Sem nome'}</p>
                <p className="text-sm text-gray-500">{selectedMember.email}</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nova Categoria</label>
                <select 
                  required
                  value={editRoleId}
                  onChange={e => setEditRoleId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                >
                  <option value="" disabled>Selecione um cargo...</option>
                  {roles.map(role => (
                    <option key={role.id} value={role.id}>{role.name}</option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-2">
                  As permissões serão atualizadas imediatamente após salvar.
                </p>
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button 
                  type="button" 
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  disabled={actionLoading || !editRoleId || editRoleId === selectedMember.role_id}
                  className="px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary-dark rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Salvar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
