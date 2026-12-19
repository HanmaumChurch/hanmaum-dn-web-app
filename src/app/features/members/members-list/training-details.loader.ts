import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { EMPTY, Subject, catchError, map, of, switchMap } from 'rxjs';

import { UserTraining } from '../../../core/models/member-activity.model';
import { MemberService } from '../member.service';

/** What the 양육 popover shows for the member it was opened on (HDT-217). */
export type TrainingDetailsState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading'; readonly memberId: string }
  | { readonly kind: 'ready'; readonly memberId: string; readonly trainings: readonly UserTraining[] }
  | { readonly kind: 'empty'; readonly memberId: string }
  | { readonly kind: 'forbidden'; readonly memberId: string }
  | { readonly kind: 'error'; readonly memberId: string };

type Settled = Exclude<TrainingDetailsState, { kind: 'idle' } | { kind: 'loading' }>;

/**
 * Loads one member's stored training records on demand, for the 청년 table popover.
 *
 * The list payload carries only course names and statuses; dates, 기수, 양육자 and 기타
 * come from `GET /v1/members/{id}`, which has the same ADMIN rule as the list — so
 * nothing is fetched until a tag is activated, and the bulk response stays as it is.
 *
 * One member at a time: opening B or closing clears A's content at once, and A's
 * request is cancelled by `switchMap`. A result is applied only while its member is
 * still the active one, so a late answer — data or error — can never replace B.
 * A 403 is its own state, kept apart from a recoverable error that offers retry.
 *
 * Provided per component: it holds that view's open popover and nothing else.
 */
@Injectable()
export class TrainingDetailsLoader {
  private readonly memberService = inject(MemberService);
  private readonly requests = new Subject<string | null>();
  private readonly current = signal<TrainingDetailsState>({ kind: 'idle' });

  readonly state = this.current.asReadonly();

  constructor() {
    this.requests
      .pipe(
        switchMap(memberId => memberId === null ? EMPTY : this.memberService.getMember(memberId).pipe(
          map((member): Settled => member.trainings?.length
            ? { kind: 'ready', memberId, trainings: member.trainings }
            : { kind: 'empty', memberId }),
          catchError((err: unknown) => of<Settled>(
            err instanceof HttpErrorResponse && err.status === 403
              ? { kind: 'forbidden', memberId }
              : { kind: 'error', memberId })),
        )),
        takeUntilDestroyed(),
      )
      .subscribe(settled => {
        if (this.activeId() === settled.memberId) this.current.set(settled);
      });
  }

  /** The member the popover is open on, or null when it is closed. */
  activeId(): string | null {
    const state = this.current();
    return state.kind === 'idle' ? null : state.memberId;
  }

  open(memberId: string): void {
    this.current.set({ kind: 'loading', memberId });
    this.requests.next(memberId);
  }

  /** Asks again for the active member only, and only after a recoverable error. */
  retry(): void {
    const state = this.current();
    if (state.kind === 'error') this.open(state.memberId);
  }

  close(): void {
    if (this.current().kind === 'idle') return;
    this.current.set({ kind: 'idle' });
    this.requests.next(null);
  }
}
