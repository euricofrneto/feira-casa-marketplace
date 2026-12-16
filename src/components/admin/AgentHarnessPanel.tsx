'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, CheckCircle2, Sparkles, FileText, Upload, Trash2 } from 'lucide-react';
import { getAdminSettingAction, saveAdminSettingAction } from '@/actions/admin_settings';

const HARNESS_KEY = 'agent_harness';

function readMdFile(file: File): Promise<HarnessDoc> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      fileName: file.name,
      content: String(reader.result || ''),
      addedBy: 'admin',
      addedAt: new Date().toISOString(),
    });
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

type HarnessDoc = { id: string; fileName: string; content: string; addedBy: string; addedAt: string };

const PLACEHOLDER = `Ex:
- O board principal é "Webapp Feira.casa"; colunas: A Fazer, Em Andamento, Icebox, Em Progresso, Concluído.
- Prioridade "urgente" é reservada pra falha de segurança ou algo quebrando em produção agora.
- Tabelas mktplace_feira_partners/producers/profiles carregam PII — qualquer card sobre elas nasce com prioridade alta.
- Responsável padrão de bugs de infraestrutura: TI Feira Casa.
- Nunca marcar um card de segurança como resolvido sem confirmar que o SQL foi rodado em produção.`;

export default function AgentHarnessPanel() {
  const [text, setText] = useState('');
  const [docs, setDocs] = useState<HarnessDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getAdminSettingAction(HARNESS_KEY).then((res) => {
      setText(res.value?.text || '');
      setDocs(res.value?.docs || []);
      setLoading(false);
    });
  }, []);

  const persist = async (nextText: string, nextDocs: HarnessDoc[]) => {
    setSaving(true);
    const res = await saveAdminSettingAction(HARNESS_KEY, { text: nextText, docs: nextDocs });
    setSaving(false);
    if (res.success) {
      setSavedAt(Date.now());
      setTimeout(() => setSavedAt(null), 2500);
    } else {
      alert('Erro ao salvar: ' + res.error);
    }
  };

  const handleSave = () => persist(text, docs);

  const handleUploadFiles = async (files: FileList) => {
    const mdFiles = Array.from(files).filter((f) => f.name.toLowerCase().endsWith('.md'));
    if (mdFiles.length === 0) {
      alert('Só arquivos .md são aceitos.');
      return;
    }
    const newDocs = await Promise.all(mdFiles.map(readMdFile));
    const nextDocs = [...docs, ...newDocs];
    setDocs(nextDocs);
    await persist(text, nextDocs);
  };

  const handleRemoveDoc = async (id: string) => {
    const nextDocs = docs.filter((d) => d.id !== id);
    setDocs(nextDocs);
    await persist(text, nextDocs);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={28} className="animate-spin text-green-700" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-start gap-3 bg-purple-50 border border-purple-100 rounded-2xl p-4">
        <Sparkles size={18} className="text-purple-600 shrink-0 mt-0.5" />
        <p className="text-sm text-purple-800 font-medium">
          Esse texto (e os arquivos .md abaixo) são enviados como contexto pro Assistente do Painel em toda conversa — convenções do projeto, regras de negócio, prioridades padrão, quem é responsável por quê. Escreva como se estivesse explicando pra um novo membro do time. O próprio assistente também pode salvar contexto aqui a partir do chat, quando você pedir.
        </p>
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={14}
        placeholder={PLACEHOLDER}
        className="w-full px-5 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-2xl outline-none font-mono text-sm leading-relaxed transition-all text-gray-900 resize-y"
      />

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Documentos de Contexto (.md)</label>
          <input
            ref={fileInputRef}
            type="file"
            accept=".md"
            multiple
            className="hidden"
            onChange={(e) => { if (e.target.files?.length) handleUploadFiles(e.target.files); e.target.value = ''; }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 text-xs font-bold text-green-700 hover:text-green-800 transition-all"
          >
            <Upload size={13} /> Adicionar arquivo .md
          </button>
        </div>

        {docs.length === 0 ? (
          <p className="text-xs text-gray-400 py-3">Nenhum documento anexado ainda. Admin, Admin Master e o próprio assistente (via chat) podem adicionar.</p>
        ) : (
          <div className="space-y-1.5">
            {docs.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-2.5">
                <FileText size={15} className="text-gray-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-gray-800 truncate">{doc.fileName}</p>
                  <p className="text-[10px] text-gray-400">
                    adicionado por {doc.addedBy === 'agente' ? 'Agente IA' : 'admin'} · {new Date(doc.addedAt).toLocaleString('pt-BR')}
                  </p>
                </div>
                <button onClick={() => handleRemoveDoc(doc.id)} className="p-1.5 text-gray-300 hover:text-red-500 transition-all shrink-0" title="Remover">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-3 bg-green-700 text-white rounded-2xl font-bold text-sm hover:bg-green-800 transition-all disabled:opacity-60 flex items-center gap-2"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
          Salvar
        </button>
        {savedAt && <span className="text-xs font-bold text-green-700">Salvo!</span>}
      </div>
    </div>
  );
}
