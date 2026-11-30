import { describe, expect, it } from 'vitest';
import { normalize, rankRecords, similarity } from './textMatch';
import type { CareRecord } from './types';

const rec = (id: string, signText: string, meaning = '', whatHelps = ''): CareRecord =>
  ({ id, personId: 'p', signText, meaning, whatHelps, faceFeatures: null, featuresModel: null, createdAt: '', updatedAt: '' });

const records = [
  rec('eyes', '目をこすって、頭を左に向ける', '眠いとき'),
  rec('bite', '手を口に持っていき、指をかむ', 'お腹がすいた'),
  rec('rock', '体を前後にゆらし、声が大きくなる', '音が大きすぎる', 'イヤーマフ'),
  rec('clap', '笑顔で手をたたく', 'うれしい'),
];

describe('normalize', () => {
  it('folds width, katakana and punctuation', () => {
    expect(normalize('ＡＢＣ　カタカナ、。')).toBe('abcかたかな');
  });
});

describe('similarity', () => {
  it('is 1 when the text contains the query', () => {
    expect(similarity('目をこす', '目をこすって、頭を左に向ける')).toBe(1);
  });
  it('is 0 for unrelated text', () => {
    expect(similarity('笑顔', '指をかむ')).toBe(0);
  });
});

describe('rankRecords', () => {
  it('finds the right sign from partial wording', () => {
    expect(rankRecords('目こすってる', records)[0].record.id).toBe('eyes');
    expect(rankRecords('指を噛む　かむ', records)[0].record.id).toBe('bite');
    expect(rankRecords('ゆらゆら体をゆらしている', records)[0].record.id).toBe('rock');
  });
  it('matches katakana input against hiragana records', () => {
    expect(rankRecords('ユラシ', records)[0].record.id).toBe('rock');
  });
  it('uses the parent meaning/helps text as a weaker signal', () => {
    expect(rankRecords('イヤーマフ', records)[0].record.id).toBe('rock');
  });
  it('returns everything unranked for an empty query', () => {
    expect(rankRecords('  ', records)).toHaveLength(4);
  });
  it('returns nothing when nothing is close', () => {
    expect(rankRecords('くしゃみ', records)).toEqual([]);
  });
});
