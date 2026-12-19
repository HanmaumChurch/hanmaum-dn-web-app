import {
  Component, DestroyRef, ElementRef, computed, effect, inject, input, model, output, signal, untracked, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn,
} from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { readApiError } from '../../../core/http/api-error';
import { injectAppLang } from '../../../core/i18n/language';
import { SegmentOption, SegmentedControlComponent } from '../../../core/ui/segmented-control/segmented-control.component';
import { berlinWallTime, berlinToInstant, parseTime } from '../berlin-time';
import {
  CreateServeOpportunityRequest,
  SERVE_CATEGORIES,
  SERVE_ELIGIBILITIES,
  SERVE_LIMITS,
  ServeCategory,
  ServeEligibility,
  ServeOpportunityDetail,
  codepointLength,
} from '../serve-opportunities.model';
import { ServeOpportunitiesService } from '../serve-opportunities.service';

/** Why the date and time cannot become a `startsAt`. */
export type StartsAtError = 'required' | 'format' | 'gap' | 'ambiguous' | 'past';

/** What the message box at the top of the dialog says. */
export type SaveFailure = 'unclear' | 'forbidden' | 'invalid' | 'unavailable';

type ControlName =
  | 'title' | 'category' | 'capacity' | 'date' | 'time' | 'location'
  | 'contactPerson' | 'eligibility' | 'qualificationText' | 'description';

/** Server JSON field → form control. `startsAt` is shown at 시간 and marks 날짜 too. */
const FIELD_TO_CONTROL: Readonly<Record<string, ControlName>> = {
  title: 'title',
  category: 'category',
  startsAt: 'time',
  location: 'location',
  contactPerson: 'contactPerson',
  capacity: 'capacity',
  eligibility: 'eligibility',
  qualificationText: 'qualificationText',
  description: 'description',
};

/** Trimmed text with `max` codepoints at most; required unless `optional`. */
function text(max: number, optional = false): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null => {
    const value = ((c.value as string | null) ?? '').trim();
    if (!value) return optional ? null : { required: true };
    return codepointLength(value) > max ? { tooLong: { max } } : null;
  };
}

/** Single-line fields: pasted line breaks become one space. */
function oneLine(value: string | null): string {
  return (value ?? '').replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

function capacity(c: AbstractControl): ValidationErrors | null {
  const value = String(c.value ?? '').trim();
  if (!value) return { required: true };
  if (!/^\d+$/.test(value)) return { capacity: true };
  const n = Number(value);
  return n < 1 || n > SERVE_LIMITS.capacityMax ? { capacity: true } : null;
}

function present(c: AbstractControl): ValidationErrors | null {
  return c.value ? null : { required: true };
}

/**
 * Figma: 단기 사역 · 사역 올리기 dialog.
 *
 * Times are entered as Berlin wall time and sent as UTC. The dialog stays open
 * with every input kept whenever a save does not go through.
 */
@Component({
  selector: 'app-serve-opportunity-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule, TranslatePipe,
    ButtonModule, DatePickerModule, DialogModule, InputTextModule, SelectModule, TextareaModule,
    SegmentedControlComponent,
  ],
  templateUrl: './serve-opportunity-dialog.component.html',
})
export class ServeOpportunityDialogComponent {
  readonly actionFailed = output<number>();
  private readonly service    = inject(ServeOpportunitiesService);
  private readonly translate  = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lang       = injectAppLang();

  readonly opportunity = input<ServeOpportunityDetail>();
  readonly visible = model(false);
  readonly saved = output<ServeOpportunityDetail>();
  /** 목록 새로고침 — the parent repeats only its GET. */
  readonly refreshList = output<void>();

  readonly limits = SERVE_LIMITS;
  readonly saving = signal(false);
  readonly failure = signal<SaveFailure | null>(null);
  readonly submitted = signal(false);
  /** Bumped on every value change so signal-based helpers re-read the form. */
  private readonly formVersion = signal(0);
  /** Holds the focus while saving: every control is disabled then, so nothing else can. */
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');

  readonly dialogPt = {
    header: { style: { paddingBottom: 'var(--space-16)' } },
  };

  readonly form = inject(FormBuilder).group({
    title:             ['', text(SERVE_LIMITS.title)],
    category:          [null as ServeCategory | null, present],
    capacity:          ['', capacity],
    date:              [null as Date | null],
    time:              [''],
    location:          ['', text(SERVE_LIMITS.location)],
    contactPerson:     ['', text(SERVE_LIMITS.contactPerson)],
    eligibility:       ['OPEN_TO_ALL' as ServeEligibility, present],
    qualificationText: [''],
    description:       ['', text(SERVE_LIMITS.description, true)],
  });

  readonly categoryOptions = computed(() => {
    this.lang();
    return SERVE_CATEGORIES.map(value => ({
      value,
      label: this.translate.instant(`serve.category.${value}`) as string,
    }));
  });

  readonly eligibilityOptions = computed<SegmentOption[]>(() => {
    this.lang();
    return SERVE_ELIGIBILITIES.map(value => ({
      value,
      label: this.translate.instant(`serve.eligibility.${value}`) as string,
    }));
  });

  readonly eligibility = computed(() => {
    this.formVersion();
    return this.form.controls.eligibility.value ?? 'OPEN_TO_ALL';
  });

  readonly needsQualification = computed(() => this.eligibility() === 'QUALIFICATION_REQUIRED');

  constructor() {
    this.form.controls.capacity.addValidators(c =>
      Number(c.value) < (this.opportunity()?.registrationCount ?? 0) ? { belowRegistrations: true } : null);
    this.form.setValidators(() => this.startsAtGroupError());
    this.form.controls.qualificationText.setValidators(c =>
      this.form?.controls.eligibility.value === 'QUALIFICATION_REQUIRED'
        ? text(SERVE_LIMITS.qualificationText)(c)
        : null);

    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.formVersion.update(v => v + 1));

    // A server error on startsAt sits on 시간; changing 날짜 clears it as well.
    this.form.controls.date.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.time.updateValueAndValidity({ emitEvent: false }));
    this.form.controls.eligibility.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        const qualification = this.form.controls.qualificationText;
        // Back to 누구나: the old text and its error must not come back or be sent.
        if (value !== 'QUALIFICATION_REQUIRED') {
          qualification.reset('', { emitEvent: false });
        }
        qualification.updateValueAndValidity();
      });

    let editingId: string | undefined;
    effect(() => {
      if (!this.visible()) {
        editingId = undefined;
        return;
      }
      if (untracked(() => this.saving())) return;
      const item = this.opportunity();
      if (item && item.publicId === editingId) {
        // A late participant response changes occupancy, not the user's draft.
        untracked(() => this.form.controls.capacity.updateValueAndValidity());
        return;
      }
      editingId = item?.publicId;
      untracked(() => this.reset(item));
    });

    this.lockWhileSaving();
  }

  /**
   * PrimeNG binds its Escape and mask listeners when the dialog opens, keeps
   * them when the inputs change later, and hides itself before `visibleChange`.
   * So both events are stopped on `window`, before they reach those listeners.
   *
   * While saving, every control in the dialog is disabled, and PrimeNG's focus
   * trap then lets Tab leave the dialog for the page behind it. So Tab and
   * Shift+Tab are stopped as well, and focus that still gets out is brought back.
   */
  private lockWhileSaving(): void {
    const stop = (event: Event): void => {
      if (!this.saving()) return;
      const key = event instanceof KeyboardEvent ? event.key : null;
      const mask = event.type === 'mousedown'
        && (event.target as Element).classList.contains('p-dialog-mask');
      if (key !== 'Escape' && key !== 'Tab' && !mask) return;
      event.preventDefault();
      event.stopPropagation();
      if (key === 'Tab') this.holdFocus();
    };
    const pullBack = (event: Event): void => {
      if (!this.saving()) return;
      const dialog = this.formEl()?.nativeElement.closest('.p-dialog');
      if (dialog && !dialog.contains(event.target as Node)) this.holdFocus();
    };
    const listeners: [string, (event: Event) => void][] = [
      ['keydown', stop], ['mousedown', stop], ['focusin', pullBack],
    ];
    for (const [type, listener] of listeners) {
      window.addEventListener(type, listener, { capture: true });
      this.destroyRef.onDestroy(() => window.removeEventListener(type, listener, { capture: true }));
    }
  }

  private holdFocus(): void {
    this.formEl()?.nativeElement.focus({ preventScroll: true });
  }

  setEligibility(value: string): void {
    // The disabled form does not reach the selector, and a change would drop 자격 요건.
    if (this.saving()) return;
    const control = this.form.controls.eligibility;
    control.setValue(value as ServeEligibility);
    control.markAsDirty();
  }

  // The original instant disambiguates the repeated Berlin hour and retains seconds.
  private resolveStart(date: Date, time: { hour: number; minute: number }) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const original = this.opportunity()?.startsAt;
    if (original) {
      const wall = berlinWallTime(new Date(original));
      if (year === wall.year && month === wall.month && day === wall.day &&
          time.hour === wall.hour && time.minute === wall.minute) {
        return { kind: 'ok' as const, startsAt: original };
      }
    }
    const result = berlinToInstant({ year, month, day, ...time });
    return result.kind === 'ok'
      ? { kind: 'ok' as const, startsAt: result.instant.toISOString() }
      : result;
  }

  /** The date/time problem, or null when they make a future Berlin time. */
  startsAtError(): StartsAtError | null {
    const { date, time } = this.form.controls;
    if (!date.value || !(time.value ?? '').trim()) return 'required';
    const parsed = parseTime(time.value ?? '');
    if (!parsed) return 'format';
    const result = this.resolveStart(date.value, parsed);
    if (result.kind !== 'ok') return result.kind;
    return Date.parse(result.startsAt) <= Date.now() ? 'past' : null;
  }

  private startsAtGroupError(): ValidationErrors | null {
    const error = this.form ? this.startsAtError() : null;
    return error ? { startsAt: error } : null;
  }

  /** Message key under a control, or null while it is valid or untouched. */
  errorKey(name: ControlName): string | null {
    this.formVersion();
    const c = this.form.controls[name];
    const shown = this.submitted() || c.touched || c.dirty;
    if (!shown) return null;

    if (name === 'time' || name === 'date') {
      if (c.hasError('server') || this.form.controls.time.hasError('server')) {
        return name === 'time' ? 'serve.dialog.errors.server' : '';
      }
      const error = this.form.getError('startsAt') as StartsAtError | null;
      if (!error) return null;
      if (error === 'required') {
        if (name === 'date') {
          return this.form.controls.date.value ? null : 'serve.dialog.errors.startsAt.dateRequired';
        }
        return this.form.controls.time.value?.trim() ? null : 'serve.dialog.errors.startsAt.timeRequired';
      }
      if (error === 'format' && name === 'date') return null;
      return name === 'time' ? `serve.dialog.errors.startsAt.${error}` : '';
    }

    if (c.hasError('server')) return 'serve.dialog.errors.server';
    if (c.hasError('required')) {
      return name === 'title' || name === 'qualificationText'
        ? `serve.dialog.errors.${name}Required`
        : 'serve.dialog.errors.required';
    }
    if (c.hasError('tooLong')) return 'serve.dialog.errors.tooLong';
    if (c.hasError('belowRegistrations')) return 'serve.dialog.errors.belowRegistrations';
    if (c.hasError('capacity')) return 'serve.dialog.errors.capacity';
    return null;
  }

  /** Red border: true for 날짜 too when the shared date/time error is shown. */
  invalid(name: ControlName): boolean {
    return this.errorKey(name) !== null;
  }

  tooLongMax(name: ControlName): number {
    return (this.form.controls[name].getError('tooLong') as { max: number } | null)?.max ?? 0;
  }

  submit(): void {
    if (this.saving()) return;
    this.submitted.set(true);
    // Re-runs the "not in the past" check against the current time.
    this.form.updateValueAndValidity();
    this.formVersion.update(v => v + 1);
    if (this.form.invalid) return;

    const request = this.toRequest();
    if (!request) return;

    this.saving.set(true);
    this.failure.set(null);
    // No input and no second submit while the request is running.
    this.form.disable({ emitEvent: false });
    // The focused 저장 button turns into a disabled spinner; keep the focus in the dialog.
    this.holdFocus();
    const item = this.opportunity();
    const save = item
      ? this.service.updateOpportunity(item.publicId, request)
      : this.service.createOpportunity(request);
    save
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.form.enable({ emitEvent: false });
          this.saving.set(false);
          this.saved.emit(saved);
          this.close();
        },
        error: err => {
          this.form.enable({ emitEvent: false });
          this.saving.set(false);
          this.handleError(err);
          const status = readApiError(err)?.status;
          if (status) this.actionFailed.emit(status);
        },
      });
  }

  close(): void {
    if (this.saving()) return;
    this.visible.set(false);
  }

  /** p-dialog close paths (x, Esc, mask) report here; while saving they are blocked before. */
  onVisibleChange(visible: boolean): void {
    if (!visible && this.saving()) return;
    this.visible.set(visible);
  }

  private toRequest(): CreateServeOpportunityRequest | null {
    const v = this.form.getRawValue();
    const time = parseTime(v.time ?? '');
    if (!v.date || !time || !v.category || !v.eligibility) return null;
    const result = this.resolveStart(v.date, time);
    if (result.kind !== 'ok') return null;

    const description = (v.description ?? '').trim();
    return {
      title: oneLine(v.title),
      category: v.category,
      startsAt: result.startsAt,
      location: oneLine(v.location),
      contactPerson: oneLine(v.contactPerson),
      capacity: Number(String(v.capacity).trim()),
      eligibility: v.eligibility,
      qualificationText: v.eligibility === 'QUALIFICATION_REQUIRED' ? (v.qualificationText ?? '').trim() : null,
      description: description || null,
    };
  }

  private handleError(err: unknown): void {
    const api = readApiError(err);
    if (api?.status === 403) { this.failure.set('forbidden'); return; }
    if (api?.status === 404 || api?.status === 409) { this.failure.set('unavailable'); return; }
    if (api?.status === 400) {
      const controls = Object.keys(api.fieldErrors)
        .map(field => FIELD_TO_CONTROL[field])
        .filter((name): name is ControlName => !!name);
      for (const name of controls) {
        this.form.controls[name].setErrors({ ...this.form.controls[name].errors, server: true });
        this.form.controls[name].markAsTouched();
      }
      this.formVersion.update(v => v + 1);
      if (controls.length === 0) this.failure.set('invalid');
      return;
    }
    // No answer, a gateway or a 5xx: the opportunity may or may not exist now.
    this.failure.set('unclear');
  }

  private reset(item?: ServeOpportunityDetail): void {
    this.saving.set(false);
    this.failure.set(null);
    this.submitted.set(false);
    // PrimeNG reads internal signals when the form writes values to its controls.
    const wall = item && berlinWallTime(new Date(item.startsAt));
    this.form.reset(item && wall ? {
      title: item.title,
      category: item.category,
      capacity: String(item.capacity),
      date: new Date(wall.year, wall.month - 1, wall.day),
      time: [wall.hour, wall.minute].map(n => String(n).padStart(2, '0')).join(':'),
      location: item.location,
      contactPerson: item.contactPerson,
      eligibility: item.eligibility,
      qualificationText: item.qualificationText ?? '',
      description: item.description ?? '',
    } : {
      title: '',
      category: null,
      capacity: '',
      date: null,
      time: '',
      location: '',
      contactPerson: '',
      eligibility: 'OPEN_TO_ALL',
      qualificationText: '',
      description: '',
    });
  }
}
