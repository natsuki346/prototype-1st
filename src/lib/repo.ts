import type { CareRecord, LookupInput, Person, Profile, RecordInput } from './types';

/** Data access used by the screens. Implemented by Supabase (real) and an in-memory demo. */
export interface Repo {
  readonly isDemo: boolean;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  isSignedIn(): Promise<boolean>;
  /** Current login's profile, or null if signed out / not yet registered to a facility. */
  currentProfile(): Promise<Profile | null>;
  onAuthChange(cb: () => void): () => void;

  /** People visible to the current login (RLS decides: guardian → own, staff → facility). */
  listPeople(): Promise<Person[]>;
  /** People the current login is a guardian of (parent mode). */
  listMyPeople(): Promise<Person[]>;
  listRecords(personId: string): Promise<CareRecord[]>;
  getRecord(id: string): Promise<CareRecord | null>;
  addRecord(personId: string, input: RecordInput): Promise<CareRecord>;
  updateRecord(id: string, input: RecordInput): Promise<CareRecord>;
  deleteRecord(id: string): Promise<void>;
  /** Staff: log one lookup and what they chose (usage_log). */
  logLookup(input: LookupInput): Promise<void>;
}
