import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, catchError, finalize, map, of, switchMap, takeUntil } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';

import { readApiError } from '../../../core/http/api-error';
import { injectAppLang } from '../../../core/i18n/language';
import { RoleService } from '../../../core/services/role.service';
import { BadgeComponent } from '../../../core/ui/badge/badge.component';
import { EmptyStateComponent } from '../../../core/ui/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../core/ui/page-header/page-header.component';
import { SegmentedControlComponent } from '../../../core/ui/segmented-control/segmented-control.component';
import { SkeletonComponent } from '../../../core/ui/skeleton/skeleton.component';
import { BadgeVariant } from '../../../core/ui/variant-tokens';
import { ServeCancelDialogComponent } from '../serve-cancel-dialog/serve-cancel-dialog.component';
import { atStart } from '../serve-start';
import { formatBerlinDateTime } from '../berlin-time';
import { ServeOpportunityDialogComponent } from '../serve-opportunity-dialog/serve-opportunity-dialog.component';
import {
  SERVE_ELIGIBILITY_BADGE,
  ServeOpportunityDetail,
  ServeOpportunitySummary,
  sortByStart,
} from '../serve-opportunities.model';
import { ServeOpportunitiesService } from '../serve-opportunities.service';

/** Why the list is not shown. */
export type ListFailure = 'failed' | 'forbidden';

export interface ServeOpportunityRow {
  publicId: string;
  title: string;
  startsAt: string;
  location: string;
  category: { variant: BadgeVariant; label: string };
  eligibility: { variant: BadgeVariant; label: string };
  registrations: string;
}

/**
 * Figma: 07 · Screens & Prototype › 단기 사역.
 *
 * One card with the upcoming opportunities, next date first. 사역 올리기 opens
 * the dialog; after a save the list is loaded again from the server.
 */
@Component({
  selector: 'app-serve-opportunities-list',
  standalone: true,
  imports: [
    SegmentedControlComponent, RouterLink, TranslatePipe, ButtonModule, ToastModule,
    BadgeComponent, EmptyStateComponent, PageHeaderComponent, SkeletonComponent,
    ServeCancelDialogComponent, ServeOpportunityDialogComponent,
  ],
  providers: [MessageService],
  templateUrl: './serve-opportunities-list.component.html',
})
export class ServeOpportunitiesListComponent implements OnInit {
  private readonly service    = inject(ServeOpportunitiesService);
  private readonly messages   = inject(MessageService);
  private readonly translate  = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly roles      = inject(RoleService);
  protected readonly canCreate = computed(() => this.roles.canCreate('serveOpportunities'));
  protected readonly mayDelete = computed(() => this.roles.canDelete('serveOpportunities'));
  private readonly lang       = injectAppLang();

  protected readonly canWrite = computed(() => this.roles.canWrite('serveOpportunities'));

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly tab = signal('upcoming');

  selectTab(tab: string): void {
    if (this.tab() === tab) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'history' ? 'history' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  readonly loading = signal(true);
  readonly failure = signal<ListFailure | null>(null);
  readonly items = signal<ServeOpportunitySummary[]>([]);
  protected readonly fetching = signal<string | null>(null);
  protected readonly editing = signal<ServeOpportunityDetail | undefined>(undefined);
  protected readonly cancelling = signal<ServeOpportunityRow | null>(null);
  readonly dialogVisible = signal(false);

  readonly rows = computed<ServeOpportunityRow[]>(() => {
    const lang = this.lang();
    return sortByStart(this.items()).map(item => ({
      publicId: item.publicId,
      title: item.title,
      startsAt: formatBerlinDateTime(item.startsAt, lang),
      location: item.location,
      category: {
        variant: 'neutral' as BadgeVariant,
        label: this.translate.instant(`serve.category.${item.category}`) as string,
      },
      eligibility: {
        variant: SERVE_ELIGIBILITY_BADGE[item.eligibility],
        label: this.translate.instant(`serve.eligibility.${item.eligibility}`) as string,
      },
      registrations: this.translate.instant('serve.registrations', {
        count: item.registrationCount,
        capacity: item.capacity,
      }) as string,
    }));
  });

  constructor() {
    // Only the nearest upcoming start needs a timer. History is read-only.
    effect(onCleanup => {
      if (this.tab() !== 'upcoming') return;
      const next = sortByStart(this.items())[0];
      if (!next) return;
      const subscription = atStart(next.startsAt).subscribe(() => {
        const now = Date.now();
        const upcoming = this.items().filter(item => Date.parse(item.startsAt) > now);
        this.items.set(upcoming);
        const active = this.cancelling() ?? (this.dialogVisible() ? this.editing() : undefined);
        if (active && !upcoming.some(item => item.publicId === active.publicId)) {
          this.cancelling.set(null);
          this.dialogVisible.set(false);
          this.messages.add({ severity: 'error', summary: this.translate.instant('serve.detail.started') });
        }
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.tab.set(params.get('tab') === 'history' ? 'history' : 'upcoming');
      this.load();
    });
  }

  /** Only the newest request may update the list; an older answer is dropped. */
  private readonly reload$ = new Subject<void>();

  private readonly listener = this.reload$
    .pipe(
      switchMap(() => (this.tab() === 'history' ? this.service.getHistory() : this.service.getOpportunities()).pipe(
        map(items => ({ items, error: null as unknown })),
        catchError(error => of({ items: null, error })),
      )),
      takeUntilDestroyed(this.destroyRef),
    )
    .subscribe(({ items, error }) => {
      this.loading.set(false);
      if (items) {
        this.items.set(items);
        return;
      }
      // Nothing from an earlier load stays on screen once access or the network fails.
      this.items.set([]);
      this.failure.set(readApiError(error)?.status === 403 ? 'forbidden' : 'failed');
    });

  /** GET only — 다시 시도 and 목록 새로고침 never repeat a POST. */
  load(): void {
    this.loading.set(true);
    this.failure.set(null);
    this.reload$.next();
  }

  protected openEdit(row: ServeOpportunityRow): void {
    if (!this.canWrite() || this.fetching() || this.tab() !== 'upcoming') return;
    this.fetching.set(row.publicId);
    this.service.getOpportunity(row.publicId)
      .pipe(
        takeUntil(this.reload$),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.fetching.set(null)),
      )
      .subscribe({
        next: detail => {
          if (!this.canWrite() || this.tab() !== 'upcoming' || this.dialogVisible()) return;
          if (detail.cancelled || detail.hasStarted) {
            this.messages.add({ severity: 'error', summary: this.translate.instant('serve.dialog.failure.unavailable') });
            this.load();
            return;
          }
          this.editing.set(detail);
          this.dialogVisible.set(true);
        },
        error: err => {
          const status = readApiError(err)?.status;
          const key = status === 403 ? 'serve.forbidden'
            : status === 404 ? 'serve.detail.notFound' : 'serve.detail.loadFailed';
          this.messages.add({ severity: 'error', summary: this.translate.instant(key) });
        },
      });
  }

  openAdd(): void {
    if (!this.canCreate()) return;
    this.editing.set(undefined);
    this.dialogVisible.set(true);
  }

  onSaved(): void {
    const key = this.editing() ? 'serve.toast.updated' : 'serve.toast.created';
    this.messages.add({ severity: 'success', summary: this.translate.instant(key) });
    if (this.tab() === 'history') this.selectTab('upcoming');
    else this.load();
  }
}
