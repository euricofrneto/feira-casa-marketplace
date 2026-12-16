import React from 'react';
import { CheckCircle2, Image } from 'lucide-react';

export type PlatformId = 'web' | 'mobile' | 'ambos';
export type StatusType = 'Ativo' | 'Em Análise' | 'Encerrado' | 'Rejeitado';

export interface AdEntry {
  id: number;
  title: string;
  platform: PlatformId;
  status: StatusType;
  impressoes: number;
  ctr: number | null;
  vigencia: string;
  note?: string;
}

export interface PackageDef {
  id: string;
  name: string;
  price: number;
  duration: number;
  impressoes: string;
  placement: string;
  label?: string;
  badge?: string;
  highlighted?: boolean;
  platform: PlatformId;
  features: string[];
}

export const PACKAGES: PackageDef[] = [
  {
    id: 'vitrine',
    name: 'Vitrine Básica',
    price: 89,
    duration: 7,
    impressoes: '8.000',
    placement: 'Sidebar (web)',
    label: 'Ideal para começar',
    platform: 'web',
    features: ['8.000 impressões garantidas', 'Sidebar no site desktop', 'Relatório de desempenho', 'Suporte via e-mail'],
  },
  {
    id: 'destaque',
    name: 'Destaque Semanal',
    price: 249,
    duration: 7,
    impressoes: '25.000',
    placement: 'Hero Banner (web)',
    badge: 'Popular',
    platform: 'web',
    features: ['25.000 impressões garantidas', 'Hero banner (posição premium)', 'Relatório de desempenho', 'Suporte prioritário'],
  },
  {
    id: 'quinzenal',
    name: 'Presença Quinzenal',
    price: 599,
    duration: 15,
    impressoes: '60.000',
    placement: 'Hero + Sidebar',
    badge: 'Mais Vendido',
    highlighted: true,
    platform: 'web',
    features: ['60.000 impressões garantidas', 'Hero banner + Sidebar combinados', 'Relatório detalhado de desempenho', 'Suporte dedicado', 'Recomendação de criativos'],
  },
  {
    id: 'mensal',
    name: 'Presença Mensal',
    price: 999,
    duration: 30,
    impressoes: '130.000',
    placement: 'Hero + Sidebar + Popup',
    label: 'Máxima visibilidade',
    platform: 'web',
    features: ['130.000 impressões garantidas', 'Hero + Sidebar + Popup', 'Relatório semanal de desempenho', 'Gerente de conta dedicado', 'Produção de criativo inclusa'],
  },
  {
    id: 'mobile',
    name: 'Mobile Starter',
    price: 149,
    duration: 7,
    impressoes: '15.000',
    placement: 'Feed card (mobile)',
    label: 'App exclusivo',
    platform: 'mobile',
    features: ['15.000 impressões no app', 'Card no feed dos usuários', 'Relatório de desempenho', 'Suporte via e-mail'],
  },
];

export const WEB_SPECS = [
  { label: 'Hero Banner', dims: '1200×400px', color: 'bg-blue-100 text-blue-700' },
  { label: 'Sidebar', dims: '300×250px', color: 'bg-purple-100 text-purple-700' },
  { label: 'Rodapé', dims: '1200×90px', color: 'bg-indigo-100 text-indigo-700' },
];

export const MOBILE_SPECS = [
  { label: 'Card no Feed', dims: '375×200px', color: 'bg-emerald-100 text-emerald-700' },
  { label: 'Story', dims: '375×812px', color: 'bg-teal-100 text-teal-700' },
  { label: 'Notificação Push', dims: '360×64px', color: 'bg-cyan-100 text-cyan-700' },
];

export function StatusBadge({ status }: { status: StatusType }) {
  const map: Record<StatusType, string> = {
    'Ativo': 'bg-green-100 text-green-700',
    'Em Análise': 'bg-yellow-100 text-yellow-700',
    'Encerrado': 'bg-gray-100 text-gray-500',
    'Rejeitado': 'bg-red-100 text-red-600',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${map[status]}`}>
      {status}
    </span>
  );
}

export function PlatformBadge({ platform }: { platform: PlatformId }) {
  const map: Record<PlatformId, { label: string; cls: string }> = {
    web: { label: '🖥 Web', cls: 'bg-blue-50 text-blue-600' },
    mobile: { label: '📱 Mobile', cls: 'bg-violet-50 text-violet-600' },
    ambos: { label: '🌐 Ambos', cls: 'bg-orange-50 text-orange-600' },
  };
  const { label, cls } = map[platform];
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${cls}`}>
      {label}
    </span>
  );
}

export function StepIndicator({ step, total }: { step: number; total: number }) {
  const labels = ['Plataforma', 'Pacote', 'Conteúdo'];
  return (
    <div className="flex items-center gap-0 mb-8">
      {Array.from({ length: total }).map((_, i) => {
        const active = i + 1 === step;
        const done = i + 1 < step;
        return (
          <React.Fragment key={i}>
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-black transition-all
                  ${done ? 'bg-[#125d30] text-white' : active ? 'bg-[#125d30] text-white ring-4 ring-[#125d30]/20' : 'bg-gray-100 text-gray-400'}`}
              >
                {done ? <CheckCircle2 size={18} /> : i + 1}
              </div>
              <span className={`text-[11px] font-bold whitespace-nowrap ${active ? 'text-[#125d30]' : done ? 'text-[#125d30]' : 'text-gray-400'}`}>
                {labels[i]}
              </span>
            </div>
            {i < total - 1 && (
              <div className={`h-0.5 flex-1 mx-2 mb-5 transition-all ${done ? 'bg-[#125d30]' : 'bg-gray-200'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function SpecsBox({ platform }: { platform: PlatformId | null }) {
  if (!platform) return null;
  const webSpecs = platform === 'web' || platform === 'ambos';
  const mobileSpecs = platform === 'mobile' || platform === 'ambos';
  return (
    <div className="mt-5 bg-gray-50 rounded-[18px] p-4 border border-gray-100">
      <p className="text-[11px] font-black uppercase tracking-widest text-gray-400 mb-3">Formatos incluídos</p>
      <div className="flex flex-col gap-2">
        {webSpecs && WEB_SPECS.map(s => (
          <div key={s.label} className="flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-700">{s.label}</span>
            <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${s.color}`}>{s.dims}</span>
          </div>
        ))}
        {mobileSpecs && MOBILE_SPECS.map(s => (
          <div key={s.label} className="flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-700">{s.label}</span>
            <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${s.color}`}>{s.dims}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WebPreview({ title, subtitle, imageUrl }: { title: string; subtitle: string; imageUrl: string }) {
  return (
    <div className="rounded-[20px] border border-gray-200 overflow-hidden bg-white shadow-sm">
      <div className="bg-gray-100 px-4 py-2.5 flex items-center gap-2">
        <div className="flex gap-1.5">
          <div className="w-3 h-3 rounded-full bg-red-300" />
          <div className="w-3 h-3 rounded-full bg-yellow-300" />
          <div className="w-3 h-3 rounded-full bg-green-300" />
        </div>
        <div className="flex-1 bg-white rounded-full h-5 mx-2 flex items-center px-3">
          <span className="text-[10px] text-gray-400 font-medium">feira.casa</span>
        </div>
      </div>
      <div
        className="relative w-full flex items-center justify-center overflow-hidden"
        style={{ aspectRatio: '3/1', background: imageUrl ? `url(${imageUrl}) center/cover no-repeat` : 'linear-gradient(135deg, #e8f5ee 0%, #d1edd9 100%)' }}
      >
        {!imageUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[#125d30]/40">
            <Image size={28} />
            <span className="text-xs font-bold">Pré-visualização</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-black/40 to-transparent flex flex-col justify-center px-8">
          <p className="text-white font-black text-lg leading-tight drop-shadow">{title || 'Título do Anúncio'}</p>
          <p className="text-white/80 text-sm font-medium mt-1 drop-shadow">{subtitle || 'Subtítulo do anúncio aqui'}</p>
          <div className="mt-3">
            <span className="bg-white text-[#125d30] text-xs font-black px-4 py-1.5 rounded-full inline-block">
              Ver Minha Banca
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MobilePreview({ title, subtitle, imageUrl }: { title: string; subtitle: string; imageUrl: string }) {
  return (
    <div className="flex justify-center">
      <div
        className="relative bg-gray-900 rounded-[36px] p-3 shadow-2xl"
        style={{ width: 220 }}
      >
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-20 h-5 bg-gray-900 rounded-b-2xl z-10" />
        <div className="bg-white rounded-[28px] overflow-hidden">
          <div className="bg-gray-50 px-3 py-2 flex items-center gap-2 border-b border-gray-100">
            <div className="w-7 h-7 rounded-full bg-[#125d30]/20 flex items-center justify-center">
              <span className="text-[10px] font-black text-[#125d30]">FC</span>
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-800">Feira.Casa</p>
              <p className="text-[9px] text-gray-400 font-medium">patrocinado</p>
            </div>
          </div>
          <div
            className="relative w-full flex items-center justify-center overflow-hidden"
            style={{ aspectRatio: '2/1', background: imageUrl ? `url(${imageUrl}) center/cover no-repeat` : 'linear-gradient(135deg, #e8f5ee 0%, #d1edd9 100%)' }}
          >
            {!imageUrl && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-[#125d30]/40">
                <Image size={20} />
              </div>
            )}
          </div>
          <div className="p-3">
            <p className="text-[11px] font-black text-gray-900 leading-tight">{title || 'Título do Anúncio'}</p>
            <p className="text-[10px] text-gray-500 font-medium mt-0.5">{subtitle || 'Subtítulo aqui'}</p>
            <div className="mt-2">
              <span className="bg-[#125d30] text-white text-[9px] font-black px-3 py-1 rounded-full inline-block">
                Ver Banca
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
