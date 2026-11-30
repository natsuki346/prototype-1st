import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Repo } from './repo';
import { FEATURES_MODEL } from './faceVector';
import type { CareRecord, Person, Profile, RecordInput } from './types';

type RecordRow = {
  id: string; person_id: string; sign_text: string; meaning: string;
  what_helps: string; face_features: number[] | null; features_model: string | null;
  created_at: string; updated_at: string;
};

const RECORD_COLS = 'id, person_id, sign_text, meaning, what_helps, face_features, features_model, created_at, updated_at';

function toRecord(r: RecordRow): CareRecord {
  return {
    id: r.id, personId: r.person_id, signText: r.sign_text, meaning: r.meaning,
    whatHelps: r.what_helps, faceFeatures: r.face_features, featuresModel: r.features_model,
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

// Untyped rows (no generated DB types yet); shapes are mapped explicitly below.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function recordFields(input: RecordInput) {
  const f: Record<string, unknown> = {
    sign_text: input.signText.trim(),
    meaning: input.meaning.trim(),
    what_helps: input.whatHelps.trim(),
  };
  if (input.faceFeatures !== undefined) {
    f.face_features = input.faceFeatures;
    f.features_model = input.faceFeatures ? FEATURES_MODEL : null;
  }
  return f;
}

function check(res: { data: unknown; error: { message: string } | null }): any {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export function createSupabaseRepo(url: string, anonKey: string): Repo {
  const sb: SupabaseClient = createClient(url, anonKey);

  async function uid(): Promise<string | null> {
    const { data } = await sb.auth.getSession();
    return data.session?.user.id ?? null;
  }

  return {
    isDemo: false,

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },

    async signOut() { await sb.auth.signOut(); },

    async isSignedIn() { return (await uid()) !== null; },

    async currentProfile(): Promise<Profile | null> {
      const id = await uid();
      if (!id) return null;
      const row = check(await sb.from('profiles')
        .select('id, facility_id, role, display_name').eq('id', id).maybeSingle());
      if (!row) return null;
      return { id: row.id, facilityId: row.facility_id, role: row.role, displayName: row.display_name };
    },

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb());
      return () => data.subscription.unsubscribe();
    },

    async listPeople(): Promise<Person[]> {
      const rows = check(await sb.from('people').select('id, display_name').order('display_name'));
      return rows.map((r: { id: string; display_name: string }) => ({ id: r.id, displayName: r.display_name }));
    },

    async listMyPeople(): Promise<Person[]> {
      const id = await uid();
      if (!id) return [];
      const rows = check(await sb.from('person_guardians')
        .select('people(id, display_name)').eq('profile_id', id));
      return rows
        .map((r: any) => r.people)
        .filter(Boolean)
        .map((p: any) => ({ id: p.id, displayName: p.display_name }))
        .sort((a: Person, b: Person) => a.displayName.localeCompare(b.displayName, 'ja'));
    },

    async listRecords(personId) {
      const rows = check(await sb.from('records').select(RECORD_COLS)
        .eq('person_id', personId).order('updated_at', { ascending: false }));
      return (rows as RecordRow[]).map(toRecord);
    },

    async getRecord(id) {
      const row = check(await sb.from('records').select(RECORD_COLS).eq('id', id).maybeSingle());
      return row ? toRecord(row as RecordRow) : null;
    },

    async addRecord(personId, input) {
      const me = await uid();
      if (!me) throw new Error('not signed in');
      const row = check(await sb.from('records').insert({
        person_id: personId,
        ...recordFields(input),
        created_by: me,
        // facility_id is set by a database trigger from the person
      } as any).select(RECORD_COLS).single());
      return toRecord(row as RecordRow);
    },

    async updateRecord(id, input) {
      const row = check(await sb.from('records').update(recordFields(input)).eq('id', id).select(RECORD_COLS).single());
      return toRecord(row as RecordRow);
    },

    async deleteRecord(id) {
      check(await sb.from('records').delete().eq('id', id));
    },

    async startLookup(personId, inputMode, id) {
      const me = await uid();
      if (!me) throw new Error('not signed in');
      const row = check(await sb.from('usage_log').insert({
        ...(id ? { id } : {}), staff_id: me, person_id: personId, event_type: 'lookup', input_mode: inputMode,
      } as any).select('id').single());
      return row.id as string;
    },

    async finishLookup(logId, r) {
      const patch: Record<string, unknown> = {
        shown_record_ids: r.shownRecordIds,
        chosen_record_id: r.chosenRecordId,
        none_fit: r.outcome === 'none_fit',
        outcome: r.outcome,
      };
      if (r.inputMode) patch.input_mode = r.inputMode;
      check(await sb.from('usage_log').update(patch).eq('id', logId));
    },
  };
}
