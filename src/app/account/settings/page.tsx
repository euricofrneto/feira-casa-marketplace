'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { User, Lock, Bell, Trash2, Check, Loader2, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';
import { validateCPF } from '@/lib/validations';

export default function SettingsPage() {
  const router = useRouter();
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  // Profile
  const [profile, setProfile] = useState({ full_name: '', email: '', phone: '', cpf: '' });
  const [phoneWarning, setPhoneWarning] = useState('');

  // Password
  const [passwords, setPasswords] = useState({ current: '', new: '', confirm: '' });
  const [showPwd, setShowPwd] = useState(false);

  // Notifications (local preference only for now)
  const [notifs, setNotifs] = useState({ orders: true, promotions: false, news: false });

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.push('/logincliente'); return; }
      setUserId(session.user.id);
      const { data } = await supabase.from(getTableName('userb2c')).select('*').eq('id', session.user.id).single();
      if (data) setProfile({ full_name: data.full_name || '', email: data.email || '', phone: data.phone || '', cpf: data.cpf || '' });
      setLoading(false);
    })();
  }, [router]);

  const feedback = (msg: string, isError = false) => {
    if (isError) setError(msg); else setSuccess(msg);
    setTimeout(() => { setError(''); setSuccess(''); }, 4000);
  };

  function maskCpf(value: string) {
    return value.replace(/\D/g, '').slice(0, 11)
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2');
  }

  async function saveProfile() {
    // CPF é obrigatório: a nota fiscal de cada compra é emitida com ele.
    if (!validateCPF(profile.cpf)) {
      feedback(profile.cpf.trim() ? 'CPF inválido. Confira os 11 dígitos.' : 'O CPF é obrigatório para emissão de nota fiscal.', true);
      return;
    }
    setSaving('profile');
    const { error: e } = await supabase.from(getTableName('userb2c')).update({
      full_name: profile.full_name, phone: profile.phone, cpf: profile.cpf,
    }).eq('id', userId);
    setSaving(null);
    feedback(e ? e.message : 'Perfil atualizado com sucesso!', !!e);
  }

  async function savePassword() {
    if (passwords.new !== passwords.confirm) { feedback('As senhas não coincidem.', true); return; }
    if (passwords.new.length < 6) { feedback('A senha deve ter pelo menos 6 caracteres.', true); return; }
    setSaving('password');
    const { error: e } = await supabase.auth.updateUser({ password: passwords.new });
    setSaving(null);
    if (e) { feedback(e.message, true); return; }
    setPasswords({ current: '', new: '', confirm: '' });
    feedback('Senha alterada com sucesso!');
  }

  async function deleteAccount() {
    if (!confirm('⚠️ Tem certeza? Esta ação é irreversível e apagará todos os seus dados.')) return;
    if (!confirm('Confirme novamente: deseja excluir sua conta permanentemente?')) return;
    await supabase.from(getTableName('userb2c')).delete().eq('id', userId);
    await supabase.auth.signOut();
    router.push('/');
  }

  const inputStyle = { width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1.5px solid #e0e0d8', fontSize: '14px', outline: 'none', boxSizing: 'border-box' as const };
  const labelStyle = { fontSize: '11px', fontWeight: '700' as const, textTransform: 'uppercase' as const, letterSpacing: '0.1em', marginBottom: '6px', display: 'block', color: '#555' };
  const btnPrimary = { padding: '12px 28px', background: '#0e6b17', color: 'white', borderRadius: '12px', border: 'none', fontWeight: '700' as const, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' };

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}><Loader2 size={32} className="animate-spin" style={{ color: '#0e6b17' }} /></div>;

  return (
    <>
      <div className="content-card" style={{ padding: '0', boxShadow: 'none', background: 'transparent' }}>
        <h1 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '32px', marginBottom: '4px' }}>Configurações</h1>
        <p style={{ color: 'var(--on-surface-variant)' }}>Gerencie suas informações pessoais e preferências.</p>
      </div>

      {success && <div style={{ marginBottom: '16px', padding: '14px 18px', background: '#dcfce7', color: '#15803d', borderRadius: '12px', fontWeight: '600', fontSize: '14px' }}>✓ {success}</div>}
      {error   && <div style={{ marginBottom: '16px', padding: '14px 18px', background: '#fee2e2', color: '#dc2626', borderRadius: '12px', fontWeight: '600', fontSize: '14px' }}>✕ {error}</div>}

      {/* Dados pessoais */}
      <div className="content-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <div style={{ width: '40px', height: '40px', background: '#dcfce7', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <User size={20} style={{ color: '#15803d' }} />
          </div>
          <h2 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '18px' }}>Dados Pessoais</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>Nome completo</label>
            <input value={profile.full_name} onChange={e => setProfile({ ...profile, full_name: e.target.value })} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>E-mail</label>
            <input value={profile.email} style={{ ...inputStyle, background: '#f8f8f5', color: '#999', cursor: 'not-allowed' }} disabled title="E-mail não pode ser alterado" />
          </div>
          <div>
            <label style={labelStyle}>WhatsApp / Telefone</label>
            <input value={profile.phone} onChange={e => {
              const v = e.target.value;
              const digits = v.replace(/\D/g, '');
              setPhoneWarning(digits.startsWith('55') && digits.length > 11 ? 'Retire o 55 do início — só DDD + número' : '');
              setProfile({ ...profile, phone: v });
            }} style={inputStyle} placeholder="DDD + número (ex: 11 99999-9999)" />
            {phoneWarning && <p style={{ fontSize: '12px', color: '#d97706', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>⚠ {phoneWarning}</p>}
          </div>
          <div>
            <label style={labelStyle}>CPF (obrigatório para nota fiscal)</label>
            <input value={profile.cpf} onChange={e => setProfile({ ...profile, cpf: maskCpf(e.target.value) })} style={inputStyle} placeholder="000.000.000-00" inputMode="numeric" />
          </div>
        </div>
        <button onClick={saveProfile} disabled={saving === 'profile'} style={btnPrimary}>
          {saving === 'profile' ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
          Salvar Alterações
        </button>
      </div>

      {/* Segurança */}
      <div className="content-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <div style={{ width: '40px', height: '40px', background: '#fef3c7', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Lock size={20} style={{ color: '#d97706' }} />
          </div>
          <h2 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '18px' }}>Segurança</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
          <div style={{ gridColumn: '1 / -1', position: 'relative' }}>
            <label style={labelStyle}>Nova Senha</label>
            <input type={showPwd ? 'text' : 'password'} value={passwords.new} onChange={e => setPasswords({ ...passwords, new: e.target.value })} style={{ ...inputStyle, paddingRight: '44px' }} placeholder="Mínimo 6 caracteres" />
            <button type="button" onClick={() => setShowPwd(v => !v)} style={{ position: 'absolute', right: '12px', top: '34px', background: 'none', border: 'none', cursor: 'pointer', color: '#999' }}>
              {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>Confirmar Nova Senha</label>
            <input type="password" value={passwords.confirm} onChange={e => setPasswords({ ...passwords, confirm: e.target.value })} style={inputStyle} placeholder="Repita a nova senha" />
          </div>
        </div>
        <button onClick={savePassword} disabled={saving === 'password' || !passwords.new} style={btnPrimary}>
          {saving === 'password' ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
          Alterar Senha
        </button>
      </div>

      {/* Notificações */}
      <div className="content-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <div style={{ width: '40px', height: '40px', background: '#ede9fe', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Bell size={20} style={{ color: '#7c3aed' }} />
          </div>
          <h2 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '18px' }}>Notificações</h2>
        </div>
        {[
          { key: 'orders', label: 'Atualizações de pedidos', desc: 'Confirmação, saída para entrega e entregue' },
          { key: 'promotions', label: 'Promoções e ofertas', desc: 'Descontos exclusivos da Feira.Casa' },
          { key: 'news', label: 'Novidades e feiras', desc: 'Novos produtos e feiras na sua região' },
        ].map(({ key, label, desc }) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 0', borderBottom: '1px solid #f0f0ec' }}>
            <div>
              <p style={{ fontWeight: '600', fontSize: '15px', marginBottom: '2px' }}>{label}</p>
              <p style={{ fontSize: '13px', color: '#999' }}>{desc}</p>
            </div>
            <div
              onClick={() => setNotifs(prev => ({ ...prev, [key]: !prev[key as keyof typeof notifs] }))}
              style={{ width: '48px', height: '26px', borderRadius: '100px', background: notifs[key as keyof typeof notifs] ? '#0e6b17' : '#d1d5db', cursor: 'pointer', position: 'relative', transition: 'background 0.2s', flexShrink: 0 }}
            >
              <div style={{ position: 'absolute', top: '3px', left: notifs[key as keyof typeof notifs] ? '25px' : '3px', width: '20px', height: '20px', background: 'white', borderRadius: '50%', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.2s' }} />
            </div>
          </div>
        ))}
      </div>

      {/* Zona de perigo */}
      <div className="content-card" style={{ border: '1.5px solid #fee2e2' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          <div style={{ width: '40px', height: '40px', background: '#fee2e2', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <AlertTriangle size={20} style={{ color: '#dc2626' }} />
          </div>
          <h2 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '18px', color: '#dc2626' }}>Zona de Perigo</h2>
        </div>
        <p style={{ fontSize: '14px', color: '#666', marginBottom: '20px' }}>
          A exclusão de conta é permanente e remove todos os seus dados, pedidos e endereços.
        </p>
        <button onClick={deleteAccount} style={{ padding: '12px 24px', background: '#fee2e2', color: '#dc2626', borderRadius: '12px', border: '1.5px solid #fecaca', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <Trash2 size={16} /> Excluir Minha Conta
        </button>
      </div>
    </>
  );
}
