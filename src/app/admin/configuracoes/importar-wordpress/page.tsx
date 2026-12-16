'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, Database, Loader2, CheckCircle2, XCircle, Users, Package,
  RefreshCw, AlertTriangle, Download, UserCircle, Eye, EyeOff, Save,
} from 'lucide-react';
import {
  testWpConnectionAction,
  previewWpVendorsAction,
  importWpVendorsAction,
  previewWpProductsAction,
  importWpProductsAction,
  previewWpCustomersAction,
  importWpCustomersAction,
  getWpDbConfigAction,
  saveWpDbConfigAction,
  type WpVendorPreview,
  type WpProductPreview,
  type WpCustomerPreview,
} from '@/actions/wordpress_import';
import type { WpDbConfig } from '@/lib/wp_db';

const EMPTY_DB_CONFIG: WpDbConfig = { host: '', port: '3306', user: '', password: '', database: '' };

export default function ImportarWordpressPage() {
  const [dbConfig, setDbConfig] = useState<WpDbConfig>(EMPTY_DB_CONFIG);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [showDbPassword, setShowDbPassword] = useState(false);

  const [testing, setTesting] = useState(false);
  const [connStatus, setConnStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [connError, setConnError] = useState('');

  useEffect(() => {
    getWpDbConfigAction().then(res => {
      if (res.success && res.config) setDbConfig({ ...EMPTY_DB_CONFIG, ...res.config });
      setLoadingConfig(false);
    });
  }, []);

  const setDbField = (key: keyof WpDbConfig, value: string) => setDbConfig(c => ({ ...c, [key]: value }));

  const [vendors, setVendors] = useState<WpVendorPreview[]>([]);
  const [loadingVendors, setLoadingVendors] = useState(false);
  const [selectedVendors, setSelectedVendors] = useState<Set<number>>(new Set());
  const [importingVendors, setImportingVendors] = useState(false);
  const [vendorResult, setVendorResult] = useState<{ imported: number; skipped: number; errors: string[] } | null>(null);

  const [customers, setCustomers] = useState<WpCustomerPreview[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [selectedCustomers, setSelectedCustomers] = useState<Set<number>>(new Set());
  const [importingCustomers, setImportingCustomers] = useState(false);
  const [customerResult, setCustomerResult] = useState<{ imported: number; skipped: number; errors: string[] } | null>(null);

  const [products, setProducts] = useState<WpProductPreview[]>([]);
  const [productsTruncated, setProductsTruncated] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<Set<number>>(new Set());
  const [importingProducts, setImportingProducts] = useState(false);
  const [productResult, setProductResult] = useState<{ imported: number; skipped: number; errors: string[] } | null>(null);

  const handleSaveAndTest = async () => {
    setSavingConfig(true);
    setTesting(true);
    setConnStatus('idle');
    setConnError('');

    const saveRes = await saveWpDbConfigAction(dbConfig);
    setSavingConfig(false);
    if (!saveRes.success) {
      setConnStatus('err');
      setConnError(saveRes.error || 'Erro ao salvar credenciais.');
      setTesting(false);
      return;
    }

    const res = await testWpConnectionAction();
    setConnStatus(res.ok ? 'ok' : 'err');
    setConnError(res.error || '');
    setTesting(false);
  };

  const handleLoadVendors = async () => {
    setLoadingVendors(true);
    setVendorResult(null);
    const res = await previewWpVendorsAction();
    if (res.success && res.data) {
      setVendors(res.data);
      setSelectedVendors(new Set(res.data.filter(v => !v.already_imported).map(v => v.wp_id)));
    } else {
      setConnError(res.error || 'Erro ao buscar feirantes.');
      setConnStatus('err');
    }
    setLoadingVendors(false);
  };

  const toggleVendor = (id: number) => {
    setSelectedVendors(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleImportVendors = async () => {
    if (selectedVendors.size === 0) return;
    if (!confirm(`Importar ${selectedVendors.size} feirante(s) do WordPress? Isso cria contas reais no Supabase.`)) return;
    setImportingVendors(true);
    const res = await importWpVendorsAction([...selectedVendors]);
    setImportingVendors(false);
    if (res.success) {
      setVendorResult({ imported: res.imported || 0, skipped: res.skipped || 0, errors: res.errors || [] });
      handleLoadVendors();
    } else {
      setConnError(res.error || 'Erro ao importar feirantes.');
      setConnStatus('err');
    }
  };

  const handleLoadProducts = async () => {
    setLoadingProducts(true);
    setProductResult(null);
    const res = await previewWpProductsAction();
    if (res.success && res.data) {
      setProducts(res.data);
      setProductsTruncated(!!res.truncated);
      setSelectedProducts(new Set(res.data.filter(p => !p.already_imported && p.vendor_mapped).map(p => p.wp_id)));
    } else {
      setConnError(res.error || 'Erro ao buscar produtos.');
      setConnStatus('err');
    }
    setLoadingProducts(false);
  };

  const handleLoadCustomers = async () => {
    setLoadingCustomers(true);
    setCustomerResult(null);
    const res = await previewWpCustomersAction();
    if (res.success && res.data) {
      setCustomers(res.data);
      setSelectedCustomers(new Set(res.data.filter(c => !c.already_imported).map(c => c.wp_id)));
    } else {
      setConnError(res.error || 'Erro ao buscar clientes.');
      setConnStatus('err');
    }
    setLoadingCustomers(false);
  };

  const toggleCustomer = (id: number) => {
    setSelectedCustomers(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleImportCustomers = async () => {
    if (selectedCustomers.size === 0) return;
    if (!confirm(`Importar ${selectedCustomers.size} cliente(s) do WordPress? Isso cria contas reais no Supabase.`)) return;
    setImportingCustomers(true);
    const res = await importWpCustomersAction([...selectedCustomers]);
    setImportingCustomers(false);
    if (res.success) {
      setCustomerResult({ imported: res.imported || 0, skipped: res.skipped || 0, errors: res.errors || [] });
      handleLoadCustomers();
    } else {
      setConnError(res.error || 'Erro ao importar clientes.');
      setConnStatus('err');
    }
  };

  const toggleProduct = (id: number) => {
    setSelectedProducts(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleImportProducts = async () => {
    if (selectedProducts.size === 0) return;
    if (!confirm(`Importar ${selectedProducts.size} produto(s) do WordPress?`)) return;
    setImportingProducts(true);
    const res = await importWpProductsAction([...selectedProducts]);
    setImportingProducts(false);
    if (res.success) {
      setProductResult({ imported: res.imported || 0, skipped: res.skipped || 0, errors: res.errors || [] });
      handleLoadProducts();
    } else {
      setConnError(res.error || 'Erro ao importar produtos.');
      setConnStatus('err');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <Link href="/admin/configuracoes" className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-gray-800 transition-colors">
        <ArrowLeft size={15} /> Voltar para Configurações
      </Link>

      <div>
        <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Importar do WordPress</h2>
        <p className="text-sm text-gray-500 mt-1">
          Traz feirantes (vendedores Dokan) e produtos (WooCommerce) do site WordPress pra dentro do Feira.Casa.
          Nada é gravado sem você revisar e confirmar a lista abaixo primeiro.
        </p>
      </div>

      <div className="flex items-start gap-3 p-4 bg-yellow-50 border border-yellow-200 rounded-2xl text-sm text-yellow-800">
        <AlertTriangle size={18} className="shrink-0 mt-0.5" />
        <div>
          Importe os <strong>feirantes primeiro</strong>, depois os produtos — um produto só é importado se o feirante
          dono dele (autor no WordPress) já tiver sido trazido antes.
        </div>
      </div>

      {/* Conexão */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><Database size={20} /></div>
            <div>
              <p className="font-bold text-gray-900">Conexão com o banco do WordPress</p>
              <p className="text-xs text-gray-500">Só funciona quando este app está rodando na VPS, na mesma rede do WordPress. As credenciais ficam salvas no banco, nunca no navegador.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {connStatus === 'ok' && <span className="flex items-center gap-1.5 text-green-700 text-sm font-bold"><CheckCircle2 size={16} /> Conectado</span>}
            {connStatus === 'err' && <span className="flex items-center gap-1.5 text-red-600 text-sm font-bold"><XCircle size={16} /> Falhou</span>}
          </div>
        </div>

        {loadingConfig ? (
          <div className="flex justify-center py-6"><Loader2 size={22} className="animate-spin text-gray-300" /></div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Host (ex: mysql, ou IP do serviço)</label>
              <input
                type="text"
                placeholder="mysql"
                value={dbConfig.host}
                onChange={e => setDbField('host', e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 focus:border-green-600/30 rounded-xl outline-none font-bold text-sm transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Porta</label>
              <input
                type="text"
                placeholder="3306"
                value={dbConfig.port}
                onChange={e => setDbField('port', e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 focus:border-green-600/30 rounded-xl outline-none font-bold text-sm transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Nome do banco</label>
              <input
                type="text"
                placeholder="wordpress"
                value={dbConfig.database}
                onChange={e => setDbField('database', e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 focus:border-green-600/30 rounded-xl outline-none font-bold text-sm transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Usuário</label>
              <input
                type="text"
                placeholder="wp_user"
                value={dbConfig.user}
                onChange={e => setDbField('user', e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 focus:border-green-600/30 rounded-xl outline-none font-bold text-sm transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Senha</label>
              <div className="relative">
                <input
                  type={showDbPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  value={dbConfig.password}
                  onChange={e => setDbField('password', e.target.value)}
                  className="w-full px-4 py-3 pr-11 bg-gray-50 border border-gray-200 focus:border-green-600/30 rounded-xl outline-none font-bold text-sm transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowDbPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors"
                >
                  {showDbPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            onClick={handleSaveAndTest}
            disabled={testing || savingConfig || !dbConfig.host || !dbConfig.user || !dbConfig.password || !dbConfig.database}
            className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl font-bold text-sm hover:bg-black transition-all disabled:opacity-50"
          >
            {(testing || savingConfig) ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {savingConfig ? 'Salvando…' : testing ? 'Testando…' : 'Salvar e Testar Conexão'}
          </button>
        </div>
      </div>
      {connStatus === 'err' && connError && (
        <div className="p-4 bg-red-50 border border-red-100 rounded-xl text-sm text-red-600 font-medium">{connError}</div>
      )}

      {/* Feirantes */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-green-50 text-green-700 rounded-xl"><Users size={20} /></div>
            <div>
              <p className="font-bold text-gray-900">Feirantes (vendedores Dokan)</p>
              <p className="text-xs text-gray-500">{vendors.length > 0 ? `${vendors.length} encontrados no WordPress` : 'Ainda não buscado'}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={handleLoadVendors} disabled={loadingVendors} className="flex items-center gap-2 px-5 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-bold text-sm hover:bg-gray-200 transition-all disabled:opacity-50">
              {loadingVendors ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Buscar Feirantes
            </button>
            {vendors.length > 0 && (
              <button onClick={handleImportVendors} disabled={importingVendors || selectedVendors.size === 0} className="flex items-center gap-2 px-5 py-2.5 bg-green-700 text-white rounded-xl font-bold text-sm hover:bg-green-800 transition-all disabled:opacity-50">
                {importingVendors ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Importar Selecionados ({selectedVendors.size})
              </button>
            )}
          </div>
        </div>

        {vendorResult && (
          <div className="p-4 bg-green-50 border border-green-100 rounded-xl text-sm text-green-800 space-y-1">
            <p className="font-bold">{vendorResult.imported} importado(s), {vendorResult.skipped} já existiam.</p>
            {vendorResult.errors.map((e, i) => <p key={i} className="text-red-600 text-xs">{e}</p>)}
          </div>
        )}

        {vendors.length > 0 && (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden border border-gray-100 rounded-xl overflow-hidden divide-y divide-gray-50">
            {vendors.map(v => (
              <div key={v.wp_id} className={`p-4 flex items-start gap-3 ${v.already_imported ? 'opacity-50' : ''}`}>
                <input type="checkbox" disabled={v.already_imported} checked={selectedVendors.has(v.wp_id)} onChange={() => toggleVendor(v.wp_id)} className="mt-1" />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-gray-900 text-sm truncate">{v.store_name}</p>
                    {v.already_imported
                      ? <span className="text-[10px] font-black uppercase text-gray-400 shrink-0">Já importado</span>
                      : <span className="text-[10px] font-black uppercase text-blue-600 shrink-0">Novo</span>}
                  </div>
                  <p className="text-xs text-gray-500 truncate">{v.email}</p>
                  <p className="text-xs text-gray-500">{v.phone || '—'}{v.city ? ` · ${v.city}/${v.state}` : ''}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block border border-gray-100 rounded-xl overflow-hidden overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-bold">
                <tr>
                  <th className="p-3 text-left w-10"></th>
                  <th className="p-3 text-left">Loja / Nome</th>
                  <th className="p-3 text-left">E-mail</th>
                  <th className="p-3 text-left">Telefone</th>
                  <th className="p-3 text-left">Cidade/UF</th>
                  <th className="p-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {vendors.map(v => (
                  <tr key={v.wp_id} className={v.already_imported ? 'opacity-50' : ''}>
                    <td className="p-3">
                      <input type="checkbox" disabled={v.already_imported} checked={selectedVendors.has(v.wp_id)} onChange={() => toggleVendor(v.wp_id)} />
                    </td>
                    <td className="p-3 font-bold text-gray-900">{v.store_name}</td>
                    <td className="p-3 text-gray-500">{v.email}</td>
                    <td className="p-3 text-gray-500">{v.phone || '—'}</td>
                    <td className="p-3 text-gray-500">{v.city ? `${v.city}/${v.state}` : '—'}</td>
                    <td className="p-3">
                      {v.already_imported
                        ? <span className="text-[10px] font-black uppercase text-gray-400">Já importado</span>
                        : <span className="text-[10px] font-black uppercase text-blue-600">Novo</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Clientes finais */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-50 text-purple-600 rounded-xl"><UserCircle size={20} /></div>
            <div>
              <p className="font-bold text-gray-900">Clientes finais (compradores)</p>
              <p className="text-xs text-gray-500">{customers.length > 0 ? `${customers.length} encontrados no WordPress` : 'Ainda não buscado'}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={handleLoadCustomers} disabled={loadingCustomers} className="flex items-center gap-2 px-5 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-bold text-sm hover:bg-gray-200 transition-all disabled:opacity-50">
              {loadingCustomers ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Buscar Clientes
            </button>
            {customers.length > 0 && (
              <button onClick={handleImportCustomers} disabled={importingCustomers || selectedCustomers.size === 0} className="flex items-center gap-2 px-5 py-2.5 bg-green-700 text-white rounded-xl font-bold text-sm hover:bg-green-800 transition-all disabled:opacity-50">
                {importingCustomers ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Importar Selecionados ({selectedCustomers.size})
              </button>
            )}
          </div>
        </div>

        {customerResult && (
          <div className="p-4 bg-green-50 border border-green-100 rounded-xl text-sm text-green-800 space-y-1">
            <p className="font-bold">{customerResult.imported} importado(s), {customerResult.skipped} já existiam.</p>
            {customerResult.errors.map((e, i) => <p key={i} className="text-red-600 text-xs">{e}</p>)}
          </div>
        )}

        {customers.length > 0 && (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden border border-gray-100 rounded-xl overflow-hidden divide-y divide-gray-50">
            {customers.map(c => (
              <div key={c.wp_id} className={`p-4 flex items-start gap-3 ${c.already_imported ? 'opacity-50' : ''}`}>
                <input type="checkbox" disabled={c.already_imported} checked={selectedCustomers.has(c.wp_id)} onChange={() => toggleCustomer(c.wp_id)} className="mt-1" />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-gray-900 text-sm truncate">{c.full_name}</p>
                    {c.already_imported
                      ? <span className="text-[10px] font-black uppercase text-gray-400 shrink-0">Já importado</span>
                      : <span className="text-[10px] font-black uppercase text-blue-600 shrink-0">Novo</span>}
                  </div>
                  <p className="text-xs text-gray-500 truncate">{c.email}</p>
                  <p className="text-xs text-gray-500">{c.phone || '—'}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block border border-gray-100 rounded-xl overflow-hidden overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-bold">
                <tr>
                  <th className="p-3 text-left w-10"></th>
                  <th className="p-3 text-left">Nome</th>
                  <th className="p-3 text-left">E-mail</th>
                  <th className="p-3 text-left">Telefone</th>
                  <th className="p-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {customers.map(c => (
                  <tr key={c.wp_id} className={c.already_imported ? 'opacity-50' : ''}>
                    <td className="p-3">
                      <input type="checkbox" disabled={c.already_imported} checked={selectedCustomers.has(c.wp_id)} onChange={() => toggleCustomer(c.wp_id)} />
                    </td>
                    <td className="p-3 font-bold text-gray-900">{c.full_name}</td>
                    <td className="p-3 text-gray-500">{c.email}</td>
                    <td className="p-3 text-gray-500">{c.phone || '—'}</td>
                    <td className="p-3">
                      {c.already_imported
                        ? <span className="text-[10px] font-black uppercase text-gray-400">Já importado</span>
                        : <span className="text-[10px] font-black uppercase text-blue-600">Novo</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Produtos */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-orange-50 text-orange-600 rounded-xl"><Package size={20} /></div>
            <div>
              <p className="font-bold text-gray-900">Produtos (WooCommerce)</p>
              <p className="text-xs text-gray-500">
                {products.length > 0 ? `${products.length} encontrados` : 'Ainda não buscado'}
                {productsTruncated && ' — há mais produtos do que o teto de segurança buscou; importe estes primeiro e busque de novo.'}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={handleLoadProducts} disabled={loadingProducts} className="flex items-center gap-2 px-5 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-bold text-sm hover:bg-gray-200 transition-all disabled:opacity-50">
              {loadingProducts ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Buscar Produtos
            </button>
            {products.length > 0 && (
              <button onClick={handleImportProducts} disabled={importingProducts || selectedProducts.size === 0} className="flex items-center gap-2 px-5 py-2.5 bg-green-700 text-white rounded-xl font-bold text-sm hover:bg-green-800 transition-all disabled:opacity-50">
                {importingProducts ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Importar Selecionados ({selectedProducts.size})
              </button>
            )}
          </div>
        </div>

        {productResult && (
          <div className="p-4 bg-green-50 border border-green-100 rounded-xl text-sm text-green-800 space-y-1">
            <p className="font-bold">{productResult.imported} importado(s), {productResult.skipped} já existiam.</p>
            {productResult.errors.map((e, i) => <p key={i} className="text-red-600 text-xs">{e}</p>)}
          </div>
        )}

        {products.length > 0 && (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden border border-gray-100 rounded-xl overflow-hidden divide-y divide-gray-50">
            {products.map(p => {
              const disabled = p.already_imported || !p.vendor_mapped;
              return (
                <div key={p.wp_id} className={`p-4 flex items-start gap-3 ${disabled ? 'opacity-50' : ''}`}>
                  <input type="checkbox" disabled={disabled} checked={selectedProducts.has(p.wp_id)} onChange={() => toggleProduct(p.wp_id)} className="mt-1" />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      {p.image_url && <img src={p.image_url} className="w-8 h-8 rounded-lg object-cover shrink-0" alt="" />}
                      <p className="font-bold text-gray-900 text-sm truncate">{p.title}</p>
                    </div>
                    <p className="text-xs text-gray-500">R$ {p.price.toFixed(2)} · Estoque: {p.stock} · Feirante #{p.author_wp_id}</p>
                    {p.already_imported
                      ? <span className="text-[10px] font-black uppercase text-gray-400">Já importado</span>
                      : !p.vendor_mapped
                      ? <span className="text-[10px] font-black uppercase text-red-500">Feirante não importado</span>
                      : <span className="text-[10px] font-black uppercase text-blue-600">Novo</span>}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block border border-gray-100 rounded-xl overflow-hidden overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-bold">
                <tr>
                  <th className="p-3 text-left w-10"></th>
                  <th className="p-3 text-left">Produto</th>
                  <th className="p-3 text-left">Preço</th>
                  <th className="p-3 text-left">Estoque</th>
                  <th className="p-3 text-left">Feirante (WP)</th>
                  <th className="p-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {products.map(p => {
                  const disabled = p.already_imported || !p.vendor_mapped;
                  return (
                    <tr key={p.wp_id} className={disabled ? 'opacity-50' : ''}>
                      <td className="p-3">
                        <input type="checkbox" disabled={disabled} checked={selectedProducts.has(p.wp_id)} onChange={() => toggleProduct(p.wp_id)} />
                      </td>
                      <td className="p-3 font-bold text-gray-900 flex items-center gap-2">
                        {p.image_url && <img src={p.image_url} className="w-8 h-8 rounded-lg object-cover" alt="" />}
                        {p.title}
                      </td>
                      <td className="p-3 text-gray-500">R$ {p.price.toFixed(2)}</td>
                      <td className="p-3 text-gray-500">{p.stock}</td>
                      <td className="p-3 text-gray-500">#{p.author_wp_id}</td>
                      <td className="p-3">
                        {p.already_imported
                          ? <span className="text-[10px] font-black uppercase text-gray-400">Já importado</span>
                          : !p.vendor_mapped
                          ? <span className="text-[10px] font-black uppercase text-red-500">Feirante não importado</span>
                          : <span className="text-[10px] font-black uppercase text-blue-600">Novo</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
