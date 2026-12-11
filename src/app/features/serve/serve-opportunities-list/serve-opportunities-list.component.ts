import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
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
import { SectionHeaderComponent } from '../../../core/ui/section-header/section-header.component';
import { SkeletonComponent } from '../../../core/ui/skeleton/skeleton.component';
import { BadgeVariant } from '../../../core/ui/variant-tokens';
import { formatBerlinDateTime } from '../berlin-time';
import { ServeOpportunityDialogComponent } from '../serve-opportunity-dialog/serve-opportunity-dialog.component';
import {
  SERVE_ELIGIBILITY_BADGE,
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
    RouterLink, TranslatePipe, ButtonModule, ToastModule,
    BadgeComponent, EmptyStateComponent, PageHeaderComponent, SectionHeaderComponent, SkeletonComponent,
    ServeOpportunityDialogComponent,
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
  private readonly lang       = injectAppLang();

  protected readonly canWrite = computed(() => this.roles.canWrite('serveOpportunities'));

  readonly loading = signal(true);
  readonly failure = signal<ListFailure | null>(null);
  readonly items = signal<ServeOpportunitySummary[]>([]);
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

  ngOnInit(): void {
    this.load();
  }

  /** Only the newest request may update the list; an older answer is dropped. */
  private readonly reload$ = new Subject<void>();

  private readonly listener = this.reload$
    .pipe(
      switchMap(() => this.service.getOpportunities().pipe(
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

  openAdd(): void {
    this.dialogVisible.set(true);
  }

  onSaved(): void {
    this.messages.add({ severity: 'success', summary: this.translate.instant('serve.toast.created') });
    this.load();
  }
}
