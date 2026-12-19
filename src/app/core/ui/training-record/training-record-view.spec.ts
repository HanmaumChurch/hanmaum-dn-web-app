import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { provideTranslateService } from '@ngx-translate/core';

import { TrainingCatalogEntry, UserTraining } from '../../models/member-activity.model';
import { TrainingRecordComponent } from './training-record.component';
import {
  trainingBadgeVariant,
  trainingRecordView,
  trainingRecordViews,
  TrainingRecordView,
  inCatalogOrder,
  withSelectedFirst,
} from './training-record-view';

const entry = (code: string, publicId: string, name: string, nameKo: string, sortOrder: number): TrainingCatalogEntry => ({
  publicId, code, name, nameKo, sortOrder, category: null, isActive: true, hasCohorts: false, prerequisiteCode: null,
});

const CATALOG = [
  entry('QT_BASIC_SEMINAR', 'qbs', 'Quiet Time Basic Seminar', 'QBS', 1),
  entry('ONE_ON_ONE', 'one', 'One on One', '일대일', 2),
  entry('YOUTH_POWER_DISCIPLESHIP', 'disc', 'Youth Power Discipleship', '청년 파워제자반', 3),
];

const record = (patch: Partial<UserTraining>): UserTraining => ({
  trainingPublicId: 'qbs', name: 'Quiet Time Basic Seminar', status: 'COMPLETED',
  appliedOn: '2024-01-05', startedOn: '2024-02-02', completedAt: '2024-09-11',
  cohortText: '12기', mentorNameRaw: 'Test Mentor', note: 'Wednesday',
  ...patch,
});

describe('trainingRecordView', () => {
  it('shows 기수 for QBS, in the UI language', () => {
    const v = trainingRecordView(CATALOG, record({}), 'ko');
    expect(v).toEqual(jasmine.objectContaining({ name: 'QBS', showCohort: true, showMentor: false }));
  });

  it('shows 양육자 for 일대일', () => {
    const v = trainingRecordView(CATALOG, record({ trainingPublicId: 'one', name: 'One on One' }), 'en');
    expect(v).toEqual(jasmine.objectContaining({ name: 'One on One', showCohort: false, showMentor: true }));
  });

  it('shows 기수 for 청년 파워제자반', () => {
    const v = trainingRecordView(CATALOG, record({ trainingPublicId: 'disc', name: 'Youth Power Discipleship' }), 'ko');
    expect(v).toEqual(jasmine.objectContaining({ name: '청년 파워제자반', showCohort: true, showMentor: false }));
  });

  it('resolves by public id first, so a renamed course keeps its catalog name', () => {
    const v = trainingRecordView(CATALOG, record({ name: 'Old name' }), 'ko');
    expect(v.name).toBe('QBS');
  });

  it('falls back to the DTO name and neither extra field for an unknown course', () => {
    const v = trainingRecordView(CATALOG, record({ trainingPublicId: 'x', name: 'Kairos' }), 'ko');
    expect(v).toEqual(jasmine.objectContaining({ name: 'Kairos', showCohort: false, showMentor: false }));
  });

  it('maps a missing record list to no views', () => {
    expect(trainingRecordViews(CATALOG, undefined, 'ko')).toEqual([]);
  });

  it('colors the badge by 상태', () => {
    expect(trainingBadgeVariant('APPLIED')).toBe('neutral');
    expect(trainingBadgeVariant('IN_PROGRESS')).toBe('training-progress');
    expect(trainingBadgeVariant('COMPLETED')).toBe('training-completed');
    expect(trainingBadgeVariant('DROPPED')).toBe('deleted');
  });
});

describe('withSelectedFirst', () => {
  const views = trainingRecordViews(CATALOG, [
    record({}),
    record({ trainingPublicId: 'one', name: 'One on One' }),
    record({ trainingPublicId: 'disc', name: 'Youth Power Discipleship' }),
  ], 'en');
  const names = (vs: TrainingRecordView[]) => vs.map(v => v.record.name);

  it('puts the chosen course first and keeps the rest in order', () => {
    expect(names(withSelectedFirst(views, 'Youth Power Discipleship')))
      .toEqual(['Youth Power Discipleship', 'Quiet Time Basic Seminar', 'One on One']);
  });

  it('keeps the order when nothing or an absent course is chosen', () => {
    expect(names(withSelectedFirst(views, null))).toEqual(names(views));
    expect(names(withSelectedFirst(views, 'Kairos'))).toEqual(names(views));
  });
});

describe('inCatalogOrder', () => {
  it('sorts by catalog sortOrder and puts unknown courses last in their given order', () => {
    const views = trainingRecordViews(CATALOG, [
      record({ trainingPublicId: 'x1', name: 'Kairos' }),
      record({ trainingPublicId: 'disc', name: 'Youth Power Discipleship' }),
      record({ trainingPublicId: 'x2', name: 'Alpha' }),
      record({ trainingPublicId: 'one', name: 'One on One' }),
      record({}),
    ], 'en');
    expect(inCatalogOrder(CATALOG, views).map(v => v.record.name)).toEqual([
      'Quiet Time Basic Seminar', 'One on One', 'Youth Power Discipleship', 'Kairos', 'Alpha',
    ]);
  });
});

@Component({
  standalone: true,
  imports: [TrainingRecordComponent],
  template: `<article><app-training-record [course]="view()" /></article>`,
})
class HostComponent {
  readonly view = signal<TrainingRecordView>(trainingRecordView(CATALOG, record({}), 'ko'));
}

describe('TrainingRecordComponent', () => {
  function render(view: TrainingRecordView) {
    TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideTranslateService({ fallbackLang: 'ko' })] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.view.set(view);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      heading: el.querySelector('h3')?.textContent?.trim(),
      terms: Array.from(el.querySelectorAll('dt'), c => c.textContent?.trim()),
      values: Array.from(el.querySelectorAll('dd'), c => c.textContent?.trim()),
      badge: el.querySelector('app-badge')?.textContent?.trim(),
    };
  }

  it('renders the dates, 기수 and 기타 of a QBS record', () => {
    const r = render(trainingRecordView(CATALOG, record({}), 'ko'));
    expect(r.heading).toBe('QBS');
    expect(r.badge).toContain('members.trainingStatus.COMPLETED');
    expect(r.terms).toEqual(['groups.record.appliedOn', 'groups.record.startedOn', 'groups.record.completedAt',
      'groups.record.cohort', 'groups.record.note']);
    expect(r.values).toEqual(['2024-01-05', '2024-02-02', '2024-09-11', '12기', 'Wednesday']);
  });

  it('renders 양육자 instead of 기수 for 일대일', () => {
    const r = render(trainingRecordView(CATALOG, record({ trainingPublicId: 'one', name: 'One on One' }), 'ko'));
    expect(r.values).toEqual(['2024-01-05', '2024-02-02', '2024-09-11', 'Test Mentor', 'Wednesday']);
  });

  it('renders dashes for every missing or blank value of an incomplete record', () => {
    const r = render(trainingRecordView(CATALOG, {
      trainingPublicId: 'disc', name: 'Youth Power Discipleship', status: 'APPLIED', completedAt: null,
      cohortText: '   ', note: null,
    }, 'ko'));
    expect(r.values).toEqual(['—', '—', '—', '—', '—']);
  });
});
