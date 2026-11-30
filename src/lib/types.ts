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

/** One staff lookup (pilot data). */
export interface LookupInput {
  personId: string;
  inputMode: InputMode;
  shownRecordIds: string[];
  chosenRecordId: string | null;
  noneFit: boolean;
}
