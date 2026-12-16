'use client';

import React, { useState } from 'react';
import { Megaphone, UploadCloud, CheckCircle2, Image as ImageIcon, Trash2 } from 'lucide-react';

export default function MarketingAdminPage() {
  const [isUploading, setIsUploading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [currentBanner, setCurrentBanner] = useState<string | null>(
    'https://images.unsplash.com/photo-1608686207856-001b95cf60ca?q=80&w=1200&auto=format&fit=crop'
  );

  const handleSimulateUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setIsUploading(true);
      setSuccess(false);
      
      // Simula um upload para o bucket
      setTimeout(() => {
        const file = e.target.files![0];
        const imageUrl = URL.createObjectURL(file);
        setCurrentBanner(imageUrl);
        setIsUploading(false);
        setSuccess(true);
        
        setTimeout(() => setSuccess(false), 3000);
      }, 1500);
    }
  };

  const handleRemoveBanner = () => {
    setCurrentBanner(null);
  };

  return (
    <div className="p-8 max-w-5xl mx-auto animate-in fade-in duration-500 font-['Plus_Jakarta_Sans']">
      
      <div className="mb-10">
        <h1 className="text-[32px] font-black text-[#1b1c19] tracking-tight flex items-center gap-3">
          <Megaphone className="text-[#0e6b17]" size={36} />
          Marketing & Comunicação
        </h1>
        <p className="text-[#707a6f] font-medium mt-2 text-lg">
          Gerencie os banners e campanhas que aparecem para os compradores na página inicial.
        </p>
      </div>

      <div className="bg-white rounded-[32px] border border-[#bfc9bd]/30 shadow-sm p-8">
        
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-xl font-black text-[#1b1c19]">Banner Principal (Comprador)</h2>
            <p className="text-sm font-medium text-[#707a6f] mt-1">
              Esta imagem será exibida no topo do painel de todos os clientes. Tamanho recomendado: 1200x300px.
            </p>
          </div>
          {success && (
            <div className="bg-green-50 text-green-700 px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-bold animate-in fade-in slide-in-from-right-4">
              <CheckCircle2 size={16} /> Banner atualizado!
            </div>
          )}
        </div>

        {/* Current Banner Preview */}
        <div className="mb-8">
          <div className="w-full h-[240px] rounded-[24px] border-2 border-dashed border-[#bfc9bd] bg-[#fbfaf5] overflow-hidden flex flex-col items-center justify-center relative group">
            {currentBanner ? (
              <>
                <img src={currentBanner} alt="Banner atual" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4">
                  <label className="bg-white text-[#1b1c19] px-6 py-3 rounded-xl font-black text-sm flex items-center gap-2 cursor-pointer hover:bg-gray-100 transition-colors">
                    <UploadCloud size={18} /> Trocar Imagem
                    <input type="file" accept="image/*" className="hidden" onChange={handleSimulateUpload} disabled={isUploading} />
                  </label>
                  <button 
                    onClick={handleRemoveBanner}
                    className="bg-red-500 text-white px-6 py-3 rounded-xl font-black text-sm flex items-center gap-2 hover:bg-red-600 transition-colors"
                  >
                    <Trash2 size={18} /> Remover
                  </button>
                </div>
              </>
            ) : (
              <label className="flex flex-col items-center justify-center cursor-pointer w-full h-full hover:bg-[#f0f0e8] transition-colors">
                <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4 text-[#0e6b17]">
                  <ImageIcon size={28} />
                </div>
                <span className="font-black text-[#1b1c19] text-lg">Clique para fazer upload</span>
                <span className="text-[#707a6f] font-medium text-sm mt-1">JPG, PNG ou GIF até 5MB</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleSimulateUpload} disabled={isUploading} />
              </label>
            )}

            {isUploading && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex flex-col items-center justify-center z-20">
                <div className="w-12 h-12 border-4 border-[#bfc9bd] border-t-[#0e6b17] rounded-full animate-spin mb-4" />
                <span className="font-black text-[#0e6b17]">Enviando imagem...</span>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
