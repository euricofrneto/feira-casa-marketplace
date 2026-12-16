'use client';

import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import type { CartItem } from '@/context/CartContext';

interface FairConflictModalProps {
  conflictingItems: CartItem[];
  onCancel: () => void;
  onReplace: () => void;
}

export default function FairConflictModal({ conflictingItems, onCancel, onReplace }: FairConflictModalProps) {
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onCancel}>
      <div className="bg-white w-full max-w-md rounded-[24px] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between px-6 pt-6">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <AlertTriangle size={22} />
          </div>
          <button onClick={onCancel} className="text-gray-400 hover:text-gray-700 p-1.5 rounded-full hover:bg-gray-100 transition-all">
            <X size={18} />
          </button>
        </div>
        <div className="px-6 pt-4 pb-2">
          <h3 className="text-lg font-extrabold text-gray-900">Você está comprando de um feirante diferente</h3>
          <p className="text-sm text-gray-500 mt-1.5 leading-relaxed">
            Seu carrinho já tem item(ns) de outra feira/região. Misturar feirantes de CEPs diferentes gera 2 fretes separados — escolha uma opção:
          </p>
        </div>
        <div className="px-6 pb-2 max-h-48 overflow-y-auto space-y-2">
          {conflictingItems.map((item) => (
            <div key={item.id} className="flex items-center gap-3 bg-gray-50 border border-gray-100 rounded-xl p-2.5">
              <img src={item.imageUrl} alt={item.title} className="w-10 h-10 rounded-lg object-cover shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-gray-800 truncate">{item.title}</p>
                <p className="text-xs text-gray-500 truncate">{item.producer}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="p-6 pt-4 flex flex-col gap-2.5">
          <button
            onClick={onReplace}
            className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold text-sm py-3.5 rounded-2xl transition-all"
          >
            <Trash2 size={16} /> Esvaziar carrinho e adicionar este item
          </button>
          <button
            onClick={onCancel}
            className="w-full text-sm font-bold text-gray-500 hover:text-gray-700 py-2"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
