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

async function load(): Promise<FaceLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  let lastErr: unknown;
  for (const modelAssetPath of MODEL_PATHS) {
    for (const delegate of ['GPU', 'CPU'] as const) {
      try {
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
  const fake = demoFake();
  if (fake) return fake();
  if (!landmarker) landmarker = load();
  const lm = await landmarker;
  return toFeatureVector(lm.detect(video));
}

/** Demo builds only: browser tests can inject a fake extractor (no camera model offline). */
function demoFake(): (() => number[] | null) | null {
  if (import.meta.env.VITE_DEMO !== '1') return null;
  return (window as unknown as { __abilityFakeFace?: () => number[] | null }).__abilityFakeFace ?? null;
}
