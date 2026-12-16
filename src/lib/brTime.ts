// Datas no fuso de Brasília. Os servidores (Docker/Vercel) rodam em UTC: sem
// isso, "hoje" e o dia de cada venda viram o dia errado entre 21h e 00h.
const TZ = 'America/Sao_Paulo';
const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** "2026-10-19" — o dia de `d` no horário de Brasília. */
export function brDateKey(d: Date): string {
  return keyFmt.format(d);
}

/** "19/10" — rótulo do dia para gráficos. */
export function brDayLabel(d: Date): string {
  const k = brDateKey(d);
  return `${k.slice(8, 10)}/${k.slice(5, 7)}`;
}

/** "2026-10" — o mês de `d` no horário de Brasília. */
export function brMonthKey(d: Date): string {
  return brDateKey(d).slice(0, 7);
}
