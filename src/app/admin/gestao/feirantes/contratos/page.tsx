'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  FileText, Save, Send, Trash2, Plus, ChevronRight, Bold, Italic,
  Underline, List, ListOrdered, AlignLeft, AlignCenter, AlignRight,
  Heading1, Heading2, Heading3, Undo, Redo, Eye, EyeOff, CheckCircle,
  Clock, AlertCircle, Loader2,
} from 'lucide-react';
import Link from 'next/link';
import {
  listContractsAction,
  saveContractDraftAction,
  publishContractAction,
  deleteContractAction,
  type FeiranteContract,
  type ContractType,
} from '@/actions/feirante_contracts';

const CONTRACT_TYPE_LABELS: Record<ContractType, { label: string; color: string }> = {
  feirante:   { label: 'Feirante',   color: 'bg-green-100 text-green-700' },
  chef:       { label: 'Chef/Rest.', color: 'bg-orange-100 text-orange-700' },
  franchisee: { label: 'Franqueado', color: 'bg-blue-100 text-blue-700' },
  atacadista: { label: 'Atacadista', color: 'bg-purple-100 text-purple-700' },
  generico:   { label: 'Genérico',   color: 'bg-gray-100 text-gray-600' },
};

// ─── Barra de ferramentas ──────────────────────────────────────────────────

type ToolbarBtn = { icon: React.ReactNode; title: string; cmd: string; value?: string };

const TOOLBAR_GROUPS: ToolbarBtn[][] = [
  [
    { icon: <Undo size={15} />, title: 'Desfazer', cmd: 'undo' },
    { icon: <Redo size={15} />, title: 'Refazer', cmd: 'redo' },
  ],
  [
    { icon: <Heading1 size={15} />, title: 'Título 1', cmd: 'formatBlock', value: 'H1' },
    { icon: <Heading2 size={15} />, title: 'Título 2', cmd: 'formatBlock', value: 'H2' },
    { icon: <Heading3 size={15} />, title: 'Título 3', cmd: 'formatBlock', value: 'H3' },
    { icon: <span className="text-xs font-medium">¶</span>, title: 'Parágrafo', cmd: 'formatBlock', value: 'P' },
  ],
  [
    { icon: <Bold size={15} />, title: 'Negrito', cmd: 'bold' },
    { icon: <Italic size={15} />, title: 'Itálico', cmd: 'italic' },
    { icon: <Underline size={15} />, title: 'Sublinhado', cmd: 'underline' },
  ],
  [
    { icon: <AlignLeft size={15} />, title: 'Esquerda', cmd: 'justifyLeft' },
    { icon: <AlignCenter size={15} />, title: 'Centro', cmd: 'justifyCenter' },
    { icon: <AlignRight size={15} />, title: 'Direita', cmd: 'justifyRight' },
  ],
  [
    { icon: <List size={15} />, title: 'Lista com marcadores', cmd: 'insertUnorderedList' },
    { icon: <ListOrdered size={15} />, title: 'Lista numerada', cmd: 'insertOrderedList' },
  ],
];

function Toolbar({ editorRef }: { editorRef: React.RefObject<HTMLDivElement | null> }) {
  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
  };

  return (
    <div className="flex flex-wrap gap-1 p-2 border-b border-gray-200 bg-gray-50 rounded-t-lg">
      {TOOLBAR_GROUPS.map((group, gi) => (
        <React.Fragment key={gi}>
          {gi > 0 && <div className="w-px bg-gray-300 self-stretch mx-1" />}
          {group.map((btn) => (
            <button
              key={btn.cmd + (btn.value ?? '')}
              title={btn.title}
              onMouseDown={(e) => { e.preventDefault(); exec(btn.cmd, btn.value); }}
              className="p-1.5 rounded hover:bg-gray-200 text-gray-700 transition-colors"
              type="button"
            >
              {btn.icon}
            </button>
          ))}
        </React.Fragment>
      ))}
    </div>
  );
}

// ─── Painel lateral de versões ─────────────────────────────────────────────

function VersionBadge({ contract }: { contract: FeiranteContract }) {
  if (contract.published)
    return <span className="text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-medium">Publicado</span>;
  return <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">Rascunho</span>;
}

// ─── Página principal ──────────────────────────────────────────────────────

export default function AdminContratosPage() {
  const [contracts, setContracts] = useState<FeiranteContract[]>([]);
  const [selected, setSelected] = useState<FeiranteContract | null>(null);
  const [title, setTitle] = useState('Contrato de Adesão ao Ecossistema Feira.Casa');
  const [version, setVersion] = useState('1.0');
  const [contractType, setContractType] = useState<ContractType>('feirante');
  const [filterType, setFilterType] = useState<ContractType | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const editorRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    const res = await listContractsAction();
    if (res.success) setContracts(res.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const selectContract = (c: FeiranteContract) => {
    setSelected(c);
    setTitle(c.title);
    setVersion(c.version);
    setContractType((c.contract_type ?? 'feirante') as ContractType);
    setPreviewMode(false);
    setPreviewHtml('');
    if (editorRef.current) editorRef.current.innerHTML = c.body_html;
  };

  const newDraft = () => {
    setSelected(null);
    setTitle('Contrato de Adesão ao Ecossistema Feira.Casa');
    setVersion('1.0');
    setContractType(filterType === 'all' ? 'feirante' : filterType);
    setPreviewMode(false);
    setPreviewHtml('');
    if (editorRef.current) editorRef.current.innerHTML = '';
  };

  const handleSave = async () => {
    const body_html = editorRef.current?.innerHTML ?? '';
    if (!body_html.trim() || body_html === '<br>') {
      showToast('O conteúdo do contrato não pode estar vazio.', 'err'); return;
    }
    setSaving(true);
    const res = await saveContractDraftAction({ id: selected?.id, version, title, body_html, contract_type: contractType });
    if (res.success && res.data) {
      setSelected(res.data);
      await load();
      showToast('Rascunho salvo com sucesso.');
    } else {
      showToast(res.error ?? 'Erro ao salvar.', 'err');
    }
    setSaving(false);
  };

  const handlePublish = async () => {
    if (!selected?.id) { showToast('Salve o rascunho primeiro.', 'err'); return; }
    if (!confirm(`Publicar a versão "${version}"? O contrato anterior será despublicado automaticamente.`)) return;
    setPublishing(true);
    const res = await publishContractAction(selected.id);
    if (res.success) {
      await load();
      setSelected(prev => prev ? { ...prev, published: true, published_at: new Date().toISOString() } : prev);
      showToast(`Versão ${version} publicada! Os feirantes verão o novo contrato.`);
    } else {
      showToast(res.error ?? 'Erro ao publicar.', 'err');
    }
    setPublishing(false);
  };

  const handleDelete = async () => {
    if (!selected?.id) return;
    if (selected.published) { showToast('Não é possível excluir um contrato publicado.', 'err'); return; }
    if (!confirm('Excluir este rascunho permanentemente?')) return;
    setDeleting(true);
    const res = await deleteContractAction(selected.id);
    if (res.success) {
      await load();
      newDraft();
      showToast('Rascunho excluído.');
    } else {
      showToast(res.error ?? 'Erro ao excluir.', 'err');
    }
    setDeleting(false);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1 text-sm text-gray-500 mb-6">
        <Link href="/admin/gestao/feirantes" className="hover:text-gray-800">Feirantes</Link>
        <ChevronRight size={14} />
        <span className="text-gray-800 font-medium">Contratos</span>
      </nav>

      <div className="flex gap-6 max-w-7xl mx-auto">
        {/* ── Painel esquerdo: versões ──────────────────────────── */}
        <aside className="w-64 shrink-0">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-800 text-sm flex items-center gap-2">
                <FileText size={16} /> Versões
              </h2>
              <button
                onClick={newDraft}
                className="p-1 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-800"
                title="Novo rascunho"
              >
                <Plus size={16} />
              </button>
            </div>

            {/* Filtro por tipo */}
            <div className="px-3 py-2 border-b border-gray-100">
              <select
                value={filterType}
                onChange={e => setFilterType(e.target.value as ContractType | 'all')}
                className="w-full text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-green-500"
              >
                <option value="all">Todos os tipos</option>
                {(Object.entries(CONTRACT_TYPE_LABELS) as [ContractType, { label: string }][]).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="p-6 flex justify-center"><Loader2 size={20} className="animate-spin text-gray-400" /></div>
            ) : contracts.length === 0 ? (
              <div className="p-6 text-center text-sm text-gray-400">Nenhum contrato ainda.</div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {contracts
                  .filter(c => filterType === 'all' || (c.contract_type ?? 'feirante') === filterType)
                  .map(c => {
                    const typeCfg = CONTRACT_TYPE_LABELS[(c.contract_type ?? 'feirante') as ContractType] ?? CONTRACT_TYPE_LABELS.generico;
                    return (
                      <li key={c.id}>
                        <button
                          onClick={() => selectContract(c)}
                          className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors ${selected?.id === c.id ? 'bg-green-50' : ''}`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-medium text-gray-800">v{c.version}</span>
                            <VersionBadge contract={c} />
                          </div>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${typeCfg.color}`}>{typeCfg.label}</span>
                          <p className="text-xs text-gray-400 truncate mt-1">{c.title}</p>
                          <p className="text-xs text-gray-300 mt-1 flex items-center gap-1">
                            <Clock size={10} />
                            {new Date(c.updated_at).toLocaleDateString('pt-BR')}
                          </p>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            )}

            <div className="p-4 border-t border-gray-100">
              <button
                onClick={newDraft}
                className="w-full flex items-center justify-center gap-2 text-sm text-green-700 hover:text-green-900 font-medium py-2 rounded-lg hover:bg-green-50 transition-colors"
              >
                <Plus size={15} /> Novo rascunho
              </button>
            </div>
          </div>
        </aside>

        {/* ── Editor principal ───────────────────────────────────── */}
        <div className="flex-1 min-w-0">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
            {/* Cabeçalho */}
            <div className="p-5 border-b border-gray-100 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-0 flex gap-3">
                <div className="w-20">
                  <label className="text-xs text-gray-500 mb-1 block">Versão</label>
                  <input
                    value={version}
                    onChange={e => setVersion(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                    placeholder="1.0"
                  />
                </div>
                <div className="w-36">
                  <label className="text-xs text-gray-500 mb-1 block">Tipo</label>
                  <select
                    value={contractType}
                    onChange={e => setContractType(e.target.value as ContractType)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                  >
                    {(Object.entries(CONTRACT_TYPE_LABELS) as [ContractType, { label: string }][]).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex-1">
                  <label className="text-xs text-gray-500 mb-1 block">Título do contrato</label>
                  <input
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                    placeholder="Contrato de Adesão..."
                  />
                </div>
              </div>

              <div className="flex items-end gap-2">
                <button
                  onClick={() => {
                    if (!previewMode) {
                      setPreviewHtml(editorRef.current?.innerHTML ?? selected?.body_html ?? '');
                    }
                    setPreviewMode(v => !v);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-gray-600"
                >
                  {previewMode ? <><EyeOff size={15} /> Editar</> : <><Eye size={15} /> Preview</>}
                </button>

                {selected?.id && !selected.published && (
                  <button
                    onClick={handleDelete}
                    disabled={deleting}
                    className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Excluir rascunho"
                  >
                    {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                  </button>
                )}

                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex items-center gap-1.5 px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors text-gray-700 font-medium"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  Salvar rascunho
                </button>

                <button
                  onClick={handlePublish}
                  disabled={publishing || !selected?.id}
                  className="flex items-center gap-1.5 px-4 py-2 text-sm bg-green-600 hover:bg-green-700 disabled:opacity-50 rounded-lg transition-colors text-white font-medium"
                >
                  {publishing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  Publicar versão
                </button>
              </div>
            </div>

            {/* Barra de ferramentas (oculta no preview) */}
            {!previewMode && <Toolbar editorRef={editorRef} />}

            {/* Área de edição / preview */}
            {previewMode ? (
              <div
                className="p-8 min-h-[600px] prose prose-sm max-w-none contract-preview"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            ) : (
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                className="p-8 min-h-[600px] focus:outline-none text-gray-800 leading-relaxed text-sm contract-editor"
                data-placeholder="Comece a escrever o contrato aqui…"
                style={{ fontFamily: 'Georgia, serif', fontSize: '14px', lineHeight: '1.8' }}
              />
            )}

            {/* Status publicação */}
            {selected?.published && (
              <div className="px-5 py-3 border-t border-gray-100 bg-green-50 flex items-center gap-2 text-sm text-green-700">
                <CheckCircle size={15} />
                Publicado em {selected.published_at ? new Date(selected.published_at).toLocaleString('pt-BR') : '—'}
                {' '}— visível para {CONTRACT_TYPE_LABELS[(selected.contract_type ?? 'feirante') as ContractType]?.label ?? 'usuários'}.
              </div>
            )}
            {selected && !selected.published && (
              <div className="px-5 py-3 border-t border-gray-100 bg-yellow-50 flex items-center gap-2 text-sm text-yellow-700">
                <AlertCircle size={15} />
                Rascunho — clique em "Publicar versão" para disponibilizar aos feirantes.
              </div>
            )}
            {!selected && (
              <div className="px-5 py-3 border-t border-gray-100 bg-blue-50 flex items-center gap-2 text-sm text-blue-600">
                <AlertCircle size={15} />
                Novo rascunho — salve para criar a primeira versão.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm text-white z-50 transition-all ${toast.type === 'ok' ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.type === 'ok' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
          {toast.msg}
        </div>
      )}

      <style jsx global>{`
        .contract-editor:empty:before {
          content: attr(data-placeholder);
          color: #9ca3af;
          pointer-events: none;
        }
        .contract-editor h1 { font-size: 1.5rem; font-weight: 700; margin: 1.2em 0 0.5em; }
        .contract-editor h2 { font-size: 1.2rem; font-weight: 600; margin: 1em 0 0.4em; }
        .contract-editor h3 { font-size: 1rem; font-weight: 600; margin: 0.8em 0 0.3em; }
        .contract-editor p  { margin: 0.5em 0; }
        .contract-editor ul, .contract-editor ol { padding-left: 1.5em; margin: 0.5em 0; }
        .contract-editor li { margin: 0.2em 0; }
        .contract-preview h1 { font-size: 1.5rem; font-weight: 700; margin: 1.2em 0 0.5em; }
        .contract-preview h2 { font-size: 1.2rem; font-weight: 600; margin: 1em 0 0.4em; }
        .contract-preview h3 { font-size: 1rem; font-weight: 600; margin: 0.8em 0 0.3em; }
        .contract-preview p  { margin: 0.5em 0; }
        .contract-preview ul, .contract-preview ol { padding-left: 1.5em; margin: 0.5em 0; }
      `}</style>
    </div>
  );
}
