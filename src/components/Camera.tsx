import { useCallback, useEffect, useRef, useState } from 'react';
import { ja } from '../i18n/ja';

type CamState = 'starting' | 'on' | 'denied';

/**
 * Live camera preview. The stream is shown in a <video> element only:
 * it is never recorded, drawn to a canvas, saved or uploaded.
 */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CamState>('starting');
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');

  useEffect(() => {
    let cancelled = false;
    setState('starting');
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing, width: { ideal: 640 } }, audio: false })
      .then(stream => {
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) { v.srcObject = stream; v.play().catch(() => undefined); }
        setState('on');
      })
      .catch(() => { if (!cancelled) setState('denied'); });
    if (!navigator.mediaDevices) setState('denied');
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };
  }, [facing]);

  const flip = useCallback(() => setFacing(f => (f === 'environment' ? 'user' : 'environment')), []);
  /** Freeze the preview on the current frame (display only) / resume. */
  const freeze = useCallback(() => videoRef.current?.pause(), []);
  const resume = useCallback(() => { videoRef.current?.play().catch(() => undefined); }, []);

  return { videoRef, state, flip, freeze, resume, mirrored: facing === 'user' };
}

export function CameraView({ cam }: { cam: ReturnType<typeof useCamera> }) {
  return (
    <div className="camera">
      <video ref={cam.videoRef} playsInline muted autoPlay className={cam.mirrored ? 'mirror' : ''} />
      {cam.state === 'starting' && <div className="camera-msg">{ja.camera.starting}</div>}
      {cam.state === 'denied' && <div className="camera-msg">{ja.camera.denied}</div>}
      {cam.state === 'on' && <button className="flip" onClick={cam.flip} aria-label={ja.camera.flip}>⟲</button>}
    </div>
  );
}
