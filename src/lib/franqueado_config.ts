// Tipo e valor padrão das Configurações Globais de Franquia — extraído de
// src/actions/admin_settings.ts porque um arquivo 'use server' só pode
// exportar funções async (Next.js proíbe exportar objetos/consts dali).

export type FranqueadoConfig = {
  royaltyRate: number;
  newFeiranteBonus: number;
  deliveryRadiusKm: number;
  maxOrdersPerHour: number;
  autoApproval: boolean;
  whatsappNotify: boolean;
  regionalRangeControl: boolean;
  mandatoryBackgroundCheck: boolean;
};

export const DEFAULT_FRANQUEADO_CONFIG: FranqueadoConfig = {
  royaltyRate: 5,
  newFeiranteBonus: 500,
  deliveryRadiusKm: 15,
  maxOrdersPerHour: 200,
  autoApproval: false,
  whatsappNotify: true,
  regionalRangeControl: true,
  mandatoryBackgroundCheck: true,
};
