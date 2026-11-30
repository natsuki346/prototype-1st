import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useLoad, useSession } from '../../app/context';
import { CameraView, useCamera } from '../../components/Camera';
import { Header, Page, Status, formatDate } from '../../components/ui';
import { ja } from '../../i18n/ja';
import { extractFeatures, preloadFaceModel, useFaceModelState } from '../../lib/faceExtractor';
import type { RecordInput } from '../../lib/types';

/** /parent → straight to the (first) person. */
export function ParentStart() {
  const { repo } = useSession();
  const { data, error, loading } = useLoad(() => repo.listMyPeople(), [repo]);
  if (data && data.length > 0) return <Navigate to={`/parent/${data[0].id}`} replace />;
  return (
    <>
      <Header mode="parent" />
      <Page>
        <Status loading={loading} error={error} />
        {data?.length === 0 && <p className="muted">{ja.parent.noPeople}</p>}
      </Page>
    </>
  );
}

const EMPTY: RecordInput = { signText: '', meaning: '', whatHelps: '' };
type Shot = { state: 'none' } | { state: 'reading' } | { state: 'ok'; features: number[] } | { state: 'noface' } | { state: 'error' };

/** The parent's one screen: camera + three fields. */
export function ParentRecordScreen() {
  const { personId = '' } = useParams();
  const { repo } = useSession();
  const nav = useNavigate();
  const people = useLoad(() => repo.listMyPeople(), [repo]);
  const [count, setCount] = useState<number | null>(null);
  const cam = useCamera();
  const model = useFaceModelState();
  const preparing = model === 'idle' || model === 'loading';
  const failed = model === 'error';
  const [shot, setShot] = useState<Shot>({ state: 'none' });
  const [form, setForm] = useState<RecordInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [skipped, setSkipped] = useState(false);
  const step: 'photo' | 'form' = shot.state === 'ok' || skipped ? 'form' : 'photo';

  useEffect(() => { preloadFaceModel(); }, []);
  // The "saved" message disappears on its own.
  useEffect(() => {
    if (!msg?.ok) return;
    const t = setTimeout(() => setMsg(null), 2500);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => { repo.listRecords(personId).then(r => setCount(r.length)).catch(() => undefined); }, [repo, personId]);

  async function capture() {
    const v = cam.videoRef.current;
    if (!v) return;
    cam.freeze();
    setMsg(null);
    setShot({ state: 'reading' });
    try {
      const features = await extractFeatures(v);
      if (features) setShot({ state: 'ok', features });
      else { setShot({ state: 'noface' }); cam.resume(); }
    } catch {
      setShot({ state: 'error' });
      cam.resume();
    }
  }

  function retake() { setShot({ state: 'none' }); setSkipped(false); cam.resume(); }

  const set = (k: keyof RecordInput) => (e: { target: { value: string } }) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form.signText.trim() || !form.meaning.trim()) { setMsg({ ok: false, text: ja.parent.required }); return; }
    setBusy(true);
    setMsg(null);
    try {
      await repo.addRecord(personId, { ...form, faceFeatures: shot.state === 'ok' ? shot.features : null });
      setForm(EMPTY);
      retake();
      setCount(c => (c ?? 0) + 1);
      setMsg({ ok: true, text: ja.parent.saved });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setMsg({ ok: false, text: ja.common.error });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header mode="parent" people={people.data ?? undefined} personId={personId} onPerson={id => nav(`/parent/${id}`)} />
      <Page>
        {msg?.ok && <p className="toast" role="status">{msg.text}</p>}

        {/* Step 1: photo first. The form appears only after the photo (or after choosing to skip it). */}
        <div className={step === 'form' ? 'camera-small' : ''}>
          <CameraView cam={cam} />
        </div>
        {step === 'photo' && (
          <>
            {shot.state === 'reading' ? (
              <p className="muted center">{ja.camera.reading}</p>
            ) : (
              <button className="huge" onClick={capture} disabled={cam.state !== 'on' || preparing}>
                {preparing ? ja.camera.preparing : failed ? ja.staff.again : ja.parent.capture}
              </button>
            )}
            {shot.state === 'noface' && <p className="error">{ja.camera.noFace}</p>}
            {(shot.state === 'error' || (failed && shot.state === 'none')) && <p className="error">{ja.camera.parentModelError}</p>}
            <button className="link center-link small" onClick={() => setSkipped(true)}>{ja.parent.skipPhoto}</button>
          </>
        )}

        {/* Step 2: what the parent sees in that moment */}
        {step === 'form' && (
          <>
            {shot.state === 'ok' ? (
              <p className="captured">{ja.camera.captured} <button className="link" onClick={retake}>{ja.camera.retake}</button></p>
            ) : (
              <p className="muted small">{ja.parent.noPhoto} <button className="link" onClick={retake}>{ja.parent.takePhoto}</button></p>
            )}
            <form className="stack" onSubmit={save}>
              <label>
                {ja.parent.signLabel}
                <input value={form.signText} onChange={set('signText')} maxLength={200} required placeholder={ja.parent.signHint} autoFocus />
              </label>
              <label>
                {ja.parent.meaningLabel}
                <textarea rows={2} value={form.meaning} onChange={set('meaning')} maxLength={1000} required placeholder={ja.parent.meaningHint} />
              </label>
              <label>
                {ja.parent.helpsLabel}
                <textarea rows={2} value={form.whatHelps} onChange={set('whatHelps')} maxLength={1000} placeholder={ja.parent.helpsHint} />
              </label>
              {msg && !msg.ok && <p className="error" role="alert">{msg.text}</p>}
              <button className="big" type="submit" disabled={busy}>{busy ? ja.common.saving : ja.common.save}</button>
            </form>
          </>
        )}
        <p className="muted small center">{ja.camera.privacy}</p>
        {count !== null && count > 0 && (
          <Link className="link center-link" to={`/parent/${personId}/records`}>{ja.parent.pastRecords(count)}</Link>
        )}
      </Page>
    </>
  );
}

/** Past records (secondary screen, for editing). */
export function ParentRecordList() {
  const { personId = '' } = useParams();
  const { repo } = useSession();
  const records = useLoad(() => repo.listRecords(personId), [repo, personId]);
  return (
    <>
      <Header title={ja.parent.pastTitle} back={`/parent/${personId}`} mode="parent" />
      <Page>
        <Status loading={records.loading} error={records.error} />
        <ul className="list">
          {records.data?.map(r => (
            <li key={r.id}>
              <Link className="row" to={`/parent/${personId}/edit/${r.id}`}>
                <strong>{r.faceFeatures ? '📷 ' : ''}{r.signText}</strong>
                <span className="muted clamp">{r.meaning}</span>
                <span className="muted small">{ja.common.updated} {formatDate(r.updatedAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Page>
    </>
  );
}

/** Edit text of an existing record (photo features stay as they are). */
export function ParentRecordEdit() {
  const { personId = '', recordId = '' } = useParams();
  const { repo } = useSession();
  const nav = useNavigate();
  const [form, setForm] = useState<RecordInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const backTo = `/parent/${personId}/records`;

  useEffect(() => {
    repo.getRecord(recordId).then(r => {
      if (r) setForm({ signText: r.signText, meaning: r.meaning, whatHelps: r.whatHelps });
    });
  }, [repo, recordId]);

  const set = (k: keyof RecordInput) => (e: { target: { value: string } }) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form.signText.trim() || !form.meaning.trim()) { setErr(ja.parent.required); return; }
    setBusy(true);
    try { await repo.updateRecord(recordId, form); nav(backTo); }
    catch { setErr(ja.common.error); setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(ja.parent.confirmDelete)) return;
    setBusy(true);
    try { await repo.deleteRecord(recordId); nav(backTo); }
    catch { setErr(ja.common.error); setBusy(false); }
  }

  return (
    <>
      <Header title={ja.parent.editTitle} back={backTo} mode="parent" />
      <Page>
        <form className="stack" onSubmit={save}>
          <label>{ja.parent.signLabel}<input value={form.signText} onChange={set('signText')} maxLength={200} required /></label>
          <label>{ja.parent.meaningLabel}<textarea rows={3} value={form.meaning} onChange={set('meaning')} maxLength={1000} required /></label>
          <label>{ja.parent.helpsLabel}<textarea rows={2} value={form.whatHelps} onChange={set('whatHelps')} maxLength={1000} /></label>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="big" type="submit" disabled={busy}>{busy ? ja.common.saving : ja.common.save}</button>
          <button type="button" className="danger" onClick={remove} disabled={busy}>{ja.common.delete}</button>
        </form>
      </Page>
    </>
  );
}
