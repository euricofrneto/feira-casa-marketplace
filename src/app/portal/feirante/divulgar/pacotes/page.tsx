'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { PACKAGES, WEB_SPECS, MOBILE_SPECS } from '../shared';
import { Monitor, Smartphone, BarChart2, CheckCircle2 } from 'lucide-react';

export default function PacotesPrecosPage() {
  const router = useRouter();

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-10">
        {PACKAGES.map(pkg => (
          <div
            key={pkg.id}
            className={`relative bg-white rounded-[24px] border-2 p-6 flex flex-col shadow-sm
              ${pkg.highlighted ? 'border-[#125d30] shadow-md shadow-green-900/10' : 'border-gray-100'}`}
          >
            {pkg.badge && (
              <span className={`absolute -top-3 left-1/2 -translate-x-1/2 text-[10px] font-black px-3 py-1 rounded-full whitespace-nowrap
                ${pkg.highlighted ? 'bg-[#125d30] text-white' : 'bg-yellow-100 text-yellow-700'}`}>
                {pkg.badge}
              </span>
            )}
            <div className="flex items-start justify-between mb-4">
              <div>
                <span className="text-xl mr-1">{pkg.platform === 'mobile' ? '📱' : '🖥'}</span>
                <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full
                  ${pkg.platform === 'mobile' ? 'bg-violet-50 text-violet-600' : 'bg-blue-50 text-blue-600'}`}>
                  {pkg.platform === 'mobile' ? 'Mobile' : 'Web'}
                </span>
              </div>
              {pkg.label && (
                <span className="text-[10px] font-bold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">{pkg.label}</span>
              )}
            </div>
            <h3 className="text-lg font-black text-gray-900">{pkg.name}</h3>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-black text-[#125d30]">R$ {pkg.price}</span>
              <span className="text-gray-400 text-sm font-medium">/ {pkg.duration} dias</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <BarChart2 size={12} className="text-gray-400" />
              <span className="text-xs font-bold text-gray-500">{pkg.impressoes} impressões</span>
            </div>
            <ul className="mt-5 space-y-2.5 flex-1">
              {pkg.features.map(f => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-gray-600 font-medium">
                  <CheckCircle2 size={15} className="text-[#125d30] shrink-0 mt-0.5" />
                  {f}
                </li>
              ))}
            </ul>
            <button
              onClick={() => router.push(`/portal/feirante/divulgar/criar?platform=${pkg.platform}&package=${pkg.id}`)}
              className={`mt-6 w-full py-3 rounded-[16px] font-bold text-sm transition-colors
                ${pkg.highlighted ? 'bg-[#125d30] text-white hover:bg-[#0e4a26]' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
            >
              Contratar
            </button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-4">
            <Monitor size={18} className="text-blue-600" />
            <h4 className="font-black text-gray-900">Formatos Web</h4>
          </div>
          <div className="flex flex-col gap-3">
            {WEB_SPECS.map(s => (
              <div key={s.label} className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <p className="text-sm font-bold text-gray-700">{s.label}</p>
                  <div className="mt-1.5 h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-400"
                      style={{ width: s.label === 'Hero Banner' ? '100%' : s.label === 'Sidebar' ? '25%' : '100%' }}
                    />
                  </div>
                </div>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${s.color}`}>{s.dims}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-4">
            <Smartphone size={18} className="text-violet-600" />
            <h4 className="font-black text-gray-900">Formatos Mobile</h4>
          </div>
          <div className="flex flex-col gap-3">
            {MOBILE_SPECS.map(s => (
              <div key={s.label} className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <p className="text-sm font-bold text-gray-700">{s.label}</p>
                  <div className="mt-1.5 h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-violet-400"
                      style={{ width: s.label === 'Story' ? '100%' : s.label === 'Card no Feed' ? '49%' : '47%' }}
                    />
                  </div>
                </div>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${s.color}`}>{s.dims}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
