/**
 * Member training & ministry activity models.
 *
 * Training is persisted via the backend training catalog
 * (`GET /trainings/catalog?activeOnly=false`) and the per-member set
 * (`GET /members/{id}` → `trainings`, `PUT /members/{id}/trainings`).
 * The catalog is the single source of truth for which courses exist, what they are
 * called and how they are ordered — the dashboard keeps no hardcoded course list.
 *
 * Resolve training records by catalog public ID, falling back to the English
 * name for older payloads. Summary rows only provide the name.
 *
 * Ministry assignments are admin-managed on the member form: `GET /members/{id}` →
 * `ministries` returns {@link MinistryHistory} (start/end-date assignments), edited via
 * `PUT /members/{id}/ministries`. The catalog (`GET /ministries`) is modelled as
 * {@link MinistryCatalogEntry}; the form value is {@link MinistryFormValue} and the
 * request item is {@link MemberMinistryItem}.
 */

import { AppLang } from '../i18n/language';

// --- TRAINING ---

/** Enrolment lifecycle, mirroring the server's `TrainingStatus` enum. */
export type TrainingStatus =
  | 'APPLIED'
  | 'ENROLLED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'DROPPED'
  | 'UNKNOWN';

const EDITABLE_STATUSES: readonly TrainingStatus[] = ['APPLIED', 'IN_PROGRESS', 'COMPLETED'];

/** Keep imported statuses visible without offering them on new records. */
export function trainingRecordStatuses(current: TrainingStatus): readonly TrainingStatus[] {
  return EDITABLE_STATUSES.includes(current) ? EDITABLE_STATUSES : [...EDITABLE_STATUSES, current];
}

export function showsMentor(code: string | null): boolean {
  return code === 'ONE_ON_ONE';
}

export function showsCohort(code: string | null): boolean {
  return code === 'QT_BASIC_SEMINAR' || code === 'YOUTH_POWER_DISCIPLESHIP';
}

/** All server statuses in lifecycle order. */
export const TRAINING_STATUSES: readonly TrainingStatus[] = [
  'APPLIED',
  'ENROLLED',
  'IN_PROGRESS',
  'COMPLETED',
  'DROPPED',
  'UNKNOWN',
] as const;

/**
 * Coarse bucket behind the chip colors and the grid filter: six statuses are too many
 * to check off one by one, and only these three distinctions are acted on in the UI.
 */
export type TrainingStatusGroup = 'ACTIVE' | 'COMPLETED' | 'INACTIVE';

const TRAINING_STATUS_GROUPS: Record<TrainingStatus, TrainingStatusGroup> = {
  APPLIED:     'ACTIVE',
  ENROLLED:    'ACTIVE',
  IN_PROGRESS: 'ACTIVE',
  COMPLETED:   'COMPLETED',
  DROPPED:     'INACTIVE',
  UNKNOWN:     'INACTIVE',
};

/** Bucket for a status; unknown values from a newer server fall back to INACTIVE. */
export function trainingStatusGroup(status: TrainingStatus): TrainingStatusGroup {
  return TRAINING_STATUS_GROUPS[status] ?? 'INACTIVE';
}

/** Catalog entry from `GET /trainings/catalog?activeOnly=false` (ADMIN-only). */
export interface TrainingCatalogEntry {
  publicId: string;
  /** Stable identifier, e.g. 'QT_BASIC_SEMINAR'. Never shown to the user. */
  code: string;
  /** English long name — the value the member DTOs send as `name`. */
  name: string;
  /** Korean name shown while the UI language is Korean. */
  nameKo: string;
  category: string | null;
  sortOrder: number;
  hasCohorts: boolean;
  /** Retired courses stay in the catalog so historic member rows still resolve. */
  isActive: boolean;
  prerequisiteCode: string | null;
}

/** A member's training as returned by the backend (`GET /members/{id}` → `trainings`). */
export interface UserTraining {
  trainingPublicId: string;
  /** Catalog `name` (English long name), e.g. 'Quiet Time Basic Seminar'. */
  name: string;
  status: TrainingStatus;
  completedAt: string | null;   // ISO date 'YYYY-MM-DD', null unless completed
  /** ISO date 'YYYY-MM-DD'. Absent on older payloads. */
  startedOn?: string | null;
  /** 신청일. ISO date 'YYYY-MM-DD'. Absent on older payloads. */
  appliedOn?: string | null;
  /** 양육자, as written in `user_training.mentor_name_raw`. */
  mentorNameRaw?: string | null;
  /** Free-form 기수. Omit to preserve, null to clear. */
  cohortText?: string | null;
  /** 기타. */
  note?: string | null;
}

/** A single item in the `PUT /members/{id}/trainings` request body. */
export interface MemberTrainingItem {
  trainingPublicId: string;
  status: TrainingStatus;
  completedAt: string | null;
  /**
   * ISO date 'YYYY-MM-DD'. Omitted entirely when the form does not edit it,
   * so existing callers can leave this field untouched.
   */
  startedOn?: string | null;
  /** 신청일. Omitted when this caller does not edit it; null clears the column. */
  appliedOn?: string | null;
  /** 양육자. Omitted when this caller does not edit it; null clears the column. */
  mentorNameRaw?: string | null;
  /** Free-form 기수. Omit to preserve, null to clear. */
  cohortText?: string | null;
  /** 기타. Omitted when this caller does not edit it; null clears the column. */
  note?: string | null;
}

/** A member's training as shown on the grid chip (`GET /members` → summary). */
export interface SummaryTraining {
  /** Catalog `name` (English long name), e.g. 'One-to-One Discipleship Training'. */
  name: string;
  status: TrainingStatus;
}

/** The training form's per-card value (catalog code + completion date + status). */
export interface TrainingFormValue {
  code: string | null;
  /** Picked on a calendar (Figma 555:26766); any day, not pinned to the 1st. */
  completedAt: Date | null;
  status: TrainingStatus;
  /** Local calendar date. Undefined means this form does not edit the start date. */
  startedOn?: Date | null;
  /** 신청일. Undefined means this form does not edit it. */
  appliedOn?: Date | null;
  /** 양육자. Undefined means this form does not edit it. Blank clears the column. */
  mentorName?: string | null;
  cohort?: string | null;
  /** 기타. Undefined means this form does not edit it. Blank clears the column. */
  note?: string | null;
}

// --- CATALOG LOOKUPS ---

/** Catalog entry for a stable `code`, or undefined. */
export function catalogEntryByCode(
  catalog: TrainingCatalogEntry[],
  code: string | null,
): TrainingCatalogEntry | undefined {
  if (!code) return undefined;
  return catalog.find(e => e.code === code);
}

/**
 * Catalog entry for the English `name` carried by the member DTOs, or undefined.
 * The only place the dashboard joins on a name instead of a code — see the file header.
 */
export function catalogEntryByName(
  catalog: TrainingCatalogEntry[],
  name: string | null,
): TrainingCatalogEntry | undefined {
  if (!name) return undefined;
  return catalog.find(e => e.name === name);
}

/** Both detail and edit views must use the same course even after a rename. */
export function catalogEntryForTraining(catalog: TrainingCatalogEntry[], training: UserTraining) {
  return catalog.find(course => course.publicId === training.trainingPublicId)
    ?? catalogEntryByName(catalog, training.name);
}

/** Display name of a catalog entry in the active UI language. */
export function trainingLabel(entry: TrainingCatalogEntry, lang: AppLang): string {
  return lang === 'ko' ? (entry.nameKo || entry.name) : entry.name;
}

/**
 * Display label for a member training, resolved through the catalog.
 * Falls back to the raw DTO name so a course missing from the catalog still reads
 * as something rather than as a blank or a translation key.
 */
export function trainingLabelForName(
  catalog: TrainingCatalogEntry[],
  name: string,
  lang: AppLang,
): string {
  const entry = catalogEntryByName(catalog, name);
  return entry ? trainingLabel(entry, lang) : name;
}

/**
 * Selectable courses in catalog order: active ones, plus any code in `keepCodes` —
 * a member holding a retired course must still see it in their own select.
 */
export function trainingOptions(
  catalog: TrainingCatalogEntry[],
  lang: AppLang,
  keepCodes: readonly string[] = [],
): { value: string; label: string }[] {
  return catalog
    .filter(e => e.isActive || keepCodes.includes(e.code))
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(e => ({ value: e.code, label: trainingLabel(e, lang) }));
}

// --- MINISTRY ---

/**
 * A member's ministry assignment as returned by `GET /members/{id}` → `ministries`.
 * `endDate` null ⇒ currently active. Dates are ISO strings 'YYYY-MM-DD'.
 */
export interface MinistryHistory {
  ministryPublicId: string;
  name: string;
  startDate: string;        // ISO 'YYYY-MM-DD'
  endDate: string | null;   // null = ongoing
  note: string | null;
}

/** Ministry option from `GET /ministries` (summary list). */
export interface MinistryCatalogEntry {
  publicId: string;
  title: string;
}

/** A single item in the `PUT /members/{id}/ministries` request body. */
export interface MemberMinistryItem {
  ministryPublicId: string;
  startDate: string;        // 'YYYY-MM-DD'
  endDate: string | null;   // null = ongoing
  note: string | null;
}

/**
 * The ministry editor's per-card value. Both dates are picked on a calendar
 * (Figma 556:27121); an empty `endDate` means the assignment is ongoing.
 */
export interface MinistryFormValue {
  ministryPublicId: string | null;
  startDate: Date | null;
  endDate: Date | null;
  note: string | null;
}

// --- DATE OPTIONS (shared) ---

/** Months 1–12, two-digit labels "01"–"12". */
export const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
  value: i + 1,
  label: String(i + 1).padStart(2, '0'),
}));

/** Years 2000–2035, two-digit labels "00"–"35" (full-year value). */
export const YEAR_OPTIONS = Array.from({ length: 36 }, (_, i) => ({
  value: 2000 + i,
  label: String(i).padStart(2, '0'),
}));

// --- TRAINING SHAPE MAPPING (form <-> backend) ---

/** Builds the completion date pinned to the first of the month, or null if incomplete. */
export function completedAtFromMonthYear(month: number | null, year: number | null): string | null {
  if (!month || !year) return null;
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

/** Splits an ISO date 'YYYY-MM-DD' into month + year (nulls when absent). */
export function monthYearFromCompletedAt(iso: string | null): { month: number | null; year: number | null } {
  if (!iso) return { month: null, year: null };
  const [year, month] = iso.split('-').map(Number);
  return { month: month ?? null, year: year ?? null };
}

/** ISO 'YYYY-MM-DD' → local-midnight Date; `new Date(iso)` would parse it as UTC. */
export function isoToLocalDate(iso: string | null): Date | null {
  if (!iso) return null;
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Date → ISO 'YYYY-MM-DD' from its local parts. Not `toISOString()`: that converts
 * to UTC, which in CET turns a picked 1998-03-02 into 1998-03-01.
 */
export function localDateToIso(date: Date | null | undefined): string | null {
  if (!date) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** `YYYY.MM.DD`, `YYYY-MM-DD`, or `YYYY/MM/DD`. Null when it is not a real day. */
export function parseTypedRecordDate(text: string): Date | null {
  const match = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

/** Maps a backend training to the edit-form value, or null when the catalog lacks it. */
export function mapUserTrainingToFormValue(
  ut: UserTraining,
  catalog: TrainingCatalogEntry[],
): TrainingFormValue | null {
  const entry = catalogEntryForTraining(catalog, ut);
  if (!entry) return null;
  return {
    code: entry.code,
    completedAt: isoToLocalDate(ut.completedAt),
    status: ut.status,
    startedOn: isoToLocalDate(ut.startedOn ?? null),
    appliedOn: isoToLocalDate(ut.appliedOn ?? null),
    note: ut.note ?? '',
    ...(showsMentor(entry.code) ? { mentorName: ut.mentorNameRaw ?? '' } : {}),
    ...(showsCohort(entry.code) ? { cohort: ut.cohortText ?? '' } : {}),
  };
}

/** Maps an edit-form value + catalog to a PUT item, or null if it can't be resolved. */
export function mapFormValueToItem(
  value: TrainingFormValue,
  catalog: TrainingCatalogEntry[],
): MemberTrainingItem | null {
  const entry = catalogEntryByCode(catalog, value.code);
  if (!entry) return null;
  const completedAt =
    value.status === 'COMPLETED' ? localDateToIso(value.completedAt) : null;
  const item: MemberTrainingItem = { trainingPublicId: entry.publicId, status: value.status, completedAt };
  // Undefined: the form never set the field — leave the key off the PUT body.
  if (value.startedOn !== undefined) {
    item.startedOn = localDateToIso(value.startedOn);
  }
  if (value.appliedOn !== undefined) {
    item.appliedOn = localDateToIso(value.appliedOn);
  }
  if (showsMentor(value.code) && value.mentorName !== undefined) {
    item.mentorNameRaw = value.mentorName?.trim() || null;
  }
  if (showsCohort(value.code) && value.cohort !== undefined) {
    item.cohortText = value.cohort?.trim() || null;
  }
  if (value.note !== undefined) {
    item.note = value.note?.trim() || null;
  }
  return item;
}

/** {month, year} → first-of-month ISO 'YYYY-MM-01', or null. Reuses the training helper. */
export function monthYearToFirstOfMonth(month: number | null, year: number | null): string | null {
  return completedAtFromMonthYear(month, year);
}
