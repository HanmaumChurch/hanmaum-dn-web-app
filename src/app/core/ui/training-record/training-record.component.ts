import { Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { BadgeComponent } from '../badge/badge.component';
import { DefinitionRowComponent } from '../definition-list/definition-row.component';
import { trainingBadgeVariant, TrainingRecordView } from './training-record-view';

/**
 * The body of one 양육 record — name, 상태, the three dates, 기수/양육자 and 기타 —
 * shared by the member detail card and the 청년 table popover (HDT-201, HDT-216).
 *
 * Rendered inside the caller's `article` with `display: contents`, so the card keeps its
 * layout: the caller owns the element, its separator classes and its test id.
 */
@Component({
  selector: 'app-training-record',
  host: { class: 'contents' },
  standalone: true,
  imports: [BadgeComponent, DefinitionRowComponent, TranslatePipe],
  template: `
    @let t = course().record;
    <div class="flex flex-wrap items-center gap-[var(--space-8)]">
      <h3 class="type-body text-ink-strong m-0 font-semibold">{{ course().name }}</h3>
      <app-badge [variant]="variant(t.status)" [label]="('members.trainingStatus.' + t.status) | translate" />
    </div>
    <dl class="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-[var(--space-8)]">
      <app-definition-row [term]="'groups.record.appliedOn' | translate" [value]="t.appliedOn || '—'" />
      <app-definition-row [term]="'groups.record.startedOn' | translate" [value]="t.startedOn || '—'" />
      <app-definition-row [term]="'groups.record.completedAt' | translate" [value]="t.completedAt || '—'" />
    </dl>
    <dl class="m-0 flex flex-col gap-[var(--space-4)]">
      @if (course().showCohort) {
        <app-definition-row layout="inline" [term]="'groups.record.cohort' | translate" [value]="t.cohortText?.trim() || '—'" />
      } @else if (course().showMentor) {
        <app-definition-row layout="inline" [term]="'groups.record.mentor' | translate" [value]="t.mentorNameRaw?.trim() || '—'" />
      }
      <app-definition-row layout="inline" [term]="'groups.record.note' | translate" [value]="t.note?.trim() || '—'" />
    </dl>
  `,
})
export class TrainingRecordComponent {
  readonly course = input.required<TrainingRecordView>();

  protected readonly variant = trainingBadgeVariant;
}
