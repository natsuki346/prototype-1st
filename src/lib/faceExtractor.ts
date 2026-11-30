// Runs MediaPipe Face Landmarker on the device, directly on the live <video> frame.
// The frame is never drawn to a canvas, encoded, saved or uploaded. Only the vector leaves this file.
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { useSyncExternalStore } from 'react';
import { toFeatureVector } from './faceVector';
import { clearModelCache, loadModelFile } from './modelCache';
import { RetryLoader, type LoadState } from './retryLoader';

// The WASM runtime is copied into public/mediapipe at install time (scripts/copy-mediapipe.mjs).
const WASM_BASE = `${import.meta.env.BASE_URL}mediapipe`;
// Model: self-hosted copy if present (npm run fetch-model), else Google's public model file.
// Only the model is downloaded; no camera data is sent anywhere.
const MODEL_PATHS = [
  `${import.meta.env.BASE_URL}models/face_landmarker.task`,
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
];

/** Runtime + model are about 18 MB, so allow for slow Wi-Fi before reporting an error. */
const LOAD_TIMEOUT_MS = 90_000;

/** Developer info about the last extraction (numbers and names only — never image data). */
export interface ExtractDebug { ms: number; model: string; faceFound: boolean; topShapes: { name: string; score: number }[] }
let loadedModel = '';
let lastDebug: ExtractDebug | null = null;
export const getLastDebug = () => lastDebug;

async function load(): Promise<FaceLandmarker> {
  const [fileset, model] = await Promise.all([
    FilesetResolver.forVisionTasks(WASM_BASE),
    loadModelFile(MODEL_PATHS),
  ]);
  const source = `${model.url.startsWith('http') ? 'google' : 'local'}${model.fromCache ? ' (cached)' : ''}`;
  let lastErr: unknown;
  for (const delegate of ['GPU', 'CPU'] as const) {
    let lm: FaceLandmarker | undefined;
    try {
      lm = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: model.bytes, delegate },
        runningMode: 'IMAGE',
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });
      await warmUp(lm);
      loadedModel = `${source} / ${delegate}`;
      return lm;
    } catch (e) {
      lastErr = e;
      lm?.close();
    }
  }
  await clearModelCache();
  throw lastErr;
}

/**
 * The first detect() is slow (measured: about 0.15 s on a Mac's GPU, 3 s with software rendering),
 * so run it once before the user taps. The input is a blank image made here: no camera frame is used.
 * detect() blocks the page while it runs, so let 「準備中…」 appear first. requestIdleCallback was
 * measured and doesn't help: detect() is one call that can't be split or interrupted.
 */
async function warmUp(lm: FaceLandmarker): Promise<void> {
  await new Promise(r => setTimeout(r, 50));
  lm.detect(new ImageData(64, 64));
}

const faceModel = new RetryLoader(load, LOAD_TIMEOUT_MS);

/** Start loading and warming up the model (at login), or try again after a failure. */
export function preloadFaceModel(): void {
  if (demoFake()) return;
  faceModel.get().catch(() => undefined); // shown to the user through useFaceModelState
}

const getFaceModelState = (): LoadState => (demoFake() ? 'ready' : faceModel.getState());

/** For the capture buttons: is the face model loading, ready, or failed? */
export function useFaceModelState(): LoadState {
  return useSyncExternalStore(faceModel.subscribe, getFaceModelState);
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
  const lm = await faceModel.get();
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
