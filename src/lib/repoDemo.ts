// In-memory demo backend: lets the founder show the flow without Supabase.
// Nothing is persisted (no localStorage); reloading the page resets the data.
// Access rules mirror the database RLS so the demo behaves like the real app.
import type { Repo } from './repo';
import { FEATURES_MODEL } from './faceVector';
import type { CareRecord, InputMode, LookupResult, Person, Profile, RecordInput } from './types';

/** Deterministic fake face vector for demo records (55 numbers, same shape as the real ones). */
export function makeDemoVector(seed: string, noise = 0): number[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; };
  return Array.from({ length: 55 }, () => {
    const v = rnd() < 0.2 ? rnd() : rnd() * 0.08;
    return Math.max(0, v + (Math.random() - 0.5) * noise);
  });
}

const now = () => new Date().toISOString();
let seq = 100;
const newId = () => `demo-${++seq}`;

export const DEMO_USERS: Profile[] = [
  { id: 'u-parent', facilityId: 'f1', role: 'parent', displayName: '保護者（はるさん）' },
  { id: 'u-staff', facilityId: 'f1', role: 'staff', displayName: '職員 佐藤' },
  { id: 'u-admin', facilityId: 'f1', role: 'admin', displayName: '管理者' },
];

/**
 * Seed records get fake face vectors ONLY in automated browser tests (which inject a fake extractor).
 * With a real camera, fake vectors would compete with real ones, so seeds start without a photo.
 */
function seedFace(id: string): { faceFeatures: number[] | null; featuresModel: string | null } {
  const testing = typeof window !== 'undefined' && '__abilityFakeFace' in window;
  return testing ? { faceFeatures: makeDemoVector(id), featuresModel: FEATURES_MODEL } : { faceFeatures: null, featuresModel: null };
}

export function createDemoRepo(): Repo {
  const people: Person[] = [
    { id: 'p-haru', displayName: 'はる' },
    { id: 'p-sora', displayName: 'そら' },
  ];
  const guardians: Record<string, string[]> = { 'u-parent': ['p-haru'] };
  const t = now();
  const records: CareRecord[] = [
    { id: 'r1', ...seedFace('r1'), personId: 'p-haru', signText: '目をこすって、頭を左に向ける',
      meaning: '眠くなってきたときによくします。疲れているのだと思います。',
      whatHelps: '部屋を少し暗くして、5分ほど横になれるようにすると落ち着きます。', createdAt: t, updatedAt: t },
    { id: 'r2', ...seedFace('r2'), personId: 'p-haru', signText: '手を口に持っていき、指をかむ',
      meaning: 'お腹がすいたときか、のどがかわいたときが多いです。',
      whatHelps: 'まず水を少し。それでも続くときはおやつの時間を早めています。', createdAt: t, updatedAt: t },
    { id: 'r3', ...seedFace('r3'), personId: 'p-haru', signText: '体を前後にゆらし、声が大きくなる',
      meaning: 'まわりの音が大きすぎて、いやなのだと思います。',
      whatHelps: '静かな部屋に移るか、イヤーマフをつけると落ち着きます。', createdAt: t, updatedAt: t },
    { id: 'r4', ...seedFace('r4'), personId: 'p-haru', signText: '笑顔で手をたたく',
      meaning: 'うれしいとき、楽しいときのサインです。',
      whatHelps: '同じ遊びを続けると喜びます。', createdAt: t, updatedAt: t },
    { id: 'r5', ...seedFace('r5'), personId: 'p-sora', signText: '顔をそむけて目を閉じる',
      meaning: '光がまぶしいときにします。',
      whatHelps: 'カーテンを閉めるか、窓から離れた席へ。', createdAt: t, updatedAt: t },
  ];
  type LogRow = { id: string; personId: string; staffId: string; at: string; inputMode: InputMode } & Partial<LookupResult>;
  const usageLog: LogRow[] = [];
  (window as unknown as { __abilityDemo: unknown }).__abilityDemo = { usageLog, makeDemoVector };
  let current: Profile | null = null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(l => l());

  const isGuardian = (pid: string) => !!current && (guardians[current.id] ?? []).includes(pid);
  const canRead = (pid: string) => !!current && (current.role !== 'parent' || isGuardian(pid));
  const delay = <T,>(v: T) => new Promise<T>(r => setTimeout(() => r(v), 80));

  return {
    isDemo: true,
    async signIn(email) {
      current = DEMO_USERS.find(u => u.id === email) ?? null;
      if (!current) throw new Error('unknown demo user');
      notify();
    },
    async signOut() { current = null; notify(); },
    async isSignedIn() { return current !== null; },
    async currentProfile() { return delay(current); },
    onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },

    async listPeople() { return delay(people.filter(p => canRead(p.id))); },
    async listMyPeople() { return delay(people.filter(p => isGuardian(p.id))); },
    async listRecords(personId) {
      if (!canRead(personId)) return delay([]);
      return delay(records.filter(r => r.personId === personId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(r => ({ ...r })));
    },
    async getRecord(id) {
      const r = records.find(x => x.id === id);
      return delay(r && canRead(r.personId) ? { ...r } : null);
    },
    async addRecord(personId, input) {
      if (!isGuardian(personId)) throw new Error('not allowed');
      const r: CareRecord = {
        id: newId(), personId, ...trimInput(input),
        faceFeatures: input.faceFeatures ?? null, featuresModel: input.faceFeatures ? FEATURES_MODEL : null,
        createdAt: now(), updatedAt: now(),
      };
      records.push(r);
      return delay({ ...r });
    },
    async updateRecord(id, input) {
      const r = records.find(x => x.id === id);
      if (!r || !isGuardian(r.personId)) throw new Error('not allowed');
      Object.assign(r, trimInput(input), { updatedAt: now() });
      if (input.faceFeatures !== undefined) {
        r.faceFeatures = input.faceFeatures;
        r.featuresModel = input.faceFeatures ? FEATURES_MODEL : null;
      }
      return delay({ ...r });
    },
    async deleteRecord(id) {
      const i = records.findIndex(x => x.id === id);
      if (i < 0 || !isGuardian(records[i].personId)) throw new Error('not allowed');
      records.splice(i, 1);
      await delay(null);
    },
    async startLookup(personId, inputMode, id) {
      if (!current || current.role === 'parent') throw new Error('not allowed');
      if (id && usageLog.some(x => x.id === id)) throw new Error('duplicate');
      const row: LogRow = { id: id ?? newId(), personId, staffId: current.id, at: now(), inputMode };
      usageLog.push(row);
      return delay(row.id);
    },
    async finishLookup(logId, r) {
      const row = usageLog.find(x => x.id === logId);
      if (!row || row.staffId !== current?.id) throw new Error('not allowed');
      Object.assign(row, r, { inputMode: r.inputMode ?? row.inputMode });
      await delay(null);
    },
  };
}

function trimInput(i: RecordInput) {
  return { signText: i.signText.trim(), meaning: i.meaning.trim(), whatHelps: i.whatHelps.trim() };
}
