'use client';

import React, { useState, useEffect } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { useI18n } from '@/lib/i18n/client';
import { locales, localeNames, Locale } from '@/lib/i18n/settings';
import { Globe, Loader2 } from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';

export default function ProfilePage() {
  const { locale, setLocale, dictionary } = useI18n();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        setLoading(false);
        return;
      }
      const user = data.session.user;
      
      const role = localStorage.getItem('user_role');
      let tableName = '';
      if (role === 'admin') {
         tableName = 'admins';
      } else if (role === 'feirante') {
         tableName = 'partners';
      } else {
         tableName = 'userb2c';
      }

      let { data: prof } = await supabase
        .from(getTableName(tableName))
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (!prof) {
         const { data: fallbackProf } = await supabase
           .from(getTableName('profiles'))
           .select('*')
           .eq('id', user.id)
           .maybeSingle();
         if (fallbackProf) {
            prof = fallbackProf;
         }
      }

      if (prof) {
        setProfile({
          ...prof,
          email: prof.email || user.email,
          cpf: prof.cpf || prof.document || '***.***.***-**'
        });
      } else {
        setProfile({
          full_name: user.user_metadata?.full_name || 'Usuário',
          email: user.email,
          phone: user.user_metadata?.phone || '',
          cpf: '***.***.***-**'
        });
      }
      setLoading(false);
    });
  }, []);

  return (
    <>
      <div className="content-card">
              <div className="card-header">
                <h2>{dictionary.common.profile}</h2>
                <button className="edit-btn">{dictionary.common.edit}</button>
              </div>

              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="animate-spin text-[var(--leaf-green)]" size={32} />
                </div>
              ) : (
              <div className="info-grid">
                <div className="info-item">
                  <label>Nome Completo</label>
                  <p>{profile?.full_name || profile?.name || '---'}</p>
                </div>
                <div className="info-item">
                  <label>E-mail</label>
                  <p>{profile?.email || '---'}</p>
                </div>
                <div className="info-item">
                  <label>Telefone</label>
                  <p>{profile?.phone || '---'}</p>
                </div>
                <div className="info-item">
                  <label>CPF/Documento</label>
                  <p>{profile?.cpf || '---'}</p>
                </div>
              </div>
              )}
            </div>

            <div className="content-card">
              <div className="card-header">
                <h2>{dictionary.common.settings}</h2>
              </div>
              
              <div className="settings-section">
                <div className="settings-item">
                  <div className="settings-info">
                    <div className="icon-bg">
                      <Globe size={20} />
                    </div>
                    <div>
                      <strong>{dictionary.common.language}</strong>
                      <span>Selecione o idioma de preferência para a plataforma</span>
                    </div>
                  </div>
                  
                  <select 
                    value={locale}
                    onChange={(e) => setLocale(e.target.value as Locale)}
                    className="lang-select"
                  >
                    {locales.map((l) => (
                      <option key={l} value={l}>
                        {localeNames[l]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="content-card">
              <div className="card-header">
                <h2>Segurança</h2>
              </div>
              <div className="security-item">
                <div className="sec-info">
                  <strong>Senha</strong>
                  <span>Atualizada há 3 meses</span>
                </div>
                <button className="outline-btn">Alterar Senha</button>
              </div>
            </div>

      <style jsx>{`
        .content-card { background: white; padding: 32px; border-radius: 32px; box-shadow: var(--shadow-sm); margin-bottom: 32px;}
        .content-card:last-child { margin-bottom: 0; }
        .card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; }
        .card-header h2 { font-size: 20px; }
        
        .edit-btn { background: #eef7f2; color: var(--leaf-green); border: none; padding: 8px 20px; border-radius: 100px; font-weight: 700; cursor: pointer; }
        
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
        .info-item label { display: block; font-size: 12px; color: #888; text-transform: uppercase; margin-bottom: 8px; font-weight: 700; }
        .info-item p { font-size: 16px; font-weight: 600; color: var(--text-main); }

        .settings-section { display: flex; flex-direction: column; gap: 24px; }
        /* flex-wrap (não media query) garante que nunca vaze pra fora da tela:
           se não couber lado a lado, o select cai pra linha de baixo sozinho
           (flex-basis 100%), independente de qualquer detecção de viewport. */
        .settings-item { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px; padding: 24px; background: #f9f9f9; border-radius: 24px; border: 1px solid #f0f0f0; }
        .settings-info { display: flex; align-items: center; gap: 20px; flex: 1 1 220px; min-width: 0; }
        .icon-bg { width: 48px; height: 48px; flex-shrink: 0; background: white; border-radius: 16px; display: flex; align-items: center; justify-content: center; color: var(--leaf-green); box-shadow: var(--shadow-sm); }
        .settings-info strong { display: block; font-size: 16px; margin-bottom: 2px; }
        .settings-info span { font-size: 13px; color: #888; }

        .lang-select {
          background: white; border: 1px solid #ddd; padding: 12px 20px; border-radius: 14px;
          font-weight: 700; font-size: 14px; outline: none; cursor: pointer; transition: all 0.2s;
          flex: 1 1 200px; max-width: 100%;
        }
        .lang-select:focus { border-color: var(--leaf-green); box-shadow: 0 0 0 4px rgba(74, 161, 93, 0.1); }

        .security-item { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; padding: 20px; background: #f9f9f9; border-radius: 16px; }
        .sec-info { flex: 1 1 160px; min-width: 0; }
        .sec-info strong { display: block; margin-bottom: 4px; }
        .sec-info span { font-size: 12px; color: #888; }
        .outline-btn { background: transparent; border: 1px solid #ddd; padding: 10px 24px; border-radius: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; flex: 1 1 auto; max-width: 100%; }

        @media (max-width: 640px) {
          .content-card { padding: 20px; border-radius: 24px; }
          .info-grid { grid-template-columns: 1fr; gap: 20px; }

          .settings-item { padding: 20px; }
          .lang-select { flex-basis: 100%; }
          .outline-btn { flex-basis: 100%; }
        }
      `}</style>
    </>
  );
}
