// Copies the MediaPipe WASM runtime into public/ so the app never loads code from a CDN.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
const src = 'node_modules/@mediapipe/tasks-vision/wasm';
if (existsSync(src)) {
  mkdirSync('public/mediapipe', { recursive: true });
  cpSync(src, 'public/mediapipe', { recursive: true });
}
