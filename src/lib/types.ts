export type Role = 'parent' | 'staff' | 'admin';

export interface Profile {
  id: string;
  facilityId: string;
  role: Role;
  displayName: string;
}

export interface Person {
  id: string;
  displayName: string;
}

export interface CareRecord {
  id: string;
  personId: string;
  signText: string;
  meaning: string;
  whatHelps: string;
  /** Numeric face features (never an image). Null when recorded without a photo. */
  faceFeatures: number[] | null;
  featuresModel: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecordInput {
  signText: string;
  meaning: string;
  whatHelps: string;
  /** undefined = leave unchanged; null = remove; array = set */
  faceFeatures?: number[] | null;
}

export type InputMode = 'photo' | 'list' | 'text';

export type LookupOutcome = 'chosen' | 'none_fit' | 'no_face' | 'no_records' | 'error' | 'retake';

/** How a staff attempt ended (pilot data). Written onto the row created by startLookup. */
export interface LookupResult {
  inputMode?: InputMode;
  shownRecordIds: string[];
  chosenRecordId: string | null;
  outcome: LookupOutcome;
}
