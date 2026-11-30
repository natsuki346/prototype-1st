// Runs MediaPipe Face Landmarker on the device, directly on the live <video> frame.
// The frame is never drawn to a canvas, encoded, saved or uploaded. Only the vector leaves this file.
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { toFeatureVector } from './faceVector';

// The WASM runtime is copied into public/mediapipe at install time (scripts/copy-mediapipe.mjs).
const WASM_BASE = `${import.meta.env.BASE_URL}mediapipe`;
// Model: self-hosted copy if present (npm run fetch-model), else Google's public model file.
// Only the model is downloaded; no camera data is sent anywhere.
const MODEL_PATHS = [
  `${import.meta.env.BASE_URL}models/face_landmarker.task`,
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
];

let landmarker: Promise<FaceLandmarker> | null = null;

/** Developer info about the last extraction (numbers and names only — never image data). */
export interface ExtractDebug { ms: number; model: string; faceFound: boolean; topShapes: { name: string; score: number }[] }
let loadedModel = '';
let lastDebug: ExtractDebug | null = null;
export const getLastDebug = () => lastDebug;

/** Use the self-hosted model only if it exists (avoids failed requests on a fresh install). */
async function modelPaths(): Promise<string[]> {
  try {
    const res = await fetch(MODEL_PATHS[0], { method: 'HEAD' });
    const type = res.headers.get('content-type') ?? '';
    if (res.ok && !type.includes('text/html')) return MODEL_PATHS;
  } catch { /* fall through */ }
  return MODEL_PATHS.slice(1);
}

async function load(): Promise<FaceLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  let lastErr: unknown;
  for (const modelAssetPath of await modelPaths()) {
    for (const delegate of ['GPU', 'CPU'] as const) {
      try {
        loadedModel = `${modelAssetPath.startsWith('http') ? 'google' : 'local'} / ${delegate}`;
        return await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath, delegate },
          runningMode: 'IMAGE',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });
      } catch (e) { lastErr = e; }
    }
  }
  throw lastErr;
}

/** Start loading early (e.g. when the camera screen opens) so the first tap is fast. */
export function preloadFaceModel(): void {
  if (demoFake()) return;
  if (!landmarker) landmarker = load();
  landmarker.catch(() => { landmarker = null; });
}

/** Numeric features of the face currently in the video, or null if no face was found. */
export async function extractFeatures(video: HTMLVideoElement): Promise<number[] | null> {
  const t0 = performance.now();
  const fake = demoFake();
  if (fake) {
    const v = fake();
    lastDebug = { ms: Math.round(performance.now() - t0), model: 'fake (test)', faceFound: !!v, topShapes: [] };
    return v;
  }
  if (!landmarker) landmarker = load();
  const lm = await landmarker;
  const res = lm.detect(video);
  const vector = toFeatureVector(res);
  const cats = res.faceBlendshapes?.[0]?.categories ?? [];
  lastDebug = {
    ms: Math.round(performance.now() - t0),
    model: loadedModel,
    faceFound: !!vector,
    topShapes: [...cats].sort((a, b) => b.score - a.score).slice(0, 5)
      .map(c => ({ name: c.categoryName, score: Math.round(c.score * 100) / 100 })),
  };
  return vector;
}

/** Demo builds only: browser tests can inject a fake extractor (no camera model offline). */
function demoFake(): (() => number[] | null) | null {
  if (import.meta.env.VITE_DEMO !== '1') return null;
  return (window as unknown as { __abilityFakeFace?: () => number[] | null }).__abilityFakeFace ?? null;
}
