import { Component, DestroyRef, ElementRef, OnInit, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { forkJoin } from 'rxjs';

import { injectAppLang } from '../../../core/i18n/language';
import {
  TrainingCatalogEntry,
  TrainingStatus,
  MemberTrainingItem,
  UserTraining,
  catalogEntryByCode,
  isoToLocalDate,
  mapFormValueToItem,
  mapUserTrainingToFormValue,
  trainingLabel,
  trainingOptions,
} from '../../../core/models/member-activity.model';
import { EmptyStateComponent } from '../../../core/ui/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../core/ui/page-header/page-header.component';
import { SkeletonComponent } from '../../../core/ui/skeleton/skeleton.component';
import { ChurchGroupsService, TrainingRecord } from '../church-groups.service';
import { MemberService } from '../../members/member.service';

/** One course row in the record card. 기수 stays on the row until reload. */
interface RecordRow {
  code: string;
  status: TrainingStatus;
  /** Local calendar date. Null when the member API has no start date. */
  startedOn: Date | null;
  /** Shown in the editor only while the status is 수료. */
  completedAt: Date | null;
  /** 신청일. Null when `user_training.applied_on` is empty. */
  appliedOn: Date | null;
  /** 양육자, from `user_training.mentor_name_raw`. Only 일대일 edits it. */
  mentorName: string;
  /** 기수. Only 큐베세 and 제자반. Not on the member training API yet. */
  cohort: string;
  /** 기타, from `user_training.note`. */
  note: string;
}

/** `null` closed, `'create'` a new row, or the index of the row being edited. */
type EditorMode = number | 'create' | null;

/** 일대일 is the only course that records a mentor. */
const MENTOR_COURSE = 'ONE_ON_ONE';

/** 큐베세 and 제자반 record a 기수. */
const COHORT_COURSES = ['QT_BASIC_SEMINAR', 'YOUTH_POWER_DISCIPLESHIP'] as const;

/** Statuses this dialog offers. The 청년 수정 form still lists every server status. */
const RECORD_STATUSES: readonly TrainingStatus[] = ['APPLIED', 'IN_PROGRESS', 'COMPLETED'];

/**
 * One member's 양육 record under the table.
 * Each saved row shows 신청일, 시작일, 수료일, 상태, then 양육자 or 기수, then 기타.
 * Those fields share one grid, so a longer or shorter value does not move the next field.
 * 수료일 is labeled on every row. The 양육자/기수 column stays in place when that row leaves it empty.
 * Only 일대일 shows 양육자. 큐베세 and 제자반 show 기수.
 * 수정 and 양육 추가 open the same dialog:
 * 양육 과정 beside 상태, then 신청일, 시작일, and 수료일 on one row, then 기타.
 * 수료일 stays on that date row for every status. It can be edited only while the status is 수료.
 * 일대일 puts 양육자 beside 기타. 큐베세 and 제자반 put 기수 beside 기타.
 * The course stays fixed while editing.
 * The status choices are 신청, 진행 중, and 수료.
 * 저장 and 삭제 write the whole set with `PUT /members/{id}/trainings`.
 * 신청일, 양육자, 기수, and 기타 are on the editor. The member API does not store them yet,
 * so they survive in this card until the next load.
 */
@Component({
  selector: 'app-training-record-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    SelectModule,
    DatePickerModule,
    InputTextModule,
    ToastModule,
    TranslatePipe,
    PageHeaderComponent,
    SkeletonComponent,
    EmptyStateComponent,
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './training-record-form.component.html',
  styles: [`
    .record-pill {
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 600;
      line-height: 16px;
    }
    /* Same amber as the 일대일대기 stage filter. */
    .record-applied {
      background: var(--color-category-one-on-one-waiting-bg);
      color: var(--color-category-one-on-one-waiting-fg);
    }
    .record-action {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 32px;
      width: 32px;
      padding: 0;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-subtle);
      background: var(--color-bg-surface);
      color: var(--color-text-default);
    }
    .record-action:hover { background: var(--color-bg-subtle); }
    .record-action-danger { color: var(--red-700); }
    .record-action:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
    .record-list { overflow-x: auto; }
    /* Same tracks on every row, so labels stay put when a value is shorter. */
    .record-fields {
      display: grid;
      flex: 1 0 auto;
      align-items: center;
      column-gap: var(--space-12);
      grid-template-columns:
        minmax(128px, 1.15fr)
        minmax(128px, 1.15fr)
        minmax(128px, 1.2fr)
        minmax(104px, 0.95fr)
        minmax(96px, 1.1fr)
        minmax(96px, 1.25fr);
    }
    .record-cell {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: var(--space-4);
      overflow: hidden;
      white-space: nowrap;
    }
    .record-value {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  `],
})
export class TrainingRecordFormComponent implements OnInit {
  private readonly memberService = inject(MemberService);
  private readonly groups = inject(ChurchGroupsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly messageService = inject(MessageService);
  private readonly confirmService = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly translate = inject(TranslateService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly lang = injectAppLang();

  /** Set when the form is embedded under the table. Otherwise the route param is used. */
  readonly memberId = input<string | null>(null);
  /** Emitted instead of leaving the page when {@link memberId} is set. */
  readonly closed = output<void>();

  private publicId = '';

  private readonly member = signal<TrainingRecord | null>(null);
  private readonly catalog = signal<TrainingCatalogEntry[]>([]);

  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  readonly records = signal<RecordRow[]>([]);
  readonly editorMode = signal<EditorMode>(null);
  private readonly editorCode = signal<string | null>(null);
  /** Tracks the status select. 수료일 is editable only while this is 수료. */
  readonly editorStatus = signal<TrainingStatus>('IN_PROGRESS');

  readonly editor = this.fb.group({
    code: [null as string | null, Validators.required],
    status: ['IN_PROGRESS' as TrainingStatus, Validators.required],
    appliedOn: [null as Date | null],
    startedOn: [null as Date | null],
    mentorName: [''],
    cohort: [''],
    note: [''],
    completedAt: [null as Date | null],
  });

  readonly heading = computed(() => {
    const member = this.member();
    return member ? `${member.lastName}${member.firstName}` : '';
  });

  /** Shown beside age and group. 형제/자매 stay on the icon as its accessible name. */
  readonly gender = computed((): 'M' | 'F' | null => {
    const gender = this.member()?.gender;
    return gender === 'M' || gender === 'F' ? gender : null;
  });

  /** Age, then group, under the name. No record count. */
  readonly caption = computed(() => {
    this.lang();
    const member = this.member();
    if (!member) return undefined;
    const years = ageInYears(member.birthDate);
    const age = years == null
      ? ''
      : this.translate.instant('groups.record.age', { age: years }) as string;
    const parts = [age, member.groupName?.trim() ?? ''].filter(part => part.length > 0);
    return parts.length > 0 ? parts.join(' · ') : undefined;
  });

  readonly editorTitle = computed(() => {
    this.lang();
    const mode = this.editorMode();
    if (mode == null) return '';
    const course = this.courseLabel(this.editorCode());
    if (mode === 'create') {
      return course
        ? this.translate.instant('groups.record.addTitle', { course }) as string
        : this.translate.instant('groups.record.addTitleEmpty') as string;
    }
    return this.translate.instant('groups.record.editTitle', { course }) as string;
  });

  readonly mentorLabel = computed(() => {
    this.lang();
    return this.translate.instant('groups.record.mentor') as string;
  });

  /** 양육자 is an 일대일 field. Other courses leave it off the dialog and the row. */
  readonly editorShowsMentor = computed(() => this.showsMentor(this.editorCode()));

  /** 기수 is a 큐베세 and 제자반 field. */
  readonly editorShowsCohort = computed(() => this.showsCohort(this.editorCode()));

  /** 신청일, 시작일, and 수료일 share one row for every status. */
  readonly dateRowClass = 'grid grid-cols-1 gap-[var(--space-16)] tablet:grid-cols-3';

  /** 일대일 puts 양육자 beside 기타. 큐베세 and 제자반 put 기수 beside 기타. */
  readonly noteRowClass = computed(() =>
    this.editorShowsMentor() || this.editorShowsCohort()
      ? 'grid grid-cols-1 gap-[var(--space-16)] tablet:grid-cols-2'
      : 'grid grid-cols-1 gap-[var(--space-16)]',
  );

  /** Figma Dialog padding: 16 under the title, before the form. */
  readonly dialogPt = {
    header: { style: { paddingBottom: 'var(--space-16)' } },
  };

  readonly trainingStatusOptions = computed(() => {
    this.lang();
    const current = this.editorStatus();
    const statuses = RECORD_STATUSES.includes(current)
      ? RECORD_STATUSES
      : [...RECORD_STATUSES, current];
    return statuses.map(status => ({
      value: status,
      label: this.statusLabel(status),
    }));
  });

  constructor() {
    afterNextRender(() => {
      if (!this.memberId()) return;
      this.host.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    this.editor.get('code')!.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(code => {
        this.editorCode.set(code);
        if (!this.showsMentor(code)) {
          this.editor.get('mentorName')!.setValue('', { emitEvent: false });
        }
        if (!this.showsCohort(code)) {
          this.editor.get('cohort')!.setValue('', { emitEvent: false });
        }
      });
    this.editor.get('status')!.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(status => {
        const next = status ?? 'IN_PROGRESS';
        this.editorStatus.set(next);
        this.syncCompletedAt(next);
      });
  }

  ngOnInit(): void {
    this.publicId = this.memberId() ?? this.route.snapshot.paramMap.get('publicId') ?? '';
    this.reload();
  }

  reload(): void {
    if (!this.publicId) {
      this.loading.set(false);
      this.loadError.set(true);
      return;
    }
    this.loading.set(true);
    this.loadError.set(false);
    forkJoin({
      member: this.groups.getTrainingRecord(this.publicId),
      catalog: this.memberService.getTrainingCatalog(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ member, catalog }) => {
        this.member.set(member);
        this.catalog.set(catalog);
        this.records.set(this.rowsFrom(member.trainings ?? []));
        this.closeEditor();
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  /** Active courses, plus a retired course still on a saved row. */
  maxTrainings(): number {
    const keep = this.records().map(row => row.code);
    return trainingOptions(this.catalog(), this.lang(), keep).length;
  }

  /** Courses not already on another row. The row being edited keeps its own course. */
  availableTrainingOptions(): { value: string; label: string }[] {
    const mode = this.editorMode();
    const own = this.editorCode();
    const taken = this.records()
      .filter((_, index) => index !== mode)
      .map(row => row.code);
    return trainingOptions(this.catalog(), this.lang(), own ? [own] : [])
      .filter(option => !taken.includes(option.value));
  }

  /** Only 일대일 has a mentor. */
  showsMentor(code: string | null): boolean {
    return code === MENTOR_COURSE;
  }

  /** 큐베세 and 제자반 have a 기수. */
  showsCohort(code: string | null): boolean {
    return code != null && (COHORT_COURSES as readonly string[]).includes(code);
  }

  /** A date or a blank mark, so every label on the row has a value. */
  displayDate(date: Date | null): string {
    return formatRecordDate(date) || '—';
  }

  /** Text or a blank mark. */
  displayText(value: string): string {
    const trimmed = value.trim();
    return trimmed || '—';
  }

  courseLabel(code: string | null): string {
    if (!code) return '';
    const key = `groups.record.short.${code}`;
    const translated = this.translate.instant(key) as string;
    if (translated !== key) return translated;
    const entry = catalogEntryByCode(this.catalog(), code);
    return entry ? trainingLabel(entry, this.lang()) : code;
  }

  statusLabel(status: TrainingStatus): string {
    const key = `groups.record.statusText.${status}`;
    const translated = this.translate.instant(key) as string;
    if (translated !== key) return translated;
    return this.translate.instant(`members.trainingStatus.${status}`) as string;
  }

  /** 신청 matches 일대일대기. 진행 중 stays green. 수료 stays blue. */
  statusClass(status: TrainingStatus): string {
    if (status === 'COMPLETED') return 'badge-ministry-active';
    if (status === 'APPLIED') return 'record-applied';
    if (status === 'IN_PROGRESS' || status === 'ENROLLED') return 'badge-active';
    if (status === 'DROPPED' || status === 'UNKNOWN') return 'badge-deleted';
    return 'badge-inactive';
  }

  addTraining(): void {
    if (this.records().length >= this.maxTrainings()) return;
    this.editor.reset({
      code: null,
      status: 'IN_PROGRESS',
      appliedOn: null,
      startedOn: null,
      mentorName: '',
      cohort: '',
      note: '',
      completedAt: null,
    });
    this.editor.get('code')!.enable({ emitEvent: false });
    this.syncCompletedAt('IN_PROGRESS');
    this.editorCode.set(null);
    this.editorMode.set('create');
  }

  editTraining(index: number): void {
    const row = this.records()[index];
    if (!row) return;
    this.editor.reset({
      code: row.code,
      status: row.status,
      appliedOn: row.appliedOn,
      startedOn: row.startedOn,
      mentorName: row.mentorName,
      cohort: row.cohort,
      note: row.note,
      completedAt: row.completedAt,
    });
    this.editor.get('code')!.disable({ emitEvent: false });
    this.syncCompletedAt(row.status);
    this.editorCode.set(row.code);
    this.editorMode.set(index);
  }

  cancelEditor(): void {
    this.closeEditor();
  }

  /** The dialog X and Escape drop the draft. 취소 calls {@link cancelEditor}. */
  onEditorVisible(open: boolean): void {
    if (!open) this.closeEditor();
  }

  /** Asks first. Accept writes the remaining rows. */
  confirmRemove(index: number): void {
    const row = this.records()[index];
    const course = row ? this.courseLabel(row.code) : '';
    this.confirmService.confirm({
      header: this.translate.instant('groups.record.confirmRemove.header') as string,
      message: (course
        ? this.translate.instant('groups.record.confirmRemove.message', { course })
        : this.translate.instant('groups.record.confirmRemove.messageEmpty')) as string,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.translate.instant('groups.record.confirmRemove.accept') as string,
      rejectLabel: this.translate.instant('groups.record.cancel') as string,
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.removeTraining(index),
    });
  }

  /**
   * PrimeNG commits a typed date only when it matches `dateFormat` on each
   * key, and blur then throws the text away. `YYYY-MM-DD` (the member forms)
   * and `YYYY/MM/DD` would otherwise never reach the form control.
   */
  commitTypedDate(controlName: 'appliedOn' | 'startedOn' | 'completedAt', event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    this.writeTypedDate(controlName, input.value, true);
  }

  saveEditor(): void {
    if (this.saving()) return;
    this.commitOpenDateInputs();
    if (this.editor.invalid) {
      this.editor.markAllAsTouched();
      return;
    }
    const draft = this.readEditor();
    if (!draft) return;
    const mode = this.editorMode();
    const next = this.records().slice();
    if (mode === 'create') next.push(draft);
    else if (typeof mode === 'number') next[mode] = draft;
    else return;
    this.persist(next, () => this.closeEditor());
  }

  goBack(): void {
    if (this.memberId()) {
      this.closed.emit();
      return;
    }
    const stage = this.route.snapshot.queryParamMap.get('stage');
    if (stage) {
      void this.router.navigate(['/church-groups'], { queryParams: { stage } });
      return;
    }
    void this.router.navigate(['/church-groups']);
  }

  private removeTraining(index: number): void {
    const mode = this.editorMode();
    const next = this.records().filter((_, i) => i !== index);
    this.persist(next, () => {
      if (mode === index) this.closeEditor();
      else if (typeof mode === 'number' && mode > index) this.editorMode.set(mode - 1);
    });
  }

  /** Reads the open date boxes. Enter submits without blurring the focused field. */
  private commitOpenDateInputs(): void {
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.id : '';
    this.writeTypedDate('appliedOn', this.dateInputValue('record-applied'), focused === 'record-applied');
    this.writeTypedDate('startedOn', this.dateInputValue('record-started'), focused === 'record-started');
    this.writeTypedDate('completedAt', this.dateInputValue('record-completed'), focused === 'record-completed');
  }

  private dateInputValue(inputId: string): string {
    const input = document.getElementById(inputId);
    return input instanceof HTMLInputElement ? input.value : '';
  }

  /**
   * An empty box clears the date only when the user just left that box or is
   * submitting from it. A box the datepicker has not painted yet must not wipe
   * a date already on the form.
   */
  private writeTypedDate(
    controlName: 'appliedOn' | 'startedOn' | 'completedAt',
    text: string,
    clearWhenEmpty: boolean,
  ): void {
    const control = this.editor.get(controlName);
    if (!control || control.disabled) return;
    const trimmed = text.trim();
    if (!trimmed) {
      if (clearWhenEmpty) control.setValue(null, { emitEvent: false });
      return;
    }
    const parsed = parseTypedRecordDate(trimmed);
    if (parsed) control.setValue(parsed, { emitEvent: false });
  }

  /** 수료일 is shown for every status and can be changed only while the status is 수료. */
  private syncCompletedAt(status: TrainingStatus): void {
    const completed = this.editor.get('completedAt')!;
    if (status === 'COMPLETED') {
      completed.enable({ emitEvent: false });
      return;
    }
    completed.setValue(null, { emitEvent: false });
    completed.disable({ emitEvent: false });
  }

  private readEditor(): RecordRow | null {
    const value = this.editor.getRawValue();
    if (!value.code || !value.status) return null;
    const status = value.status;
    return {
      code: value.code,
      status,
      startedOn: value.startedOn,
      completedAt: status === 'COMPLETED' ? value.completedAt : null,
      appliedOn: value.appliedOn,
      mentorName: this.showsMentor(value.code) ? value.mentorName?.trim() ?? '' : '',
      cohort: this.showsCohort(value.code) ? value.cohort?.trim() ?? '' : '',
      note: value.note?.trim() ?? '',
    };
  }

  /** Replaces the set. `next` becomes the list only after the PUT succeeds. */
  private persist(next: RecordRow[], after: () => void): void {
    if (this.saving()) return;
    const items = this.toTrainingItems(next);
    this.saving.set(true);
    this.groups.replaceTrainingRecord(this.publicId, items)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.records.set(next);
          after();
        },
        error: () => {
          this.saving.set(false);
          this.messageService.add({
            severity: 'error',
            summary: this.translate.instant('groups.record.saveFailed') as string,
          });
        },
      });
  }

  private toTrainingItems(rows: RecordRow[]): MemberTrainingItem[] {
    return rows
      .map(row => mapFormValueToItem({
        code: row.code,
        status: row.status,
        completedAt: row.status === 'COMPLETED' ? row.completedAt : null,
        startedOn: row.startedOn,
        appliedOn: row.appliedOn,
        note: row.note,
        // Other courses have no 양육자 field, so leave mentor_name_raw untouched.
        ...(this.showsMentor(row.code) ? { mentorName: row.mentorName } : {}),
      }, this.catalog()))
      .filter((item): item is MemberTrainingItem => item !== null);
  }

  private rowsFrom(trainings: UserTraining[]): RecordRow[] {
    return trainings.flatMap(training => {
      const value = mapUserTrainingToFormValue(training, this.catalog());
      if (!value?.code) return [];
      return [{
        code: value.code,
        status: value.status,
        startedOn: value.startedOn ?? null,
        completedAt: value.completedAt,
        appliedOn: isoToLocalDate(training.appliedOn ?? null),
        mentorName: training.mentorNameRaw?.trim() ?? '',
        cohort: '',
        note: training.note?.trim() ?? '',
      }];
    });
  }

  private closeEditor(): void {
    if (this.editorMode() == null) return;
    this.editorMode.set(null);
    this.editorCode.set(null);
  }
}

/** `YYYY.MM.DD`, `YYYY-MM-DD`, or `YYYY/MM/DD`. Null when it is not a real day. */
function parseTypedRecordDate(text: string): Date | null {
  const match = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

/** `YYYY.MM.DD` for the summary line. Empty when the date is missing. */
function formatRecordDate(date: Date | null): string {
  if (!date) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}.${month}.${day}`;
}

/** International age from an ISO birth date. The clock day is local. */
export function ageInYears(iso: string | null | undefined, today = new Date()): number | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let age = today.getFullYear() - year;
  const monthNow = today.getMonth() + 1;
  if (monthNow < month || (monthNow === month && today.getDate() < day)) age -= 1;
  return age >= 0 && age < 150 ? age : null;
}
