// Japanese-friendly text ranking for "find the parent's record by sign".
// Japanese has no spaces, so we compare character bigrams (Dice coefficient)
// after normalising width, case and katakana→hiragana. Also used in milestone 3
// as the fallback when there is no photo.
import type { CareRecord } from './types';

export function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    // katakana → hiragana
    .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    // drop punctuation and whitespace
    .replace(/[\s、。，．,.!?！？・「」『』（）()［］\[\]〜~ー-]/g, '');
}

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  if (s.length === 1) m.set(s, 1);
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

/** 0..1 similarity of the query to a text. Containing the whole query scores highest. */
export function similarity(query: string, text: string): number {
  const q = normalize(query);
  const t = normalize(text);
  if (!q || !t) return 0;
  if (t.includes(q)) return 1;
  const a = bigrams(q);
  const b = bigrams(t);
  let overlap = 0;
  let sizeA = 0;
  let sizeB = 0;
  a.forEach(n => (sizeA += n));
  b.forEach(n => (sizeB += n));
  a.forEach((n, g) => (overlap += Math.min(n, b.get(g) ?? 0)));
  // Share of the query found in the text matters more than text length
  const coverage = overlap / sizeA;
  const dice = (2 * overlap) / (sizeA + sizeB);
  return 0.7 * coverage + 0.3 * dice;
}

export interface Ranked { record: CareRecord; score: number }

/**
 * Rank records against a query. The sign text counts most; the parent's
 * meaning/what-helps text counts a little (staff may type what they see in other words).
 */
export function rankRecords(query: string, records: CareRecord[], minScore = 0.25): Ranked[] {
  if (!normalize(query)) return records.map(record => ({ record, score: 0 }));
  return records
    .map(record => ({
      record,
      score: Math.max(
        similarity(query, record.signText),
        0.6 * similarity(query, `${record.meaning}${record.whatHelps}`),
      ),
    }))
    .filter(r => r.score >= minScore)
    .sort((a, b) => b.score - a.score);
}
