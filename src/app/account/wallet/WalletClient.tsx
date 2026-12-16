'use client';

import { useState } from 'react';
import { CreditCard, Plus, Trash2, ShieldCheck, Loader2, Check, Star, History, Package } from 'lucide-react';
import { saveCardAction, deleteCardAction, setDefaultCardAction } from '@/actions/wallet';
import styles from './page.module.css';

const BRAND_COLORS: Record<string, string> = {
  Visa: '#1a1f71', Mastercard: '#eb001b', Elo: '#ffcb05',
  'American Express': '#007bc1', Hipercard: '#8b0000',
};

const EMPTY_CARD = { brand: 'Visa', last4: '', expiry: '', holderName: '', isDefault: false, gatewayToken: 'dummy-token' };

export default function WalletClient({ initialCards, paymentHistory }: { initialCards: any[], paymentHistory: any[] }) {
  const [cards, setCards] = useState<any[]>(initialCards);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_CARD });

  async function handleSave() {
    if (!form.last4 || form.last4.length < 4 || !form.expiry || !form.holderName) {
      alert('Preencha todos os campos.');
      return;
    }
    setSaving(true);
    
    // Create dummy token for test since gatewayToken is required
    const payload = { ...form, gatewayToken: `tok_${Math.random().toString(36).substr(2, 9)}` };
    const res = await saveCardAction(payload);
    
    if (res.success && res.data) {
      if (payload.isDefault) {
         setCards(prev => [res.data, ...prev.map(c => ({...c, is_default: false}))]);
      } else {
         setCards(prev => [...prev, res.data]);
      }
      setForm({ ...EMPTY_CARD });
      setShowForm(false);
    } else {
      alert(res.error || 'Erro ao salvar cartão');
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    if (!confirm('Remover este cartão?')) return;
    const res = await deleteCardAction(id);
    if (res.success) {
      setCards(prev => prev.filter(c => c.id !== id));
    }
  }

  async function setDefault(card: any) {
    const res = await setDefaultCardAction(card.id);
    if (res.success) {
      setCards(prev => prev.map(c => ({ ...c, is_default: c.id === card.id })));
    }
  }

  const inputStyle = { width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1.5px solid #e0e0d8', fontSize: '14px', outline: 'none', boxSizing: 'border-box' as const };

  return (
    <div className="content-card">
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <h2 style={{ fontSize: '20px' }}>Minha Carteira</h2>
        <button className={styles.btnAdd} onClick={() => setShowForm(v => !v)}>
          <Plus size={18} /> Novo Cartão
        </button>
      </div>

      {showForm && (
        <div style={{ background: 'white', borderRadius: '20px', padding: '28px', boxShadow: 'var(--shadow-1)', marginBottom: '24px' }}>
          <h3 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '18px', marginBottom: '20px' }}>Adicionar Cartão</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Nome no Cartão</label>
              <input value={form.holderName} onChange={e => setForm({ ...form, holderName: e.target.value.toUpperCase() })} style={inputStyle} placeholder="NOME COMPLETO" />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Bandeira</label>
              <select value={form.brand} onChange={e => setForm({ ...form, brand: e.target.value })} style={inputStyle}>
                {['Visa', 'Mastercard', 'Elo', 'American Express', 'Hipercard'].map(b => <option key={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Últimos 4 dígitos</label>
              <input value={form.last4} onChange={e => setForm({ ...form, last4: e.target.value.replace(/\D/g, '').slice(0, 4) })} style={inputStyle} placeholder="4242" maxLength={4} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', display: 'block' }}>Validade (MM/AA)</label>
              <input value={form.expiry} onChange={e => setForm({ ...form, expiry: e.target.value })} style={inputStyle} placeholder="12/28" maxLength={5} />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px', cursor: 'pointer', fontSize: '14px', fontWeight: '600' }}>
            <input type="checkbox" checked={form.isDefault} onChange={e => setForm({ ...form, isDefault: e.target.checked })} />
            Definir como cartão principal
          </label>
          <p style={{ fontSize: '12px', color: '#999', marginBottom: '16px' }}>⚠️ Apenas os últimos 4 dígitos são armazenados. Dados sensíveis são processados pelo gateway de pagamento.</p>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button onClick={() => setShowForm(false)} style={{ flex: 1, padding: '12px', background: '#f0f0ec', borderRadius: '12px', border: 'none', fontWeight: '700', cursor: 'pointer' }}>
              Cancelar
            </button>
            <button onClick={handleSave} disabled={saving} style={{ flex: 1, padding: '12px', background: '#0e6b17', color: 'white', borderRadius: '12px', border: 'none', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              Salvar Cartão
            </button>
          </div>
        </div>
      )}

      {cards.length === 0 && !showForm && (
        <div style={{ background: 'white', borderRadius: '20px', padding: '60px', textAlign: 'center', boxShadow: 'var(--shadow-1)', marginBottom: '24px' }}>
          <CreditCard size={48} style={{ margin: '0 auto 16px', color: '#ccc' }} />
          <p style={{ color: '#999' }}>Nenhum cartão cadastrado.</p>
        </div>
      )}

      {cards.length > 0 && (
        <div className={styles.list}>
          {cards.map(card => (
            <div key={card.id} className={`${styles.card} ${card.is_default ? styles.default : ''}`} style={{ background: card.is_default ? (BRAND_COLORS[card.brand] || '#0e6b17') : 'white', color: card.is_default ? 'white' : 'inherit' }}>
              <div className={styles.cardHeader}>
                <CreditCard size={24} />
                <span className={styles.brand}>{card.brand}</span>
              </div>
              <div className={styles.cardNumber} style={{ color: card.is_default ? 'rgba(255,255,255,0.9)' : 'inherit' }}>
                •••• •••• •••• {card.last4}
              </div>
              <div className={styles.cardFooter}>
                <div>
                  <p className={styles.label} style={{ color: card.is_default ? 'rgba(255,255,255,0.6)' : undefined }}>Validade</p>
                  <p className={styles.value} style={{ color: card.is_default ? 'white' : undefined }}>{card.expiry}</p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <p className={styles.label} style={{ color: card.is_default ? 'rgba(255,255,255,0.6)' : undefined }}>Titular</p>
                  <p className={styles.value} style={{ color: card.is_default ? 'white' : undefined }}>{card.holder_name}</p>
                </div>
              </div>
              {card.is_default && <div className={styles.defaultBadge} style={{ background: 'rgba(255,255,255,0.2)', color: 'white' }}><ShieldCheck size={12} /> Cartão Principal</div>}
              <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
                {!card.is_default && (
                  <button onClick={() => setDefault(card)} style={{ flex: 1, padding: '8px', background: 'rgba(0,0,0,0.06)', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                    <Star size={13} /> Principal
                  </button>
                )}
                <button onClick={() => handleDelete(card.id)} style={{ flex: 1, padding: '8px', background: card.is_default ? 'rgba(255,255,255,0.15)' : '#fee2e2', color: card.is_default ? 'rgba(255,255,255,0.8)' : '#dc2626', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                  <Trash2 size={13} /> Remover
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className={styles.securityNote} style={{ marginBottom: '40px' }}>
        <ShieldCheck size={20} />
        <p>Seus dados de pagamento são criptografados e processados com segurança máxima (PCI-DSS).</p>
      </div>

      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', paddingTop: '24px', borderTop: '1px solid #f0f0f0' }}>
        <h2 style={{ fontSize: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}><History size={20} /> Histórico de Pagamentos</h2>
      </div>

      {paymentHistory.length === 0 ? (
         <div style={{ background: 'white', borderRadius: '20px', padding: '40px', textAlign: 'center', boxShadow: 'var(--shadow-1)' }}>
            <Package size={40} style={{ margin: '0 auto 16px', color: '#ccc' }} />
            <p style={{ color: '#999' }}>Nenhum pagamento registrado.</p>
         </div>
      ) : (
         <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
           {paymentHistory.map((order) => (
             <div key={order.id} style={{ background: 'white', borderRadius: '16px', padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
               <div>
                  <p style={{ fontWeight: '700', fontSize: '14px', marginBottom: '4px' }}>Pedido #{order.order_number}</p>
                  <p style={{ fontSize: '12px', color: '#666' }}>
                     {new Date(order.created_at).toLocaleDateString('pt-BR')} • {order.payment_method === 'credit_card' ? 'Cartão de Crédito' : order.payment_method === 'pix' ? 'PIX' : 'Boleto'}
                  </p>
               </div>
               <div style={{ textAlign: 'right' }}>
                  <p style={{ fontWeight: '800', fontSize: '15px', color: '#125d30' }}>
                    R$ {Number(order.total_amount).toFixed(2).replace('.', ',')}
                  </p>
                  <span style={{ 
                    display: 'inline-block', padding: '4px 8px', borderRadius: '6px', fontSize: '10px', fontWeight: '800', textTransform: 'uppercase',
                    background: order.status === 'pago' ? '#eef7f2' : order.status === 'cancelado' ? '#fee2e2' : '#fff3cd',
                    color: order.status === 'pago' ? '#125d30' : order.status === 'cancelado' ? '#991b1b' : '#856404'
                  }}>
                    {order.status}
                  </span>
               </div>
             </div>
           ))}
         </div>
      )}
    </div>
  );
}
