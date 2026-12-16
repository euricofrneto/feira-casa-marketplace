// Gerador de senha temporária para o fluxo de convite de equipe — usa
// crypto.getRandomValues (disponível no browser) em vez de Math.random, que
// não é adequado para gerar segredos.
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I/O para evitar confusão visual
const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%&*';

export function generateTempPassword(length = 12): string {
  const all = UPPER + LOWER + DIGITS + SYMBOLS;
  const pick = (chars: string) => chars[randomIndex(chars.length)];

  const required = [pick(UPPER), pick(LOWER), pick(DIGITS), pick(SYMBOLS)];
  const rest = Array.from({ length: length - required.length }, () => pick(all));
  const combined = [...required, ...rest];

  // Embaralha para não deixar os 4 caracteres obrigatórios sempre no início.
  for (let i = combined.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }
  return combined.join('');
}

function randomIndex(max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}
