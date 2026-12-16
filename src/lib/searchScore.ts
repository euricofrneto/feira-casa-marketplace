/**
 * Sistema de pontuação para busca por relevância.
 *
 * Lógica de peso:
 *   – 1ª palavra buscada = peso 5, 2ª = 4, 3ª = 3, 4ª = 2, 5ª+ = 1
 *   – Match como palavra inteira no título  = peso × 2
 *   – Match como substring no título        = peso × 1
 *   – Match na descrição                    = ceil(peso / 2)
 *   – Bônus de pureza (+10): todos os tokens relevantes do título são
 *     cobertos pelos termos buscados (produto é "só sobre isso").
 */

const STOP = new Set([
  'de','da','do','dos','das','e','em','com','para','por',
  'o','a','os','as','um','uma','ao','na','no','nas','nos','às',
]);

export function normalizeSearch(s: string): string {
  return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export interface WordWeight {
  word: string;
  weight: number;
}

/** Converte uma query em array de {word, weight} ordenado por posição. */
export function buildWordWeights(rawQuery: string): WordWeight[] {
  const seen = new Set<string>();
  return rawQuery
    .trim()
    .split(/\s+/)
    .filter(w => w.length > 1)
    .map(w => normalizeSearch(w))
    .filter(w => w.length > 1)
    .reduce<WordWeight[]>((acc, word) => {
      if (!seen.has(word)) {
        seen.add(word);
        acc.push({ word, weight: Math.max(1, 5 - acc.length) });
      }
      return acc;
    }, []);
}

/** Calcula o score de um item (produto, feira, feirante) para a query dada. */
export function computeScore(
  title: string,
  extraFields: string[], // description, specialty, neighborhood, etc.
  wordWeights: WordWeight[],
): number {
  const t = normalizeSearch(title);
  const extra = extraFields.map(normalizeSearch).join(' ');
  let score = 0;

  for (const { word, weight } of wordWeights) {
    if (t.includes(word)) {
      const isWhole = new RegExp(`\\b${word}\\b`).test(t);
      score += isWhole ? weight * 2 : weight;
    } else if (extra.includes(word)) {
      score += Math.ceil(weight / 2);
    }
  }

  // Bônus de pureza: título é "só sobre" os termos buscados
  const titleTokens = t.split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));
  if (
    titleTokens.length > 0 &&
    titleTokens.every(tk => wordWeights.some(({ word }) => tk.includes(word) || word.includes(tk)))
  ) {
    score += 10;
  }

  return score;
}

/**
 * Filtra e ordena uma lista de itens pelo score de relevância.
 * Itens com score 0 são removidos quando há ao menos um item com score > 0.
 */
export function rankByRelevance<T>(
  items: T[],
  getTitle: (item: T) => string,
  getExtra: (item: T) => string[],
  rawQuery: string,
): T[] {
  if (!rawQuery.trim()) return items;
  const ww = buildWordWeights(rawQuery);
  if (ww.length === 0) return items;

  const scored = items.map(item => ({
    item,
    score: computeScore(getTitle(item), getExtra(item), ww),
  }));

  const hasMatch = scored.some(({ score }) => score > 0);
  return scored
    .filter(({ score }) => !hasMatch || score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}
