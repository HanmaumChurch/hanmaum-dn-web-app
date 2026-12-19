import { Component, ElementRef, HostListener, Injector, OnDestroy, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { Popover, PopoverModule } from 'primeng/popover';

import { injectAppLang } from '../../../core/i18n/language';
import { TrainingCatalogService } from '../../../core/services/training-catalog.service';
import { releasePopover, toggleExclusive } from '../../../core/ui/popover/exclusive-popover';
import { SkeletonComponent } from '../../../core/ui/skeleton/skeleton.component';
import { TrainingRecordComponent } from '../../../core/ui/training-record/training-record.component';
import { inCatalogOrder, trainingRecordViews, withSelectedFirst } from '../../../core/ui/training-record/training-record-view';
import { TrainingDetailsLoader } from './training-details.loader';

/**
 * Read-only 양육 details for one row of the 청년 table (HDT-215). One instance
 * serves the whole table: a tag calls `toggle()` with itself as the anchor, and
 * the popover moves there, loading that member's records on demand.
 *
 * The records are the member detail card's, through the same view rules
 * (HDT-216), with the chosen course first. Focus moves into the popover on open
 * and goes back to the tag on Escape or Tab out; a click elsewhere leaves focus
 * where the click put it.
 */
@Component({
  selector: 'app-training-details-popover',
  standalone: true,
  imports: [ButtonModule, PopoverModule, SkeletonComponent, TrainingRecordComponent, TranslatePipe],
  providers: [TrainingDetailsLoader],
  template: `
    <p-popover
      #popover
      appendTo="body"
      [ariaLabel]="'members.trainingDetails.title' | translate"
      (onShow)="shown()"
      (onHide)="hidden()"
      [pt]="{ content: { class: 'p-0' } }">
      <div
        #body
        tabindex="-1"
        data-testid="training-details"
        class="flex max-h-[min(32rem,calc(100dvh_-_var(--space-32)),var(--training-details-room,100dvh))] w-[min(26rem,calc(100vw_-_var(--space-32)))] flex-col gap-[var(--space-12)] overflow-y-auto p-[var(--space-16)] outline-none [overflow-wrap:anywhere]"
        (keydown.tab)="tabOut($event)"
        (keydown.shift.tab)="tabOut($event)">
        <h2 class="type-h3 text-ink-strong m-0">{{ 'members.trainingDetails.title' | translate }}</h2>
        @switch (state().kind) {
          @case ('loading') {
            <div class="flex flex-col gap-[var(--space-8)]" aria-busy="true" data-testid="training-details-loading">
              <span class="sr-only" role="status">{{ 'members.trainingDetails.loading' | translate }}</span>
              <app-skeleton variant="line" width="40%" />
              <app-skeleton variant="line" />
              <app-skeleton variant="line" width="70%" />
            </div>
          }
          @case ('ready') {
            @for (course of courses(); track course.record.trainingPublicId; let first = $first) {
              <article
                data-testid="training-record"
                class="border-line-subtle flex min-w-0 flex-col gap-[var(--space-8)] [overflow-wrap:anywhere]"
                [class]="first ? '' : 'border-t pt-[var(--space-12)]'">
                <app-training-record [course]="course" />
              </article>
            }
          }
          @case ('empty') {
            <p class="type-body text-ink-muted m-0" data-testid="training-details-empty">
              {{ 'members.detail.trainingEmpty' | translate }}
            </p>
          }
          @case ('forbidden') {
            <p class="type-body text-ink-muted m-0" data-testid="training-details-forbidden">
              {{ 'members.trainingDetails.forbidden' | translate }}
            </p>
          }
          @case ('error') {
            <div class="flex flex-col items-start gap-[var(--space-8)]" data-testid="training-details-error">
              <p class="type-body text-ink m-0" role="alert">{{ 'members.trainingDetails.error' | translate }}</p>
              <p-button
                size="small"
                severity="secondary"
                [label]="'members.trainingDetails.retry' | translate"
                (onClick)="loader.retry()" />
            </div>
          }
        }
      </div>
    </p-popover>
  `,
})
export class TrainingDetailsPopoverComponent implements OnDestroy {
  protected readonly loader = inject(TrainingDetailsLoader);
  private readonly catalog = inject(TrainingCatalogService);
  private readonly lang = injectAppLang();
  private readonly popover = viewChild.required<Popover>('popover');
  private readonly body = viewChild<ElementRef<HTMLElement>>('body');

  /** The tag the popover is anchored to, for its `aria-expanded`. */
  private readonly trigger = signal<HTMLElement | null>(null);
  /** The course of that tag, shown first; null for the 없음 tag. */
  private readonly selected = signal<string | null>(null);
  /** Escape or Tab closed it, so focus goes back to the tag. */
  private returnFocus = false;

  protected readonly state = this.loader.state;
  private readonly injector = inject(Injector);

  protected readonly courses = computed(() => {
    const state = this.state();
    if (state.kind !== 'ready') return [];
    const catalog = this.catalog.entries();
    return withSelectedFirst(
      inCatalogOrder(catalog, trainingRecordViews(catalog, state.trainings, this.lang())),
      this.selected());
  });

  constructor() {
    // The skeleton is short and a move changes the anchor; place it again.
    let shownFor: HTMLElement | null = null;
    effect(() => {
      this.state();
      const trigger = this.trigger();
      // A move reuses the body; start the new tag's course at the top, not
      // where the previous one was scrolled to. Same tag: keep the position.
      const moved = trigger !== shownFor;
      shownFor = trigger;
      afterNextRender(() => {
        if (moved) this.body()?.nativeElement.scrollTo({ top: 0 });
        this.fit();
      }, { injector: this.injector });
    });
  }

  isOpenOn(trigger: HTMLElement): boolean {
    return this.trigger() === trigger;
  }

  /** Opens the popover on `trigger` for `memberId`, moves it there, or closes it. */
  toggle(event: Event, trigger: HTMLElement, memberId: string, selectedName: string | null): void {
    const popover = this.popover();
    if (this.trigger() === trigger) {
      this.returnFocus = false;
      toggleExclusive(popover, event, trigger);
      this.reset();
      return;
    }
    this.returnFocus = false;
    this.trigger.set(trigger);
    this.selected.set(selectedName);
    if (this.loader.activeId() !== memberId || this.state().kind === 'error') this.loader.open(memberId);
    const moving = popover.overlayVisible && !!popover.container;
    toggleExclusive(popover, event, trigger);
    // A move keeps it open, so `onShow` does not fire again to take focus.
    if (moving) this.body()?.nativeElement.focus({ preventScroll: true });
  }

  /** PrimeNG hides on Escape itself; this only marks that focus should return. */
  @HostListener('document:keydown.escape')
  protected escaped(): void {
    if (this.trigger()) this.returnFocus = true;
  }

  /** Tab out of either end closes the popover and lands back on the tag. */
  protected tabOut(event: Event): void {
    const popover = this.popover();
    const container = popover.container;
    if (!container) return;
    const focusable = Array.from(container.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'));
    const shift = (event as KeyboardEvent).shiftKey;
    const edge = shift ? focusable[0] : focusable[focusable.length - 1];
    const active = document.activeElement;
    if (focusable.length > 0 && active !== edge && !(shift && active === event.currentTarget)) return;
    event.preventDefault();
    this.returnFocus = true;
    popover.hide();
  }

  /** Moves focus into the dialog so Tab and Escape act on it (WAI-ARIA dialog pattern). */
  protected shown(): void {
    this.fit();
    this.body()?.nativeElement.focus({ preventScroll: true });
  }

  /**
   * Caps the height to the larger free side of the tag and places the popover
   * there again, so it stays inside the viewport and its body scrolls instead.
   */
  private fit(): void {
    const popover = this.popover();
    const container = popover.container;
    const body = this.body()?.nativeElement;
    const target = this.trigger();
    if (!container || !body || !target || !popover.overlayVisible) return;
    const tag = target.getBoundingClientRect();
    // Room for the arrow gutter and the --space-16 edge margin.
    const margin = 2 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    const room = Math.max(window.innerHeight - tag.bottom, tag.top) - margin;
    body.style.setProperty('--training-details-room', `${Math.max(room, 0)}px`);
    container.removeAttribute('data-p-popover-flipped');
    container.classList.remove('p-popover-flipped');
    popover.align();
  }

  /** End of the leave animation — unless it was a move to another tag. */
  protected hidden(): void {
    const popover = this.popover();
    releasePopover(popover);
    if (popover.overlayVisible) return;
    const trigger = this.trigger();
    const focusInside = !!popover.container?.contains(document.activeElement);
    this.reset();
    if (trigger && (this.returnFocus || focusInside)) trigger.focus({ preventScroll: true });
    this.returnFocus = false;
  }

  ngOnDestroy(): void {
    releasePopover(this.popover(), true);
  }

  private reset(): void {
    this.trigger.set(null);
    this.selected.set(null);
    this.loader.close();
  }
}
