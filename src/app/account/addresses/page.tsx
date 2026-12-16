'use client';

import { useState, useEffect } from 'react';
import { fetchCep, formatCep } from '@/lib/cep';
import { useRouter } from 'next/navigation';
import { MapPin, Plus, Trash2, Edit2, Loader2, Check, X } from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';
import styles from './page.module.css';

interface Address {
  id: string; user_id: string; label: string; street: string; number: string;
  complement: string; neighborhood: string; city: string; state: string;
  zip_code: string; is_default: boolean;
}

const EMPTY: Omit<Address, 'id' | 'user_id'> = {
  label: 'Casa', street: '', number: '', complement: '', neighborhood: '',
  city: '', state: '', zip_code: '', is_default: false,
};

export default function AddressesPage() {
  const router = useRouter();
  const [userId, setUserId] = useState('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Partial<Address> | null>(null);

  async function handleZipChange(raw: string) {
    const formatted = formatCep(raw);
    setEditing(prev => prev ? { ...prev, zip_code: formatted } : prev);
    const data = await fetchCep(formatted);
    if (data) {
      setEditing(prev => prev ? {
        ...prev,
        street: data.logradouro || prev.street,
        neighborhood: data.bairro || prev.neighborhood,
        city: data.localidade,
        state: data.uf,
      } : prev);
    }
  }

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.push('/logincliente'); return; }
      setUserId(session.user.id);
      await loadAddresses(session.user.id);
      setLoading(false);
    })();
  }, [router]);

  async function loadAddresses(uid: string) {
    const { data } = await supabase
      .from(getTableName('user_addresses'))
      .select('*').eq('user_id', uid).order('is_default', { ascending: false });
    setAddresses(data ?? []);
  }

  async function handleSave() {
    if (!editing) return;
    setSaving(true);
    const payload = { ...editing, user_id: userId };
    if (payload.id) {
      await supabase.from(getTableName('user_addresses')).update(payload).eq('id', payload.id);
    } else {
      await supabase.from(getTableName('user_addresses')).insert(payload);
    }
    if (payload.is_default) {
      await supabase.from(getTableName('user_addresses'))
        .update({ is_default: false }).eq('user_id', userId).neq('id', payload.id || '');
    }
    await loadAddresses(userId);
    setEditing(null);
    setSaving(false);
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este endereço?')) return;
    await supabase.from(getTableName('user_addresses')).delete().eq('id', id);
    setAddresses(prev => prev.filter(a => a.id !== id));
  }

  async function setDefault(addr: Address) {
    await supabase.from(getTableName('user_addresses')).update({ is_default: false }).eq('user_id', userId);
    await supabase.from(getTableName('user_addresses')).update({ is_default: true }).eq('id', addr.id);
    await loadAddresses(userId);
  }

  const inputStyle = { width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1.5px solid #e0e0d8', fontSize: '14px', outline: 'none', boxSizing: 'border-box' as const };

  return (
    <div className="content-card">
      <div className="card-header">
        <h2>Meus Endereços</h2>
        <button className={styles.btnAdd} onClick={() => setEditing({ ...EMPTY })}>
          <Plus size={18} /> Adicionar Novo
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
          <Loader2 size={32} className="animate-spin" style={{ color: '#0e6b17' }} />
        </div>
      ) : (
        <>
          {addresses.length === 0 && !editing && (
            <div style={{ background: 'white', borderRadius: '20px', padding: '60px', textAlign: 'center', boxShadow: 'var(--shadow-1)' }}>
              <MapPin size={48} style={{ margin: '0 auto 16px', color: '#ccc' }} />
              <p style={{ color: '#999' }}>Nenhum endereço cadastrado.</p>
            </div>
          )}

          <div className={styles.list}>
            {addresses.map(addr => (
              <div key={addr.id} className={`${styles.card} ${addr.is_default ? styles.default : ''}`}>
                <div className={styles.cardIcon}><MapPin size={24} /></div>
                <div className={styles.cardContent}>
                  <div className={styles.typeRow}>
                    <h3>{addr.label}</h3>
                    {addr.is_default && <span className={styles.badge}>Principal</span>}
                  </div>
                  <p>{addr.street}, {addr.number}{addr.complement ? ` - ${addr.complement}` : ''}</p>
                  <p>{addr.neighborhood} - {addr.city}/{addr.state} • {addr.zip_code}</p>
                  <div className={styles.actions}>
                    <button className={styles.btnEdit} onClick={() => setEditing({ ...addr })}>
                      <Edit2 size={16} /> Editar
                    </button>
                    {!addr.is_default && (
                      <>
                        <button className={styles.btnEdit} style={{ color: '#0e6b17' }} onClick={() => setDefault(addr)}>
                          <Check size={16} /> Tornar principal
                        </button>
                        <button className={styles.btnDelete} onClick={() => handleDelete(addr.id)}>
                          <Trash2 size={16} /> Excluir
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Form inline */}
          {editing && (
            <div style={{ background: 'white', borderRadius: '20px', padding: '28px', boxShadow: 'var(--shadow-1)', marginTop: '24px' }}>
              <h3 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '18px', marginBottom: '20px' }}>
                {editing.id ? 'Editar Endereço' : 'Novo Endereço'}
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Rótulo</label>
                  <select value={editing.label} onChange={e => setEditing({ ...editing, label: e.target.value })} style={{ ...inputStyle }}>
                    {['Casa', 'Trabalho', 'Outro'].map(l => <option key={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>CEP</label>
                  <input value={editing.zip_code || ''} onChange={e => handleZipChange(e.target.value)} style={inputStyle} placeholder="00000-000" maxLength={9} />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Rua / Avenida</label>
                  <input value={editing.street || ''} onChange={e => setEditing({ ...editing, street: e.target.value })} style={inputStyle} placeholder="Rua das Flores" />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Número</label>
                  <input value={editing.number || ''} onChange={e => setEditing({ ...editing, number: e.target.value })} style={inputStyle} placeholder="123" />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Complemento</label>
                  <input value={editing.complement || ''} onChange={e => setEditing({ ...editing, complement: e.target.value })} style={inputStyle} placeholder="Ap 42 (opcional)" />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Bairro</label>
                  <input value={editing.neighborhood || ''} onChange={e => setEditing({ ...editing, neighborhood: e.target.value })} style={inputStyle} placeholder="Vila Mariana" />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px' }}>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Cidade</label>
                    <input value={editing.city || ''} onChange={e => setEditing({ ...editing, city: e.target.value })} style={inputStyle} placeholder="São Paulo" />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>UF</label>
                    <input value={editing.state || ''} onChange={e => setEditing({ ...editing, state: e.target.value })} style={{ ...inputStyle, width: '64px' }} placeholder="SP" maxLength={2} />
                  </div>
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px', cursor: 'pointer', fontSize: '14px', fontWeight: '600' }}>
                <input type="checkbox" checked={!!editing.is_default} onChange={e => setEditing({ ...editing, is_default: e.target.checked })} />
                Definir como endereço principal
              </label>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button onClick={() => setEditing(null)} style={{ flex: 1, padding: '12px', background: '#f0f0ec', borderRadius: '12px', border: 'none', fontWeight: '700', cursor: 'pointer' }}>
                  <X size={16} style={{ display: 'inline', marginRight: '6px' }} /> Cancelar
                </button>
                <button onClick={handleSave} disabled={saving} style={{ flex: 1, padding: '12px', background: '#0e6b17', color: 'white', borderRadius: '12px', border: 'none', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  Salvar Endereço
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
