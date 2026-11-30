import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLoad, useSession } from '../../app/context';
import { CameraView, useCamera } from '../../components/Camera';
import { Header, Page, RecordCard, Status } from '../../components/ui';
import { ja } from '../../i18n/ja';
import { extractFeatures, getLastDebug, preloadFaceModel, useFaceModelState, type ExtractDebug } from '../../lib/faceExtractor';
import { rankByFace } from '../../lib/faceVector';
import type { Repo } from '../../lib/repo';
import { listedIds } from '../../lib/shownRecords';
import { rankRecords } from '../../lib/textMatch';
import type { CareRecord, InputMode, LookupResult } from '../../lib/types';

// ---------------------------------------------------------------------------
// Logging helpers: every attempt is logged when it starts, and its outcome is
// written when it ends. Logging must never block or slow down care.
// ---------------------------------------------------------------------------

function startLog(repo: Repo, personId: string, mode: InputMode, id?: string): Promise<string | null> {
  return repo.startLookup(personId, mode, id).catch(() => null);
}

/** Log ids of no-photo visits already written (a visit survives opening a record and coming back). */
const startedListLogs = new Set<string>();

function finishLog(repo: Repo, logId: Promise<string | null> | string | null, r: LookupResult): void {
  Promise.resolve(logId)
    .then(id => (id ? repo.finishLookup(id, r) : undefined))
    .catch(() => undefined);
}

/** /staff → straight to the first person. */
export function StaffStart() {
  const { repo } = useSession();
  const { data, error, loading } = useLoad(() => repo.listPeople(), [repo]);
  if (data && data.length > 0) return <Navigate to={`/staff/${data[0].id}`} replace />;
  return (
    <>
      <Header mode="staff" />
      <Page>
        <Status loading={loading} error={error} />
        {data?.length === 0 && <p className="muted">{ja.staff.noPeople}</p>}
      </Page>
    </>
  );
}

type View =
  | { v: 'camera' }
  | { v: 'reading' }
  | { v: 'results'; shown: CareRecord[]; scores: Record<string, number> }
  | { v: 'noface' }
  | { v: 'error' }
  | { v: 'done' };

/** The staff's one screen: camera + 「様子が変わった」 → up to 3 parent records → choose. */
export function StaffCameraScreen() {
  const { personId = '' } = useParams();
  const { repo } = useSession();
  const nav = useNavigate();
  const people = useLoad(() => repo.listPeople(), [repo]);
  const records = useLoad(() => repo.listRecords(personId), [repo, personId]);
  const cam = useCamera();
  const model = useFaceModelState();
  const preparing = model === 'idle' || model === 'loading';
  const failed = model === 'error';
  const [view, setView] = useState<View>({ v: 'camera' });
  const logRef = useRef<Promise<string | null> | null>(null);
  const [searchParams] = useSearchParams();
  // Developer-only panel: add ?debug=1 to the URL (before or after the #)
  const debug = searchParams.get('debug') === '1' || new URLSearchParams(window.location.search).get('debug') === '1';
  const [dbg, setDbg] = useState<ExtractDebug | null>(null);

  useEffect(() => { preloadFaceModel(); }, []);
  useEffect(() => { setView({ v: 'camera' }); }, [personId]);
  // Results replace the camera: start at the top, so the heading isn't behind the sticky bar.
  useLayoutEffect(() => { if (view.v === 'results') window.scrollTo(0, 0); }, [view.v]);

  const withPhoto = (records.data ?? []).filter(r => r.faceFeatures).length;

  async function capture() {
    const video = cam.videoRef.current;
    if (!video) return;
    cam.freeze();
    setView({ v: 'reading' });
    // Every tap is one attempt, whatever happens next.
    const log = startLog(repo, personId, 'photo');
    logRef.current = log;
    try {
      const features = await extractFeatures(video);
      setDbg(getLastDebug());
      if (!features) {
        finishLog(repo, log, { shownRecordIds: [], chosenRecordId: null, outcome: 'no_face' });
        setView({ v: 'noface' });
        cam.resume();
        return;
      }
      const ranked = rankByFace(features, records.data ?? []).slice(0, 3);
      if (ranked.length === 0) {
        finishLog(repo, log, { shownRecordIds: [], chosenRecordId: null, outcome: 'no_records' });
      }
      setView({
        v: 'results',
        shown: ranked.map(x => x.record),
        scores: Object.fromEntries(ranked.map(x => [x.record.id, x.score])),
      });
    } catch {
      finishLog(repo, log, { shownRecordIds: [], chosenRecordId: null, outcome: 'error' });
      setView({ v: 'error' });
      cam.resume();
    }
  }

  function choose(shown: CareRecord[], chosen: CareRecord | null) {
    finishLog(repo, logRef.current, {
      shownRecordIds: shown.map(r => r.id),
      chosenRecordId: chosen?.id ?? null,
      outcome: chosen ? 'chosen' : 'none_fit',
    });
    setView({ v: 'done' });
    setTimeout(() => { setView({ v: 'camera' }); cam.resume(); }, 1500);
  }

  /** Back to the camera. With no records shown, the attempt is already logged as no_records. */
  function again(shown: CareRecord[]) {
    if (shown.length > 0) {
      finishLog(repo, logRef.current, {
        shownRecordIds: shown.map(r => r.id), chosenRecordId: null, outcome: 'retake',
      });
    }
    setView({ v: 'camera' });
    cam.resume();
  }

  const showCamera = view.v === 'camera' || view.v === 'reading' || view.v === 'noface' || view.v === 'error';
  const loadFailed = failed && view.v === 'camera';
  // With a message on screen, make room so the retry button needs no scrolling on small phones.
  const compact = view.v === 'noface' || view.v === 'error' || loadFailed;

  return (
    <>
      <Header mode="staff" people={people.data ?? undefined} personId={personId} onPerson={id => nav(`/staff/${id}`)} />
      <Page>
        <div className={showCamera ? (compact ? 'camera-retry' : '') : 'hidden'}>
          <CameraView cam={cam} />
        </div>

        {view.v === 'reading' && <p className="muted center">{ja.camera.reading}</p>}
        {view.v === 'noface' && <p className="error retry-msg">{ja.camera.noFace}</p>}
        {(view.v === 'error' || loadFailed) && <p className="error retry-msg">{ja.camera.modelError}</p>}
        {/* The capture button stays available after "no face" and after an error, so staff can retry. */}
        {(view.v === 'camera' || view.v === 'noface' || view.v === 'error') && (
          <button className={compact ? 'huge compact' : 'huge'} onClick={capture} disabled={cam.state !== 'on' || preparing}>
            {preparing ? ja.camera.preparing : view.v === 'camera' && !failed ? ja.staff.somethingChanged : ja.staff.again}
          </button>
        )}

        {view.v === 'results' && (
          <>
            <h2 className="results-title">{ja.staff.results}</h2>
            {/* Answers first, so 「どれも当てはまらない」 is never below the fold. */}
            <div className="result-actions">
              {view.shown.length > 0 && (
                <button className="secondary" onClick={() => choose(view.shown, null)}>{ja.staff.noneFit}</button>
              )}
              <button className="secondary" onClick={() => again(view.shown)}>{ja.staff.again}</button>
            </div>
            {view.shown.length === 0 && <p className="muted">{ja.staff.noPhotoRecords}</p>}
            {view.shown.map(r => (
              <RecordCard key={r.id} record={r}>
                {debug && <code className="debug">similarity {view.scores[r.id]?.toFixed(3)} · id {r.id}</code>}
                <button className="big" onClick={() => choose(view.shown, r)}>{ja.staff.choose}</button>
              </RecordCard>
            ))}
            <p className="note">{ja.staff.note}</p>
          </>
        )}

        {view.v === 'done' && <p className="toast big-toast" role="status">{ja.staff.thanks}</p>}

        {view.v !== 'done' && (
          <button className="secondary" onClick={() => nav(`/staff/${personId}/signs?log=${crypto.randomUUID()}`)}>
            {ja.staff.withoutPhoto}{records.data && withPhoto === 0 && records.data.length > 0 ? ja.staff.noPhotoRecordsShort : ''}
          </button>
        )}

        {debug && (
          <pre className="debug">
            {`DEBUG
records: ${records.data?.length ?? 0} (with photo: ${withPhoto})
${dbg ? `face found: ${dbg.faceFound}
extract: ${dbg.ms} ms
model: ${dbg.model}
top shapes: ${dbg.topShapes.map(t => `${t.name} ${t.score}`).join(', ') || '-'}` : 'no capture yet'}`}
          </pre>
        )}
      </Page>
    </>
  );
}

/** Fallback without photo: type what you see, or pick from the list. Opening this screen is one attempt. */
export function StaffSignList() {
  const { personId = '' } = useParams();
  const { repo } = useSession();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const logId = params.get('log');
  const records = useLoad(() => repo.listRecords(personId), [repo, personId]);

  // One log row per visit. The id is made when the button is tapped and kept in the URL,
  // so it survives opening a record and coming back, and never races with typing.
  useEffect(() => {
    if (!logId || startedListLogs.has(logId)) return;
    startedListLogs.add(logId);
    startLog(repo, personId, 'list', logId);
  }, [repo, personId, logId]);

  const ranked = useMemo(() => rankRecords(q, records.data ?? []), [q, records.data]);
  const hasQuery = q.trim().length > 0;
  const rankedIds = new Set(ranked.map(r => r.record.id));
  const rest = hasQuery ? (records.data ?? []).filter(r => !rankedIds.has(r.id)) : [];
  const mode: InputMode = hasQuery ? 'text' : 'list';
  const listed = [...ranked.map(x => x.record), ...rest];

  function setQuery(value: string) {
    setParams(p => {
      const n = new URLSearchParams(p);
      if (value) n.set('q', value); else n.delete('q');
      return n;
    }, { replace: true });
  }

  function noneFit() {
    finishLog(repo, logId, {
      inputMode: mode, shownRecordIds: listedIds(listed), chosenRecordId: null, outcome: 'none_fit',
    });
    nav(`/staff/${personId}`);
  }

  const detailQuery = new URLSearchParams({ m: mode, ...(logId ? { log: logId } : {}) }).toString();

  return (
    <>
      <Header title={ja.staff.withoutPhoto} back={`/staff/${personId}`} mode="staff" />
      <Page>
        <input className="search" type="search" placeholder={ja.staff.searchPlaceholder} value={q}
          onChange={e => setQuery(e.target.value)} aria-label={ja.staff.searchPlaceholder} />
        {(records.data?.length ?? 0) > 0 && (
          <button className="secondary" onClick={noneFit}>{ja.staff.noneFit}</button>
        )}
        <Status loading={records.loading} error={records.error} />
        {records.data?.length === 0 && <p className="muted">{ja.staff.noRecords}</p>}
        {hasQuery && ranked.length === 0 && (records.data?.length ?? 0) > 0 && <p className="muted">{ja.staff.noMatch}</p>}
        <ul className="list">
          {listed.map((record, i) => (
            <li key={record.id}>
              <Link className={`row ${hasQuery && i < 3 && rankedIds.has(record.id) ? 'top' : ''} ${rankedIds.has(record.id) ? '' : 'dim'}`}
                to={`/staff/${personId}/record/${record.id}?${detailQuery}`}
                state={{ shownRecordIds: listedIds(listed, record.id) } satisfies DetailState}>
                <strong>{record.signText}</strong>
                {rankedIds.has(record.id) && <span className="muted clamp">{record.meaning}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </Page>
    </>
  );
}

/** Passed from the list to the record page, so choosing logs what the list showed. */
interface DetailState { shownRecordIds: string[] }

export function StaffRecordDetail() {
  const listState = useLocation().state as DetailState | null;
  const { personId = '', recordId = '' } = useParams();
  const [params] = useSearchParams();
  const { repo } = useSession();
  const nav = useNavigate();
  const { data, error, loading } = useLoad(() => repo.getRecord(recordId), [repo, recordId]);
  const [done, setDone] = useState(false);

  function choose() {
    finishLog(repo, params.get('log'), {
      inputMode: params.get('m') === 'text' ? 'text' : 'list',
      shownRecordIds: listState?.shownRecordIds ?? [recordId], chosenRecordId: recordId, outcome: 'chosen',
    });
    setDone(true);
    setTimeout(() => nav(`/staff/${personId}`), 1500);
  }

  return (
    <>
      <Header title={ja.common.parentRecord} mode="staff" />
      <Page>
        {/* Browser back keeps the search text (it lives in the list's URL). */}
        <button className="link" onClick={() => nav(-1)}>← {ja.common.back}</button>
        <Status loading={loading} error={error} />
        {done ? <p className="toast big-toast" role="status">{ja.staff.thanks}</p> : data && (
          <RecordCard record={data}>
            <button className="big" onClick={choose}>{ja.staff.choose}</button>
          </RecordCard>
        )}
        <p className="note">{ja.staff.note}</p>
      </Page>
    </>
  );
}
