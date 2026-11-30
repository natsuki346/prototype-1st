import { describe, expect, it } from 'vitest';
import { FEATURES_MODEL, cosine, headPose, toFeatureVector, topByFace } from './faceVector';
import type { CareRecord } from './types';

const NAMES = Array.from({ length: 52 }, (_, i) => `shape${String(i).padStart(2, '0')}`);
const blend = (over: Record<number, number> = {}) => ({
  faceBlendshapes: [{ categories: NAMES.map((n, i) => ({ categoryName: n, score: over[i] ?? 0.05 })).reverse() }],
});
const rotY = (rad: number) => {
  // column-major 4x4 rotation about Y
  const c = Math.cos(rad), s = Math.sin(rad);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
};

describe('toFeatureVector', () => {
  it('returns null when no face', () => {
    expect(toFeatureVector({ faceBlendshapes: [] })).toBeNull();
  });
  it('is 52 scores + 3 pose values, in a stable order', () => {
    const v = toFeatureVector(blend({ 3: 0.9 }))!;
    expect(v).toHaveLength(55);
    expect(v[3]).toBe(0.9); // sorted by name even though input was reversed
  });
  it('captures head turn', () => {
    const left = headPose(rotY(0.6));
    const right = headPose(rotY(-0.6));
    expect(Math.abs(left[0])).toBeCloseTo(0.6, 5);
    expect(Math.sign(left[0])).toBe(-Math.sign(right[0]));
  });
});

describe('topByFace', () => {
  const rec = (id: string, v: number[] | null, model = FEATURES_MODEL): CareRecord => ({
    id, personId: 'p', signText: id, meaning: '', whatHelps: '', createdAt: '', updatedAt: '',
    faceFeatures: v, featuresModel: v ? model : null,
  });
  const eyesClosed = toFeatureVector(blend({ 10: 0.9, 11: 0.9 }))!;
  const mouthOpen = toFeatureVector(blend({ 25: 0.8 }))!;
  const turnLeft = toFeatureVector({ ...blend(), facialTransformationMatrixes: [{ rows: 4, columns: 4, data: rotY(0.7) }] })!;
  const records = [rec('eyes', eyesClosed), rec('mouth', mouthOpen), rec('turn', turnLeft), rec('textOnly', null),
    rec('oldModel', eyesClosed, 'other-v0')];

  it('puts the closest record first and returns at most 3', () => {
    const q = toFeatureVector(blend({ 10: 0.8, 11: 0.85 }))!;
    const top = topByFace(q, records);
    expect(top[0].id).toBe('eyes');
    expect(top).toHaveLength(3);
  });
  it('head direction alone can decide the match', () => {
    const q = toFeatureVector({ ...blend(), facialTransformationMatrixes: [{ rows: 4, columns: 4, data: rotY(0.6) }] })!;
    expect(topByFace(q, records)[0].id).toBe('turn');
  });
  it('ignores records without photo or from another model version', () => {
    const ids = topByFace(eyesClosed, records, 10).map(r => r.id);
    expect(ids).not.toContain('textOnly');
    expect(ids).not.toContain('oldModel');
  });
  it('cosine is 1 for identical vectors', () => {
    expect(cosine(eyesClosed, eyesClosed)).toBeCloseTo(1, 10);
  });
});
