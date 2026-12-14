import { Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { injectAppLang } from '../../../core/i18n/language';
import { endOfDay, startOfDay } from '../../event-rsvps/event-rsvp-list/event-rsvp-dialog.component';
import { ANNOUNCEMENT_CATEGORIES, AnnouncementCategory, AnnouncementDto } from '../announcements.model';
import { AnnouncementsService } from '../announcements.service';

export const TITLE_MAX = 100;
/** Length of the server's `location` column. */
export const LOCATION_MAX = 255;

/**
 * Figma: 공지 작성 (222:11617). One form for 추가 and 수정: 제목, 내용,
 * 카테고리 with 상단 고정 beside it, and the 게시 기간 as two dates.
 * 종료일 is optional — without it the 공지 stays up.
 */
@Component({
  selector: 'app-announcement-dialog',
  // Disabled J1 fields can leave focus on the document after a failed save.
  host: { '(document:keydown.escape)': 'closePending()' },
  standalone: true,
  imports: [
    ReactiveFormsModule, TranslatePipe,
    ButtonModule, CheckboxModule, DatePickerModule, DialogModule, InputTextModule, SelectModule, TextareaModule,
  ],
  templateUrl: './announcement-dialog.component.html',
  styleUrl: './announcement-dialog.component.scss',
})
export class AnnouncementDialogComponent {
  private readonly service    = inject(AnnouncementsService);
  private readonly translate  = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lang       = injectAppLang();

  /** Two-way: parent controls open/close via [(visible)]. */
  readonly visible = model(false);
  /** null opens 추가, an announcement opens 수정. */
  readonly announcement = input<AnnouncementDto | null>(null);

  readonly saved  = output<AnnouncementDto>();
  readonly failed = output<void>();

  readonly titleMax = TITLE_MAX;
  readonly locationMax = LOCATION_MAX;
  readonly saving = signal(false);

  readonly isEdit = computed(() => this.announcement() !== null);

  readonly dialogPt = {
    header: { style: { paddingBottom: 'var(--space-16)' } },
  };

  readonly form = inject(FormBuilder).group({
    title:    ['', [Validators.required, Validators.maxLength(TITLE_MAX)]],
    body:     ['', Validators.required],
    location: ['', Validators.maxLength(LOCATION_MAX)],
    contact:  [''],
    tags:     [''],
    category: ['NOTICE' as AnnouncementCategory, Validators.required],
    isPinned: [false],
    startAt:  [null as Date | null, Validators.required],
    endAt:    [null as Date | null],
  }, { validators: endNotBeforeStart });

  readonly categoryOptions = computed(() => {
    this.lang();
    return ANNOUNCEMENT_CATEGORIES.map(value => ({
      value,
      label: this.translate.instant(`announcements.category.${value}`) as string,
    }));
  });

  readonly preview = signal<string | null>(null);
  readonly imageError = signal('');
  readonly removed = signal(false);
  readonly checking = signal(false);
  readonly retryOnly = signal(false);
  private file?: File;
  private localUrl?: string;
  private selection = 0;
  private requestId = '';
  private pending?: { id: string; file: File; form: ReturnType<AnnouncementDialogComponent['form']['getRawValue']> };
  readonly remoteLoading = signal(false);
  readonly linkFailed = signal(false);
  private linkTimer?: ReturnType<typeof setTimeout>;

  finishPreview(url: string, failed: boolean): void {
    if (url !== this.preview() || !this.remoteLoading()) return;
    clearTimeout(this.linkTimer);
    this.remoteLoading.set(false);
    this.linkFailed.set(failed);
  }

  private clearLocal(): void {
    clearTimeout(this.linkTimer);
    this.remoteLoading.set(false);
    this.linkFailed.set(false);
    this.selection++;
    this.checking.set(false);
    if (this.localUrl) URL.revokeObjectURL(this.localUrl);
    this.localUrl = undefined;
    this.file = undefined;
    this.imageError.set('');
  }

  removeImage(): void {
    if (this.saving() || this.retryOnly()) return;
    this.clearLocal();
    this.removed.set(true);
    this.preview.set(null);
  }

  async chooseImage(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.saving() || this.retryOnly()) return;
    const selection = ++this.selection;
    this.checking.set(false);
    this.imageError.set('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.imageError.set('format');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.imageError.set('size');
      return;
    }
    this.checking.set(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (selection !== this.selection) return;
      this.clearLocal();
      this.file = file;
      this.localUrl = url;
      this.removed.set(false);
      this.preview.set(url);
    } catch {
      if (selection === this.selection) this.imageError.set('invalid');
    } finally {
      if (this.localUrl !== url) URL.revokeObjectURL(url);
      if (selection === this.selection) this.checking.set(false);
    }
  }

  constructor() {
    this.destroyRef.onDestroy(() => this.clearLocal());
    effect(() => {
      const a = this.announcement();
      this.clearLocal();
      if (!this.visible()) return;
      this.removed.set(false);
      this.retryOnly.set(false);
      untracked(() => this.form.enable({ emitEvent: false }));
      // J1: keep the original attempt in memory across dialog closes. Editing
      // an existing post must neither overwrite nor consume this pending create.
      if (!a && this.pending) {
        this.requestId = this.pending.id;
        this.file = this.pending.file;
        this.localUrl = URL.createObjectURL(this.file);
        this.preview.set(this.localUrl);
        this.retryOnly.set(true);
        this.imageError.set('uncertain');
        untracked(() => {
          this.form.reset(this.pending!.form, { emitEvent: false });
          this.form.disable({ emitEvent: false });
        });
        return;
      }
      this.requestId = crypto.randomUUID();
      const url = a?.imageUrl ?? null;
      this.preview.set(url);
      if (url) {
        this.remoteLoading.set(true);
        this.linkTimer = setTimeout(() => this.finishPreview(url, true), 15000);
      } else if (a?.imageVersion) {
        this.linkFailed.set(true);
      }

      // PrimeNG reads internal signals when the form writes values to its controls.
      untracked(() => this.form.reset({
        title: a?.title ?? '',
        body: a?.body ?? '',
        location: a?.location ?? '',
        contact: a?.contact ?? '',
        tags: a?.tags?.join('\n') ?? '',
        category: a?.category ?? 'NOTICE',
        isPinned: a?.isPinned ?? false,
        startAt: a ? new Date(a.startAt) : null,
        endAt: a?.endAt ? new Date(a.endAt) : null,
      }));
    });
  }

  endBeforeStart(): boolean { return this.form.hasError('endBeforeStart'); }

  hasError(control: 'title' | 'body' | 'startAt'): boolean {
    const c = this.form.controls[control];
    return c.hasError('required') && (c.touched || c.dirty);
  }

  submit(): void {
    if (this.saving() || this.checking()) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }

    const v = this.form.getRawValue();
    const fields = {
      title: v.title!.trim(),
      body: v.body!.trim(),
      location: v.location?.trim() || null,
      contact: v.contact?.trim() ?? '',
      tags: (v.tags ?? '').split(/\r?\n/).map(tag => tag.trim()).filter(Boolean),
      category: v.category!,
      startAt: startOfDay(v.startAt!).toISOString(),
      endAt: v.endAt ? endOfDay(v.endAt).toISOString() : null,
      isPinned: v.isPinned ?? false,
    };

    const a = this.announcement();
    const request$: Observable<AnnouncementDto> = this.file
      ? this.service.saveWithImage(a?.id, this.requestId, fields, this.file)
      : a
      ? this.service.updateAnnouncement(a.id, {
          ...fields,
          imageUrl: this.preview(),
          ...(this.removed() ? { removeImage: true } : {}),
        })
      : this.service.createAnnouncement(fields);

    // Prevent editing a request already in flight. A replay can return the
    // original announcement without applying any subsequent edits.
    this.form.disable({ emitEvent: false });
    this.saving.set(true);
    request$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.saving.set(false);
          if (!a) this.pending = undefined;
          this.saved.emit(saved);
          this.close();
        },
        error: (error: { status?: number; error?: { message?: string } }) => {
          this.saving.set(false);
          // A generic gateway 503 is ambiguous. Only a confirmed storage
          // rejection from the API guarantees that creation never ran.
          const storageRejected = error.status === 503 &&
            error.error?.message === 'Image storage unavailable. Please retry.';
          const rejected = [400, 401, 403, 413, 415].includes(error.status ?? 0) || storageRejected;
          if (!a && this.file && !rejected) {
            this.pending ??= { id: this.requestId, file: this.file, form: v };
            this.retryOnly.set(true);
          }
          if (!this.retryOnly()) this.form.enable({ emitEvent: false });
          if (this.file) {
            if (this.retryOnly()) this.imageError.set('uncertain');
            else if (error.status === 401 || error.status === 403) this.failed.emit();
            else if (error.status === 413) this.imageError.set('size');
            else if (error.status === 415) this.imageError.set('format');
            else this.imageError.set(error.status === 400 ? 'validation' : 'retry');
          } else {
            this.failed.emit();
          }
        },
      });
  }

  closePending(): void {
    if (this.visible() && this.retryOnly()) this.close();
  }

  close(): void {
    if (!this.saving()) this.visible.set(false);
  }
}

/** 종료일 may be the same day as 시작일, not earlier. */
function endNotBeforeStart(group: AbstractControl): ValidationErrors | null {
  const start = group.get('startAt')?.value as Date | null;
  const end = group.get('endAt')?.value as Date | null;
  return start && end && startOfDay(end) < startOfDay(start) ? { endBeforeStart: true } : null;
}
