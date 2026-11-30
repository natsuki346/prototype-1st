// Pure functions: turn a Face Landmarker result into a numeric vector, and compare vectors.
// No images here — only numbers. Kept free of MediaPipe imports so it is unit-testable.
import type { CareRecord } from './types';

/** Version tag stored with each vector. Vectors with a different tag are never compared. */
export const FEATURES_MODEL = 'mp-blendshapes52-pose3-v1';

/** Weight of head direction relative to the expression scores. */
const POSE_WEIGHT = 2;

export interface LandmarkerLike {
  faceBlendshapes?: { categories: { categoryName: string; score: number }[] }[];
  facialTransformationMatrixes?: { rows: number; columns: number; data: number[] }[];
}

/**
 * Vector = 52 expression scores (sorted by name, so order is stable)
 *        + head yaw/pitch/roll (scaled to about -1..1, weighted).
 * Expression scores describe movement (eyes closed, mouth open, brows down…),
 * not identity. Returns null when no face was found.
 */
export function toFeatureVector(res: LandmarkerLike): number[] | null {
  const cats = res.faceBlendshapes?.[0]?.categories;
  if (!cats || cats.length === 0) return null;
  const expr = [...cats]
    .sort((a, b) => a.categoryName.localeCompare(b.categoryName))
    .map(c => round(c.score));
  const pose = headPose(res.facialTransformationMatrixes?.[0]?.data);
  return [...expr, ...pose.map(a => round((a / (Math.PI / 2)) * POSE_WEIGHT))];
}

/**
 * Yaw, pitch, roll (radians) from a 4x4 transform (column-major).
 * The exact sign convention doesn't matter: parent and staff vectors use the same function.
 */
export function headPose(m?: number[]): [number, number, number] {
  if (!m || m.length < 16) return [0, 0, 0];
  const at = (r: number, c: number) => m[c * 4 + r];
  const yaw = Math.asin(clamp(-at(2, 0), -1, 1));
  const pitch = Math.atan2(at(2, 1), at(2, 2));
  const roll = Math.atan2(at(1, 0), at(0, 0));
  return [yaw, pitch, roll];
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Records with a comparable photo vector, closest first, with their similarity (for debug view). */
export function rankByFace(query: number[], records: CareRecord[]): { record: CareRecord; score: number }[] {
  return records
    .filter(r => r.faceFeatures && r.featuresModel === FEATURES_MODEL && r.faceFeatures.length === query.length)
    .map(record => ({ record, score: cosine(query, record.faceFeatures!) }))
    .sort((a, b) => b.score - a.score);
}

/** The k parent records whose photo vector is closest to the staff photo. */
export function topByFace(query: number[], records: CareRecord[], k = 3): CareRecord[] {
  return rankByFace(query, records).slice(0, k).map(x => x.record);
}

const round = (x: number) => Math.round(x * 1e4) / 1e4;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
