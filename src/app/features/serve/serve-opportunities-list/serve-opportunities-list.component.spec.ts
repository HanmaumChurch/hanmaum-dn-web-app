import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';

import { RoleService } from '../../../core/services/role.service';
import { ServeOpportunitySummary } from '../serve-opportunities.model';
import { ServeOpportunitiesService } from '../serve-opportunities.service';
import { ServeOpportunitiesListComponent } from './serve-opportunities-list.component';

const KO = {
  serve: {
    registrations: '{{count}}/{{capacity}}명',
    category: { CLEANING: '청소·정리', WORSHIP: '찬양·예배', SERVICE: '나눔·봉사', OTHER: '기타' },
    eligibility: { OPEN_TO_ALL: '누구나', QUALIFICATION_REQUIRED: '자격 필요' },
    toast: { created: '단기 사역을 올렸습니다.' },
  },
};

function item(publicId: string, startsAt: string, patch: Partial<ServeOpportunitySummary> = {}): ServeOpportunitySummary {
  return {
    publicId, title: `사역 ${publicId}`, category: 'CLEANING', startsAt, location: '본당',
    capacity: 12, eligibility: 'OPEN_TO_ALL', registrationCount: 8, registered: false, ...patch,
  };
}

const ITEMS = [
  item('b', '2027-01-10T09:00:00Z', { category: 'WORSHIP', eligibility: 'QUALIFICATION_REQUIRED' }),
  item('a', '2026-12-13T09:00:00Z'),
];

describe('ServeOpportunitiesListComponent', () => {
  let service: jasmine.SpyObj<ServeOpportunitiesService>;

  beforeEach(() => {
    spyOn(Date, 'now').and.returnValue(Date.parse('2026-12-01T00:00:00Z'));
    service = jasmine.createSpyObj<ServeOpportunitiesService>('ServeOpportunitiesService', [
      'getOpportunities', 'createOpportunity',
    ]);
    service.getOpportunities.and.returnValue(of(ITEMS));
    TestBed.configureTestingModule({
      imports: [ServeOpportunitiesListComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'ko' }),
        { provide: ServeOpportunitiesService, useValue: service },
        { provide: RoleService, useValue: { canCreate: () => true, canDelete: () => true, canWrite: () => true, canRead: () => true, navGroups: signal([]) } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('ko', KO);
    translate.use('ko');
  });

  function render() {
    const fixture = TestBed.createComponent(ServeOpportunitiesListComponent);
    fixture.detectChanges();
    return fixture;
  }

  function testIds(fixture: ReturnType<typeof render>, id: string): HTMLElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`));
  }

  it('lists the next date first, in Berlin time, with Figma badges and 신청 현황', () => {
    const fixture = render();
    const rows = fixture.componentInstance.rows();
    expect(rows.map(r => r.publicId)).toEqual(['a', 'b']);
    expect(rows[0].startsAt).toBe('2026.12.13 (일) 10:00');
    expect(rows[0].registrations).toBe('8/12명');
    expect(rows[0].category).toEqual({ variant: 'neutral', label: '청소·정리' });
    expect(rows[0].eligibility).toEqual({ variant: 'active', label: '누구나' });
    expect(rows[1].eligibility).toEqual({ variant: 'pending', label: '자격 필요' });
    expect(testIds(fixture, 'serve-row').length).toBe(2);
  });

  it('drops started rows when returning to the tab without reloading', () => {
    const fixture = render();
    (Date.now as jasmine.Spy).and.returnValue(Date.parse(ITEMS[1].startsAt));
    document.dispatchEvent(new Event('visibilitychange'));
    fixture.detectChanges();
    expect(fixture.componentInstance.rows().map(row => row.publicId)).toEqual(['b']);
  });

  it('shows the empty state when nothing is planned', () => {
    service.getOpportunities.and.returnValue(of([]));
    const fixture = render();
    expect(testIds(fixture, 'serve-empty').length).toBe(1);
    expect(testIds(fixture, 'serve-row').length).toBe(0);
  });

  it('shows the load error and 다시 시도 repeats only the GET', () => {
    service.getOpportunities.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const fixture = render();
    expect(fixture.componentInstance.failure()).toBe('failed');
    expect(testIds(fixture, 'serve-load-failed').length).toBe(1);

    service.getOpportunities.and.returnValue(of(ITEMS));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(service.getOpportunities).toHaveBeenCalledTimes(2);
    expect(service.createOpportunity).not.toHaveBeenCalled();
    expect(testIds(fixture, 'serve-row').length).toBe(2);
  });

  it('drops loaded rows and shows the access error on 403', () => {
    const fixture = render();
    service.getOpportunities.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.componentInstance.failure()).toBe('forbidden');
    expect(fixture.componentInstance.rows()).toEqual([]);
    expect(testIds(fixture, 'serve-forbidden').length).toBe(1);
    expect(testIds(fixture, 'serve-row').length).toBe(0);
  });

  it('shows one success toast after a save and loads the list again', () => {
    const fixture = render();
    const messages = fixture.debugElement.injector.get(MessageService);
    const add = spyOn(messages, 'add');
    fixture.componentInstance.onSaved();
    expect(add).toHaveBeenCalledOnceWith(jasmine.objectContaining({ severity: 'success', summary: '단기 사역을 올렸습니다.' }));
    expect(service.getOpportunities).toHaveBeenCalledTimes(2);
  });

  it('opens the dialog from 사역 올리기', () => {
    const fixture = render();
    fixture.componentInstance.openAdd();
    expect(fixture.componentInstance.dialogVisible()).toBeTrue();
  });

  it('ignores an older GET that answers after a newer one', () => {
    const first = new Subject<ServeOpportunitySummary[]>();
    const second = new Subject<ServeOpportunitySummary[]>();
    service.getOpportunities.and.returnValues(first, second);
    const fixture = render();
    fixture.componentInstance.load();
    second.next([ITEMS[1]]);
    first.next(ITEMS);
    fixture.detectChanges();
    expect(fixture.componentInstance.rows().map(r => r.publicId)).toEqual(['a']);
  });
});
