import React from 'react';
import { Megaphone } from 'lucide-react';

export default function DivulgarLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="p-4 sm:p-8 pb-32 max-w-5xl">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight flex items-center gap-2 sm:gap-3">
          <Megaphone className="text-[#125d30] shrink-0" size={28} />
          Divulgue Sua Loja
        </h1>
        <p className="text-gray-500 font-medium mt-1 text-sm sm:text-base">
          Crie banners e anúncios para promover sua banca no Feira.Casa.
        </p>
      </div>

      <div className="bg-white rounded-[20px] sm:rounded-[28px] border border-gray-100 shadow-sm p-4 sm:p-8">
        {children}
      </div>
    </div>
  );
}
