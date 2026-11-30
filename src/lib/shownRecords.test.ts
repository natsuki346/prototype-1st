import { describe, expect, it } from 'vitest';
import { listedIds } from './shownRecords';

const list = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}` }));

describe('listedIds', () => {
  it('logs every listed record in order, not only the chosen one', () => {
    expect(listedIds(list(3), 'r2')).toEqual(['r1', 'r2', 'r3']);
  });

  it('logs only the top 10 of a long list', () => {
    expect(listedIds(list(12))).toEqual(list(10).map(r => r.id));
    expect(listedIds(list(12), 'r10')).toHaveLength(10);
  });

  it('adds a chosen record from below the top 10', () => {
    expect(listedIds(list(12), 'r12')).toEqual([...list(10).map(r => r.id), 'r12']);
  });
});
