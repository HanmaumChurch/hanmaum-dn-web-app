import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, Observable, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import { ButtonModule } from 'primeng/button';
import { ServeCancelDialogComponent } from '../serve-cancel-dialog/serve-cancel-dialog.component';

import { BadgeComponent } from '../../../core/ui/badge/badge.component';
import { ServeOpportunityDialogComponent } from '../serve-opportunity-dialog/serve-opportunity-dialog.component';
import { readApiError } from '../../../core/http/api-error';
import { injectAppLang } from '../../../core/i18n/language';
import { RoleService } from '../../../core/services/role.service';
import { AvatarComponent } from '../../../core/ui/avatar/avatar.component';
import { EmptyStateComponent } from '../../../core/ui/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../core/ui/page-header/page-header.component';
import { SectionHeaderComponent } from '../../../core/ui/section-header/section-header.component';
import { SkeletonComponent } from '../../../core/ui/skeleton/skeleton.component';
import { formatBerlinDateTime } from '../berlin-time';
import { ServeOpportunityDetail, ServeRegistration } from '../serve-opportunities.model';
import { ServeOpportunitiesService } from '../serve-opportunities.service';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

type RegistrationsState =
  | { kind: 'loading' | 'started' | 'failed' }
  | { kind: 'loaded'; entries: ServeRegistration[] };

type DetailState =
  | { kind: 'loading' | 'forbidden' | 'notFound' | 'failed' }
  | { kind: 'loaded'; detail: ServeOpportunityDetail; registrations: RegistrationsState };

function detailError(status: number | undefined): DetailState {
  if (status === 403) return { kind: 'forbidden' };
  return { kind: status === 404 ? 'notFound' : 'failed' };
}

@Component({
  selector: 'app-serve-opportunity-detail',
  imports: [
    ButtonModule, ServeCancelDialogComponent, BadgeComponent, ServeOpportunityDialogComponent,
    TranslatePipe, AvatarComponent, EmptyStateComponent, PageHeaderComponent,
    SectionHeaderComponent, SkeletonComponent,
  ],
  templateUrl: './serve-opportunity-detail.component.html',
})
export class ServeOpportunityDetailComponent {
  protected readonly canWrite = computed(() => this.roles.canWrite('serveOpportunities'));
  protected readonly editing = signal(false);
  protected readonly conflict = signal(false);
  protected readonly confirming = signal(false);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(ServeOpportunitiesService);
  private readonly roles = inject(RoleService);
  private readonly lang = injectAppLang();
  private readonly retry = new Subject<number>();
  private readonly canRead = computed(() => this.roles.canRead('serveOpportunities'));

  // Switching IDs, retrying or losing access cancels the previous request and clears its names.
  private readonly result = toSignal(
    combineLatest([this.route.paramMap, toObservable(this.canRead)]).pipe(
      switchMap(([params, canRead]) => this.retry.pipe(
        startWith(0),
        map(status => ({ params, status, canRead })),
      )),
      switchMap(({ params, status, canRead }): Observable<DetailState> => {
        this.editing.set(false);
        this.confirming.set(false);
        this.conflict.set(status === 409);
        if (status === 404) return of({ kind: 'notFound' });
        if (!canRead || status === 403) return of({ kind: 'forbidden' });
        const publicId = params.get('publicId');
        if (!publicId || !UUID.test(publicId)) return of({ kind: 'notFound' });

        return this.service.getOpportunity(publicId).pipe(
          switchMap(detail => detail.hasStarted
            ? of<DetailState>({ kind: 'loaded', detail, registrations: { kind: 'started' } })
            : this.loadRegistrations(publicId, detail)),
          catchError(error => of(detailError(readApiError(error)?.status))),
          startWith<DetailState>({ kind: 'loading' }),
        );
      }),
    ),
    { initialValue: { kind: 'loading' } as DetailState },
  );

  protected readonly state = computed<DetailState>(() =>
    this.canRead() ? this.result() : { kind: 'forbidden' });

  protected readonly startsAt = computed(() => {
    const state = this.state();
    return state.kind === 'loaded' ? formatBerlinDateTime(state.detail.startsAt, this.lang()) : '';
  });

  private loadRegistrations(publicId: string, detail: ServeOpportunityDetail): Observable<DetailState> {
    return this.service.getRegistrations(publicId).pipe(
      map((entries): DetailState => ({ kind: 'loaded', detail, registrations: { kind: 'loaded', entries } })),
      catchError((error: unknown) => {
        const api = readApiError(error);
        if (api?.status === 403 || api?.status === 404) return of(detailError(api.status));
        const started = api?.status === 409 && api.code === 'SERVE_OPPORTUNITY_STARTED';
        return of<DetailState>({
          kind: 'loaded', detail, registrations: { kind: started ? 'started' : 'failed' },
        });
      }),
      startWith<DetailState>({ kind: 'loaded', detail, registrations: { kind: 'loading' } }),
    );
  }

  protected load(): void {
    this.retry.next(0);
  }

  protected actionFailed(status: number): void {
    if (status === 403 || status === 404 || status === 409) this.retry.next(status);
  }

  protected showHistory(): void {
    this.confirming.set(false);
    void this.router.navigate(['/serve/opportunities'], { queryParams: { tab: 'history' } });
  }

  protected goBack(): void {
    const view = this.state();
    if (view.kind === 'loaded' && view.detail.cancelled) return this.showHistory();
    void this.router.navigate(['/serve/opportunities']);
  }
}
