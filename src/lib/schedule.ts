// Horário de retirada/entrega: funções puras (sem I/O), usadas tanto pela
// Server Action (src/actions/checkout.ts) quanto direto no client
// (checkout/page.tsx), pra recalcular os horários quando o usuário troca a
// data selecionada no calendário — cada dia da semana pode ter uma janela
// diferente (ex: quarta tem um horário, sexta tem outro) e um intervalo de
// lote diferente (campo "Intervalo (min)" em Gestão de Feiras).

const DEFAULT_SLOTS = ['08:00 - 10:00', '10:00 - 12:00'];

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + (m || 0);
}

function toHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export function timeSlotsForRange(range: string | undefined | null, intervalMin?: number | null): string[] {
  if (!range || typeof range !== 'string' || !range.includes('-')) return DEFAULT_SLOTS;

  const [startStr, endStr] = range.split('-');
  const start = toMinutes(startStr);
  const end = toMinutes(endStr);
  const step = intervalMin && intervalMin > 0 ? intervalMin : 120;

  if (!(end > start)) return DEFAULT_SLOTS;

  const slots: string[] = [];
  for (let m = start; m < end; m += step) {
    slots.push(`${toHHMM(m)} - ${toHHMM(Math.min(m + step, end))}`);
  }
  return slots.length > 0 ? slots : DEFAULT_SLOTS;
}
