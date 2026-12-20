import { AppLang } from '../../i18n/language';
import {
  catalogEntryForTraining,
  showsCohort,
  showsMentor,
  trainingLabel,
  TrainingCatalogEntry,
  TrainingStatus,
  UserTraining,
} from '../../models/member-activity.model';
import { BadgeVariant } from '../variant-tokens';

/**
 * One stored training record, resolved for display. The member detail card and the
 * 청년 table popover both render this, so the HDT-201 rules live here once: the
 * catalog name in the UI language (raw DTO name for an unknown course), and 기수 or
 * 양육자 only for the courses that carry them.
 */
export interface TrainingRecordView {
  readonly record: UserTraining;
  readonly name: string;
  readonly showCohort: boolean;
  readonly showMentor: boolean;
}

/**
 * 양육 badge color per 상태: 신청/등록 grey, 진행 중 orange, 수료 green,
 * 중단/미확인 red (`deleted` is the red pair).
 */
const TRAINING_BADGE_VARIANTS: Record<TrainingStatus, BadgeVariant> = {
  APPLIED:     'neutral',
  ENROLLED:    'neutral',
  IN_PROGRESS: 'training-progress',
  COMPLETED:   'training-completed',
  DROPPED:     'deleted',
  UNKNOWN:     'deleted',
};

export function trainingBadgeVariant(status: TrainingStatus): BadgeVariant {
  return TRAINING_BADGE_VARIANTS[status] ?? 'deleted';
}

export function trainingRecordView(
  catalog: TrainingCatalogEntry[],
  record: UserTraining,
  lang: AppLang,
): TrainingRecordView {
  const course = catalogEntryForTraining(catalog, record);
  const code = course?.code ?? null;
  return {
    record,
    name: course ? trainingLabel(course, lang) : record.name,
    showCohort: showsCohort(code),
    showMentor: showsMentor(code),
  };
}

export function trainingRecordViews(
  catalog: TrainingCatalogEntry[],
  records: readonly UserTraining[] | null | undefined,
  lang: AppLang,
): TrainingRecordView[] {
  return (records ?? []).map(record => trainingRecordView(catalog, record, lang));
}

/**
 * The records in catalog order, like the 양육 tags of the 청년 table. A course the
 * catalog does not know has no sort order and goes last; ties keep their given order.
 */
export function inCatalogOrder(
  catalog: TrainingCatalogEntry[],
  views: readonly TrainingRecordView[],
): TrainingRecordView[] {
  const rank = (view: TrainingRecordView) =>
    catalogEntryForTraining(catalog, view.record)?.sortOrder ?? Number.MAX_SAFE_INTEGER;
  return [...views].sort((a, b) => rank(a) - rank(b));
}

/**
 * The records with the chosen course first and the rest in their given order. The
 * summary rows carry the course by its DTO `name` only, so that is the identity.
 */
export function withSelectedFirst(
  views: readonly TrainingRecordView[],
  selectedName: string | null,
): TrainingRecordView[] {
  if (!selectedName) return [...views];
  const selected = views.filter(v => v.record.name === selectedName);
  return [...selected, ...views.filter(v => v.record.name !== selectedName)];
}
