'use client';

import React, { useState, useEffect } from 'react';
import {
  Globe, Bot, BarChart3, Save, Loader2, CheckCircle, ExternalLink,
  FileText, Rss, AlertCircle, ShieldCheck, Type,
} from 'lucide-react';
import Link from 'next/link';
import { getAdminSettingAction, saveAdminSettingAction } from '@/actions/admin_settings';

const KEY = 'seo_config';

interface SeoConfig {
  site_name: string;
  meta_title: string;
  meta_description: string;
  og_image_url: string;
  twitter_handle: string;
  search_console_verification: string;
  robots_rules: string;
  llms_txt_content: string;
}

const DEFAULT_ROBOTS = `User-agent: *
Allow: /
Disallow: /admin/
Disallow: /portal/
Sitemap: ${typeof window !== 'undefined' ? window.location.origin : 'https://feira.casa'}/sitemap.xml`;

const DEFAULT_LLMS = `# Feira.Casa

> Feira.Casa é um marketplace digital que conecta feirantes e produtores regionais diretamente ao consumidor final, levando o frescor e a diversidade das feiras livres ao mundo digital.

## Produtos e categorias

- Hortifrúti (frutas, legumes, verduras)
- Produtos coloniais e artesanais
- Laticínios e ovos caipiras
- Panificação e confeitaria artesanal
- Carnes e embutidos artesanais

## Como funciona

1. Compradores navegam pelo catálogo de feirantes e produtos
2. Adicionam ao carrinho e escolhem forma de entrega
3. Feirantes recebem notificação e preparam o pedido`;

export default function AdminSeoPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [cfg, setCfg] = useState<SeoConfig>({
    site_name: 'Feira.Casa',
    meta_title: 'Feira Livre Digital - O frescor da feira na sua casa',
    meta_description: 'Conectando você aos melhores produtores regionais com a conveniência do digital. Compre direto do feirante.',
    og_image_url: '',
    twitter_handle: '',
    search_console_verification: '',
    robots_rules: DEFAULT_ROBOTS,
    llms_txt_content: DEFAULT_LLMS,
  });

  useEffect(() => {
    getAdminSettingAction(KEY).then((res) => {
      const v = res.value as Partial<SeoConfig> | null;
      if (v) setCfg((prev) => ({ ...prev, ...v }));
      setLoading(false);
    });
  }, []);

  const save = async () => {
    setSaving(true);
    await saveAdminSettingAction(KEY, cfg);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-60">
        <Loader2 size={28} className="animate-spin text-green-700" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h1 className="text-3xl font-black text-gray-900 tracking-tight">SEO & Busca de IA</h1>
        <p className="text-gray-500 mt-1 font-medium">Configure metadados, sitemap, robots.txt e indexação por motores de busca e assistentes de IA.</p>
      </div>

      {/* Meta Título & Descrição */}
      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 flex items-center justify-center">
            <Type size={18} className="text-indigo-600" />
          </div>
          <div>
            <h2 className="font-bold text-gray-900 text-sm">Meta Título & Descrição</h2>
            <p className="text-xs text-gray-400">Aparece nos resultados do Google como título e descrição do site.</p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1.5">Meta Title (padrão do site)</label>
          <input
            value={cfg.meta_title}
            onChange={(e) => setCfg((p) => ({ ...p, meta_title: e.target.value }))}
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30"
            placeholder="Feira Livre Digital - O frescor da feira na sua casa"
            maxLength={70}
          />
          <p className="text-xs text-gray-400 mt-1">{cfg.meta_title.length}/70 caracteres recomendados pelo Google</p>
        </div>

        <div>
          <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1.5">Meta Description</label>
          <textarea
            rows={3}
            value={cfg.meta_description}
            onChange={(e) => setCfg((p) => ({ ...p, meta_description: e.target.value }))}
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30 resize-none"
            placeholder="Conectando você aos melhores produtores regionais com a conveniência do digital."
            maxLength={160}
          />
          <p className="text-xs text-gray-400 mt-1">{cfg.meta_description.length}/160 caracteres</p>
        </div>
      </section>

      {/* Open Graph & Metadados */}
      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
            <Globe size={18} className="text-blue-600" />
          </div>
          <div>
            <h2 className="font-bold text-gray-900 text-sm">Open Graph & Redes Sociais</h2>
            <p className="text-xs text-gray-400">Aparece ao compartilhar o site no WhatsApp, Facebook, etc.</p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1.5">Nome do Site</label>
          <input
            value={cfg.site_name}
            onChange={(e) => setCfg((p) => ({ ...p, site_name: e.target.value }))}
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30"
            placeholder="Feira.Casa"
          />
        </div>

        <div>
          <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1.5">URL da Imagem OG (1200×630px)</label>
          <input
            value={cfg.og_image_url}
            onChange={(e) => setCfg((p) => ({ ...p, og_image_url: e.target.value }))}
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-medium font-mono outline-none focus:ring-2 focus:ring-green-700/30"
            placeholder="https://feira.casa/og-image.jpg"
          />
          <p className="text-xs text-gray-400 mt-1">Recomendado: 1200×630px. Exibida ao compartilhar qualquer página do site no WhatsApp e redes sociais.</p>
        </div>

        <div>
          <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1.5">Handle do Twitter/X</label>
          <input
            value={cfg.twitter_handle}
            onChange={(e) => setCfg((p) => ({ ...p, twitter_handle: e.target.value }))}
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30"
            placeholder="@feiracasa"
          />
        </div>
      </section>

      {/* Google Search Console */}
      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center">
            <ShieldCheck size={18} className="text-teal-600" />
          </div>
          <div>
            <h2 className="font-bold text-gray-900 text-sm">Google Search Console</h2>
            <p className="text-xs text-gray-400">Cole o código de verificação para indexar o site no Google.</p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1.5">Código de Verificação</label>
          <input
            value={cfg.search_console_verification}
            onChange={(e) => setCfg((p) => ({ ...p, search_console_verification: e.target.value }))}
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-mono outline-none focus:ring-2 focus:ring-green-700/30"
            placeholder="google-site-verification=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
          />
          <p className="text-xs text-gray-400 mt-1">
            No Search Console: Propriedade → Verificar → Tag HTML → copie o conteúdo do atributo <code className="bg-gray-100 px-1 rounded">content</code>.
          </p>
        </div>
      </section>

      {/* robots.txt */}
      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center">
              <FileText size={18} className="text-orange-600" />
            </div>
            <div>
              <h2 className="font-bold text-gray-900 text-sm">robots.txt</h2>
              <p className="text-xs text-gray-400">Controla quais páginas o Google e outros buscadores podem indexar.</p>
            </div>
          </div>
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:underline"
          >
            Ver arquivo <ExternalLink size={12} />
          </a>
        </div>

        <textarea
          rows={8}
          value={cfg.robots_rules}
          onChange={(e) => setCfg((p) => ({ ...p, robots_rules: e.target.value }))}
          className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-mono outline-none focus:ring-2 focus:ring-green-700/30 resize-y"
        />
        <p className="text-xs text-gray-400 flex items-center gap-1.5">
          <AlertCircle size={12} className="shrink-0" />
          O arquivo <code className="bg-gray-100 px-1 py-0.5 rounded">/robots.txt</code> é gerado automaticamente a partir dessas regras.
        </p>
      </section>

      {/* Sitemap */}
      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-green-50 flex items-center justify-center">
              <Rss size={18} className="text-green-700" />
            </div>
            <div>
              <h2 className="font-bold text-gray-900 text-sm">Sitemap XML</h2>
              <p className="text-xs text-gray-400">Gerado automaticamente com todos os produtos, feirantes e feiras públicas.</p>
            </div>
          </div>
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:underline"
          >
            Ver sitemap <ExternalLink size={12} />
          </a>
        </div>
        <div className="mt-4 bg-gray-50 rounded-xl px-4 py-3 text-xs font-medium text-gray-500">
          Inclui: páginas estáticas (/, /feirantes, /feiras) + todas as páginas públicas de produtos, feirantes e feiras com <code>is_active = true</code>.
        </div>
      </section>

      {/* llms.txt — Busca de IA */}
      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-50 flex items-center justify-center">
              <Bot size={18} className="text-purple-600" />
            </div>
            <div>
              <h2 className="font-bold text-gray-900 text-sm">llms.txt — Busca de IA</h2>
              <p className="text-xs text-gray-400">Indexação por ChatGPT, Perplexity, Claude e outros assistentes de IA.</p>
            </div>
          </div>
          <a
            href="/llms.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:underline"
          >
            Ver arquivo <ExternalLink size={12} />
          </a>
        </div>

        <div className="bg-purple-50 rounded-xl px-4 py-3 text-xs text-purple-700 font-medium">
          O <strong>llms.txt</strong> é um padrão emergente que instrui crawlers de IA sobre o que é o seu site — similar ao robots.txt, mas voltado para grandes modelos de linguagem. Permite que o ChatGPT, Perplexity e outros citem e refiram o seu site corretamente em respostas.
        </div>

        <textarea
          rows={12}
          value={cfg.llms_txt_content}
          onChange={(e) => setCfg((p) => ({ ...p, llms_txt_content: e.target.value }))}
          className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-mono outline-none focus:ring-2 focus:ring-green-700/30 resize-y"
          placeholder="# Nome do Site&#10;&#10;> Descrição breve..."
        />
      </section>

      {/* Rastreamento — atalho */}
      <section className="bg-gradient-to-br from-green-50 to-emerald-50 border border-green-100 rounded-2xl p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-sm">
            <BarChart3 size={18} className="text-green-700" />
          </div>
          <div>
            <h2 className="font-bold text-gray-900 text-sm">GA4 & Meta Pixel</h2>
            <p className="text-xs text-gray-500">Rastreamento de analytics e conversão já configurados no módulo BIM.</p>
          </div>
        </div>
        <Link
          href="/admin/bim/configuracoes"
          className="flex items-center gap-2 px-4 py-2.5 bg-green-700 text-white rounded-xl text-sm font-bold hover:bg-green-800 transition-colors shrink-0"
        >
          Configurar <ExternalLink size={14} />
        </Link>
      </section>

      {/* Save */}
      <div className="flex justify-end">
        <button
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-3 bg-gray-900 text-white rounded-xl font-bold text-sm hover:bg-black transition-all disabled:opacity-60"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : saved ? <CheckCircle size={16} className="text-green-400" /> : <Save size={16} />}
          {saved ? 'Salvo!' : saving ? 'Salvando...' : 'Salvar configurações'}
        </button>
      </div>
    </div>
  );
}
