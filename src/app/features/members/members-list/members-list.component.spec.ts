import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter, convertToParamMap } from '@angular/router';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';

import { MembersListComponent } from './members-list.component';
import { TrainingCatalogService } from '../../../core/services/training-catalog.service';
import { TrainingCatalogEntry } from '../../../core/models/member-activity.model';
import { Member, MemberSummary } from '../../../core/models/member.model';
import { MemberService, UNASSIGNED_GROUP } from '../member.service';
import { BreakpointService } from '../../../core/ui/breakpoint.service';
import { RoleService } from '../../../core/services/role.service';

/** Three coded courses in catalog order plus one the stage rule knows nothing about. */
function catalogEntry(
  code: string,
  name: string,
  nameKo: string,
  sortOrder: number,
): TrainingCatalogEntry {
  return {
    publicId: `id-${code}`,
    code,
    name,
    nameKo,
    category: null,
    sortOrder,
    hasCohorts: false,
    isActive: true,
    prerequisiteCode: null,
  };
}

const CATALOG: TrainingCatalogEntry[] = [
  catalogEntry('QT_BASIC_SEMINAR', 'QT Basic Seminar', '큐베세', 1),
  catalogEntry('ONE_ON_ONE', 'One-to-One Discipleship Training', '일대일', 2),
  catalogEntry('YOUTH_POWER_DISCIPLESHIP', 'Youth Power Discipleship', '제자반', 3),
  catalogEntry('SUMMER_RETREAT', 'Summer Retreat', '여름수련회', 9),
];

function member(trainings: MemberSummary['trainings']): MemberSummary {
  return {
    publicId: 'm-1',
    lastName: '김',
    firstName: '청년',
    email: null,
    memberStatus: 'ACTIVE',
    baptism: 'GENERAL_BAPTIZED',
    groupName: null,
    trainings,
  };
}

describe('MembersListComponent — 양육 tags', () => {
  let component: MembersListComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'en' }),
      ],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { members: { stage: { none: 'None' } } }, true);
    translate.setTranslation('ko', { members: { stage: { none: '없음' } } }, true);
    translate.use('en');

    TestBed.inject(TrainingCatalogService).entries.set(CATALOG);
    component = TestBed.createComponent(MembersListComponent).componentInstance;
  });

  it('shows every completed course, in catalog order, not just the highest one', () => {
    const tags = component.trainingTags(
      member([
        { name: 'Youth Power Discipleship', status: 'COMPLETED' },
        { name: 'QT Basic Seminar', status: 'COMPLETED' },
      ]),
    );

    expect(tags).toEqual([
      { label: 'QT Basic Seminar', stage: 'qbs', trainingName: 'QT Basic Seminar', opensDetails: true },
      { label: 'Youth Power Discipleship', stage: 'discipleship', trainingName: 'Youth Power Discipleship', opensDetails: true },
    ]);
  });

  it('ignores courses that are only in progress and falls back to 없음, which opens the details', () => {
    const tags = component.trainingTags(
      member([{ name: 'One-to-One Discipleship Training', status: 'IN_PROGRESS' }]),
    );

    expect(tags).toEqual([{ label: 'None', stage: 'none', trainingName: null, opensDetails: true }]);
  });

  it('lets a 없음 tag for applied-only courses open the details too (HDT-215)', () => {
    const tags = component.trainingTags(member([{ name: 'QT Basic Seminar', status: 'APPLIED' }]));

    expect(tags).toEqual([{ label: 'None', stage: 'none', trainingName: null, opensDetails: true }]);
  });

  it('renders 없음 for a member without any training at all', () => {
    expect(component.trainingTags(member(undefined)))
      .toEqual([{ label: 'None', stage: 'none', trainingName: null, opensDetails: false }]);
    expect(component.trainingTags(member([])))
      .toEqual([{ label: 'None', stage: 'none', trainingName: null, opensDetails: false }]);
  });

  it('gives a course outside the three stages a neutral pill, sorted by the catalog', () => {
    const tags = component.trainingTags(
      member([
        { name: 'Summer Retreat', status: 'COMPLETED' },
        { name: 'QT Basic Seminar', status: 'COMPLETED' },
      ]),
    );

    expect(tags).toEqual([
      { label: 'QT Basic Seminar', stage: 'qbs', trainingName: 'QT Basic Seminar', opensDetails: true },
      { label: 'Summer Retreat', stage: 'none', trainingName: 'Summer Retreat', opensDetails: true },
    ]);
  });

  it('switches the tag labels to the Korean catalog names with the UI language', () => {
    TestBed.inject(TranslateService).use('ko');

    const tags = component.trainingTags(
      member([{ name: 'Youth Power Discipleship', status: 'COMPLETED' }]),
    );

    expect(tags).toEqual([
      { label: '제자반', stage: 'discipleship', trainingName: 'Youth Power Discipleship', opensDetails: true },
    ]);
  });

  it('formats 최근 활동 with hyphens as in Figma (#130)', () => {
    expect(component.shortDate('2026-09-14T08:30:00Z')).toBe('2026-09-14');
    expect(component.shortDate(null)).toBe('—');
  });
});

// #78: 상태 is one select like 세례, and it keeps what the four chips did — the
// 대기중 count and the Home deep link `/members?status=PENDING`.
describe('MembersListComponent — 상태 select', () => {
  function setup(queryParams: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'en' }),
        // ChromeHeadless opens at 800px; the chips are only always visible from 834px (#133).
        { provide: BreakpointService, useValue: { isPhone: signal(false) } },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap(queryParams)) } },
      ],
    });

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      members: {
        subtitle: '{{total}} members registered',
        subtitleDeleted: '{{total}} deleted members · admins can restore or permanently delete them',
        filters: { status: 'Status', statusAll: 'All statuses', baptismAll: 'All baptisms' },
        status: { PENDING: 'Pending', ACTIVE: 'Active', INACTIVE: 'Inactive', REJECTED: 'Rejected', DELETED: 'Deleted' },
      },
    }, true);
    translate.use('en');

    const fixture = TestBed.createComponent(MembersListComponent);
    return { fixture, component: fixture.componentInstance, service: TestBed.inject(MemberService) };
  }

  it('lists 전체 first, then the statuses in the Figma order with the 대기중 count', () => {
    const { component, service } = setup();
    service.pendingCount.set(3);

    expect(component.statusOptions()).toEqual([
      { label: 'All statuses', value: null },
      { label: 'Pending (3)', value: 'PENDING' },
      { label: 'Active', value: 'ACTIVE' },
      { label: 'Inactive', value: 'INACTIVE' },
      { label: 'Rejected', value: 'REJECTED' },
      { label: 'Deleted', value: 'DELETED' },
    ]);
  });

  it('updates the 대기중 label when the count is refreshed', () => {
    const { component, service } = setup();
    service.pendingCount.set(3);
    expect(component.statusOptions()[1].label).toBe('Pending (3)');

    service.pendingCount.set(2);
    expect(component.statusOptions()[1].label).toBe('Pending (2)');
  });

  it('writes the chosen status to the service, and 전체 clears it', () => {
    const { component, service } = setup();
    const setStatus = spyOn(service, 'setStatus');

    component.onStatusChange('INACTIVE');
    component.onStatusChange(null);

    expect(setStatus.calls.allArgs()).toEqual([['INACTIVE'], [null]]);
  });

  it('renders 상태 as a filter chip, unselected while 전체 is chosen (#131)', () => {
    const { fixture } = setup();
    fixture.detectChanges();
    const chip = fixture.debugElement.query(By.css('app-filter-select app-filter-chip'));
    expect(chip.componentInstance.label()).toBe('Status');
    expect(chip.componentInstance.selected()).toBeFalse();
  });

  it('shows 대기중 selected after the Home deep link', async () => {
    const { fixture, service } = setup({ status: 'PENDING' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(service.status()).toBe('PENDING');
    const chip = fixture.debugElement.query(By.css('app-filter-select app-filter-chip'));
    expect(chip.componentInstance.label()).toBe('Status · Pending (0)');
    expect(chip.componentInstance.selected()).toBeTrue();
  });

  it('switches the subtitle for the 삭제됨 filter like Figma (#144)', async () => {
    const { fixture, service } = setup({ status: 'DELETED' });
    fixture.detectChanges();
    await fixture.whenStable();
    service.total.set(12);
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('app-page-header') as HTMLElement;
    expect(header.textContent).toContain('12 deleted members · admins can restore or permanently delete them');

    service.setStatus(null);
    service.total.set(40);
    fixture.detectChanges();
    expect(header.textContent).toContain('40 members registered');
  });
});

// #79: one select per column except 이름 — 순, 양육 and 사역 join 상태 and 세례.
describe('MembersListComponent — 순/양육/사역 selects', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'en' }),
        // ChromeHeadless opens at 800px; the chips are only always visible from 834px (#133).
        { provide: BreakpointService, useValue: { isPhone: signal(false) } },
      ],
    });

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      members: {
        unassigned: 'Unassigned',
        filters: { groupAll: 'All groups', trainingAll: 'All trainings', ministryAll: 'All ministries' },
      },
    }, true);
    translate.use('en');

    const fixture = TestBed.createComponent(MembersListComponent);
    return {
      fixture,
      component: fixture.componentInstance,
      service: TestBed.inject(MemberService),
      http: TestBed.inject(HttpTestingController),
    };
  }

  function ok<T>(data: T) {
    return { success: true, message: null, data };
  }

  it('offers 전체, then 미배정, then every group', () => {
    const { fixture, component, http } = setup();
    fixture.detectChanges();
    http
      .expectOne(r => r.url.endsWith('/v1/church-groups'))
      .flush(ok([{ publicId: 'g-1', name: '1순' }, { publicId: 'g-2', name: '2순' }]));

    expect(component.groupFilterOptions()).toEqual([
      { label: 'All groups', value: null },
      { label: 'Unassigned', value: UNASSIGNED_GROUP },
      { label: '1순', value: 'g-1' },
      { label: '2순', value: 'g-2' },
    ]);
  });

  it('offers every course in catalog order, retired ones included, by code', () => {
    const { component } = setup();
    const retired = { ...catalogEntry('OLD_COURSE', 'Old Course', '옛 과정', 0), isActive: false };
    TestBed.inject(TrainingCatalogService).entries.set([CATALOG[1], retired, CATALOG[0]]);

    expect(component.trainingFilterOptions()).toEqual([
      { label: 'All trainings', value: null },
      { label: 'Old Course', value: 'OLD_COURSE' },
      { label: 'QT Basic Seminar', value: 'QT_BASIC_SEMINAR' },
      { label: 'One-to-One Discipleship Training', value: 'ONE_ON_ONE' },
    ]);
  });

  it('offers the active ministries from the catalog', () => {
    const { fixture, component, http } = setup();
    fixture.detectChanges();
    const req = http.expectOne(r => r.url.endsWith('/v1/ministries'));
    expect(req.request.params.get('active')).toBe('true');
    req.flush(ok([{ publicId: 'min-1', title: '찬양팀' }]));

    expect(component.ministryFilterOptions()).toEqual([
      { label: 'All ministries', value: null },
      { label: '찬양팀', value: 'min-1' },
    ]);
  });

  it('writes each choice to the service', () => {
    const { component, service } = setup();
    const setGroup = spyOn(service, 'setGroup');
    const setTraining = spyOn(service, 'setTraining');
    const setMinistry = spyOn(service, 'setMinistry');

    component.onGroupChange(UNASSIGNED_GROUP);
    component.onTrainingChange('ONE_ON_ONE');
    component.onMinistryChange(null);

    expect(setGroup).toHaveBeenCalledWith(UNASSIGNED_GROUP);
    expect(setTraining).toHaveBeenCalledWith('ONE_ON_ONE');
    expect(setMinistry).toHaveBeenCalledWith(null);
  });

  it('counts 순, 양육 and 사역 as filters for the 결과 없음 state', () => {
    const { component, service } = setup();
    expect(component.filtered()).toBeFalse();

    for (const pick of [
      () => service.group.set(UNASSIGNED_GROUP),
      () => service.training.set('ONE_ON_ONE'),
      () => service.ministry.set('min-1'),
    ]) {
      service.group.set(null);
      service.training.set(null);
      service.ministry.set(null);
      pick();
      expect(component.filtered()).toBeTrue();
    }
  });

  it('writes the 최근 활동 range as local ISO days (#88)', () => {
    const { component, service } = setup();
    const setFrom = spyOn(service, 'setUpdatedFrom');
    const setTo = spyOn(service, 'setUpdatedTo');

    component.onUpdatedFromChange(new Date(2026, 8, 1));
    component.onUpdatedToChange(null);

    expect(setFrom).toHaveBeenCalledWith('2026-09-01');
    expect(setTo).toHaveBeenCalledWith(null);
  });

  it('shows the range as Dates and counts it as a filter', () => {
    const { component, service } = setup();
    service.updatedTo.set('2026-09-26');

    expect(component.updatedTo()).toEqual(new Date(2026, 8, 26));
    expect(component.updatedFrom()).toBeNull();
    expect(component.filtered()).toBeTrue();
  });

  it('renders the 최근 활동 range with two pickers', () => {
    const { fixture } = setup();
    fixture.detectChanges();
    expect(fixture.debugElement.queryAll(By.css('[data-testid="updated-range"] p-datepicker')).length).toBe(2);
  });

  it('gives both 최근 활동 pickers a calendar button and the YYYY-MM-DD hint (#129)', () => {
    const { fixture } = setup();
    fixture.detectChanges();
    const pickers = fixture.debugElement.queryAll(By.css('[data-testid="updated-range"] p-datepicker'));
    for (const picker of pickers) {
      expect(picker.componentInstance.showIcon).toBeTrue();
      expect(picker.componentInstance.showClear).toBeTrue();
      expect(picker.componentInstance.placeholder).toBe('YYYY-MM-DD');
    }
  });

  it('renders eight filter chips — 상태, 순, 양육, 사역, 세례, 출처, 새가족 상태, 앱 계정 (#131, #46)', () => {
    const { fixture } = setup();
    fixture.detectChanges();
    expect(fixture.debugElement.queryAll(By.css('p-select[appFilters]')).length).toBe(0);
    expect(fixture.debugElement.queryAll(By.css('app-filter-select[appFilters]')).length).toBe(8);
  });
});

// #46: 출처 / 새가족 상태 / 앱 계정 (Figma 1036:109191).
describe('MembersListComponent — 출처 and 앱 계정', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'en' }),
        { provide: BreakpointService, useValue: { isPhone: signal(false) } },
      ],
    });

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      members: {
        filters: { originAll: 'All origins', newcomerStatusAll: 'All newcomer statuses', appLinkedAll: 'All app accounts' },
        origin: { MANUAL: 'Added manually', NEWCOMER_FORM: 'Newcomer', APP: 'App sign-up' },
        appLinked: { true: 'Linked', false: 'Not linked' },
      },
      newcomers: { lifecycle: { SUBMITTED: 'Submitted', IN_CARE: 'In care', GRADUATED: 'Graduated', ARCHIVED: 'Archived' } },
    }, true);
    translate.use('en');

    const fixture = TestBed.createComponent(MembersListComponent);
    return { fixture, component: fixture.componentInstance, service: TestBed.inject(MemberService) };
  }

  it('offers 전체 first, then every value — 미연결 is a choice of its own', () => {
    const { component } = setup();

    expect(component.originOptions().map(o => o.value)).toEqual([null, 'MANUAL', 'NEWCOMER_FORM', 'APP']);
    expect(component.newcomerStatusOptions()).toEqual([
      { label: 'All newcomer statuses', value: null },
      { label: 'Submitted', value: 'SUBMITTED' },
      { label: 'In care', value: 'IN_CARE' },
      { label: 'Graduated', value: 'GRADUATED' },
      { label: 'Archived', value: 'ARCHIVED' },
    ]);
    expect(component.appLinkedOptions()).toEqual([
      { label: 'All app accounts', value: null },
      { label: 'Linked', value: true },
      { label: 'Not linked', value: false },
    ]);
  });

  it('writes each choice to the service and counts it as a filter', () => {
    const { component, service } = setup();
    const setOrigin = spyOn(service, 'setOrigin');
    const setStatus = spyOn(service, 'setNewcomerStatus');
    const setLinked = spyOn(service, 'setAppLinked');

    component.onOriginChange('APP');
    component.onNewcomerStatusChange('IN_CARE');
    component.onAppLinkedChange(false);

    expect(setOrigin).toHaveBeenCalledWith('APP');
    expect(setStatus).toHaveBeenCalledWith('IN_CARE');
    expect(setLinked).toHaveBeenCalledWith(false);

    expect(component.filtered()).toBeFalse();
    service.appLinked.set(false);
    expect(component.filtered()).toBeTrue();
  });

  it('folds the 새가족 상태 into the 출처 badge', () => {
    const { component } = setup();
    const base = member(undefined);

    expect(component.originBadge({ ...base, origin: 'NEWCOMER_FORM', newcomerStatus: 'IN_CARE' }))
      .toEqual({ variant: 'training-progress', label: 'Newcomer · In care' });
    expect(component.originBadge({ ...base, origin: 'APP' })).toEqual({ variant: 'member', label: 'App sign-up' });
    expect(component.originBadge({ ...base, origin: 'MANUAL' })).toEqual({ variant: 'neutral', label: 'Added manually' });
    expect(component.originBadge(base)).toBeNull();
  });

  it('shows 앱 계정 as 연결됨 or 미연결, nothing when the server is silent', () => {
    const { component } = setup();
    const base = member(undefined);

    expect(component.appLinkedBadge({ ...base, appLinked: true })).toEqual({ variant: 'active', label: 'Linked' });
    expect(component.appLinkedBadge({ ...base, appLinked: false })).toEqual({ variant: 'neutral', label: 'Not linked' });
    expect(component.appLinkedBadge(base)).toBeNull();
  });

  it('adds 출처 and 앱 계정 as plain badge columns', () => {
    const { component } = setup();
    const byKey = new Map(component.columns().map(c => [c.key, c]));

    expect(byKey.get('origin')).toEqual(jasmine.objectContaining({ type: 'badge', sortable: false }));
    expect(byKey.get('appLinked')).toEqual(jasmine.objectContaining({ type: 'badge', sortable: false }));
  });
});

// #68: 이름, 상태, 순 and 세례 are sort buttons; 양육, 사역 and 최근 활동 stay plain.
describe('MembersListComponent — sortable headers', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'en' }),
        // ChromeHeadless opens at 800px, below the 834px table breakpoint.
        { provide: BreakpointService, useValue: { isPhone: signal(false) } },
      ],
    });

    const fixture = TestBed.createComponent(MembersListComponent);
    const service = TestBed.inject(MemberService);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    // The table renders only once the first page is in.
    http.match(r => r.url.endsWith('/v1/members')).forEach(req =>
      req.flush({
        success: true,
        message: null,
        data: { content: [member(undefined)], totalElements: 1, totalPages: 1, number: 0, size: 20 },
      }),
    );
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, service };
  }

  function headers(fixture: ReturnType<typeof setup>['fixture']) {
    return fixture.debugElement.queryAll(By.css('thead th'));
  }

  it('puts a sort button on exactly the 이름, 상태, 순 and 세례 headers', () => {
    const { fixture } = setup();
    const sortable = headers(fixture).map(th => th.query(By.css('button')) !== null);

    // 이름, 상태, 순, 양육, 사역, 세례, 최근 활동
    expect(sortable.slice(0, 7)).toEqual([true, true, true, false, false, true, false]);
  });

  it('sends the column property to the service on click', () => {
    const { fixture, service } = setup();
    const toggleSort = spyOn(service, 'toggleSort');

    headers(fixture)[5].query(By.css('button')).nativeElement.click();

    expect(toggleSort).toHaveBeenCalledWith('baptism');
  });

  it('marks only the sorted header with aria-sort and a direction icon', () => {
    const { fixture, service } = setup();
    service.sort.set({ property: 'groupName', direction: 'desc' });
    fixture.detectChanges();

    const ths = headers(fixture);
    expect(ths[2].attributes['aria-sort']).toBe('descending');
    expect(ths[2].query(By.css('i')).nativeElement.className).toContain('pi-sort-amount-down');
    expect(ths[0].attributes['aria-sort']).toBe('none');
    expect(ths[0].query(By.css('i')).nativeElement.className).toContain('pi-sort-alt');
    expect(ths[3].attributes['aria-sort']).toBeUndefined();

    service.sort.set({ property: 'groupName', direction: 'asc' });
    fixture.detectChanges();
    expect(ths[2].attributes['aria-sort']).toBe('ascending');
  });
});

// #29: 거절 asks first (Figma 748:42429), then POST /reject; the row stays as 거절됨.
describe('MembersListComponent — 거절', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'en' }),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})) } },
      ],
    });
    const fixture = TestBed.createComponent(MembersListComponent);
    const service = TestBed.inject(MemberService);
    const confirm = fixture.debugElement.injector.get(ConfirmationService);
    const messages = fixture.debugElement.injector.get(MessageService);
    spyOn(confirm, 'confirm').and.callFake(opts => { opts.accept?.(); return confirm; });
    spyOn(messages, 'add');
    spyOn(service, 'loadMembers');
    spyOn(service, 'refreshPendingCount');
    return { component: fixture.componentInstance, service, confirm, messages };
  }

  const pending: MemberSummary = { ...member(undefined), publicId: 'p-1', memberStatus: 'PENDING' };

  it('confirms, rejects, then reloads the list and the 대기 count', async () => {
    const { component, service, confirm, messages } = setup();
    const reject = spyOn(service, 'rejectMember').and.returnValue(of({} as Member));

    component.confirmReject(pending, new Event('click'));
    await Promise.resolve();

    expect(confirm.confirm).toHaveBeenCalled();
    expect(reject).toHaveBeenCalledWith('p-1');
    expect(service.loadMembers).toHaveBeenCalled();
    expect(service.refreshPendingCount).toHaveBeenCalled();
    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));
    expect(component.approvingId()).toBeNull();
  });

  // #128: no X, no icon, 취소 as white outline, 거절 as the soft danger button.
  it('builds the dialog like Figma', () => {
    const { component, confirm } = setup();
    (confirm.confirm as jasmine.Spy).and.returnValue(confirm);

    component.confirmReject(pending, new Event('click'));

    const opts = (confirm.confirm as jasmine.Spy).calls.mostRecent().args[0];
    expect(opts.closable).toBeFalse();
    expect(opts.icon).toBeUndefined();
    expect(opts.rejectButtonProps).toEqual(jasmine.objectContaining({ severity: 'secondary', outlined: true }));
    expect(opts.acceptButtonProps).toEqual(jasmine.objectContaining({ severity: 'danger' }));
  });

  it('shows an error toast and keeps the list when rejecting fails', async () => {
    const { component, service, messages } = setup();
    spyOn(service, 'rejectMember').and.returnValue(throwError(() => new Error('409')));

    component.confirmReject(pending, new Event('click'));
    await Promise.resolve();

    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
    expect(service.loadMembers).not.toHaveBeenCalled();
    expect(component.approvingId()).toBeNull();
  });
});

// #225: a refused 승인 keeps the 순 select open with the mapped error under it.
describe('MembersListComponent — 승인 error', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'en' }),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})) } },
      ],
    });
    const fixture = TestBed.createComponent(MembersListComponent);
    const service = TestBed.inject(MemberService);
    const messages = fixture.debugElement.injector.get(MessageService);
    spyOn(messages, 'add');
    spyOn(service, 'loadMembers');
    return { component: fixture.componentInstance, service, messages };
  }

  const pending: MemberSummary = { ...member(undefined), publicId: 'p-1', memberStatus: 'PENDING' };
  const refused = (code: string) => new HttpErrorResponse({
    status: 400,
    error: { status: 400, message: 'MEMBER_GROUP_REQUIRED', code, fieldErrors: { groupPublicId: 'required' } },
  });

  it('keeps the select open and shows the 순 error on MEMBER_GROUP_REQUIRED, without a toast', async () => {
    const { component, service, messages } = setup();
    spyOn(service, 'approveMember').and.returnValue(throwError(() => refused('MEMBER_GROUP_REQUIRED')));

    await component.chooseGroup(pending, 'grp-1');

    expect(component.selectingId()).toBe('p-1');
    expect(component.approvingId()).toBeNull();
    expect(component.approveError()).toEqual({ publicId: 'p-1', messageKey: 'members.edit.errors.groupRequired' });
    expect(messages.add).not.toHaveBeenCalled();
    expect(service.loadMembers).not.toHaveBeenCalled();
  });

  it('clears the error on 취소', async () => {
    const { component, service } = setup();
    spyOn(service, 'approveMember').and.returnValue(throwError(() => refused('MEMBER_GROUP_REQUIRED')));
    await component.chooseGroup(pending, 'grp-1');

    component.cancelApprove(new Event('click'));

    expect(component.approveError()).toBeNull();
    expect(component.selectingId()).toBeNull();
  });

  it('falls back to the approve toast for an unknown code', async () => {
    const { component, service, messages } = setup();
    spyOn(service, 'approveMember').and.returnValue(throwError(() => refused('SOMETHING_ELSE')));

    await component.chooseGroup(pending, 'grp-1');

    expect(component.approveError()).toBeNull();
    expect(component.selectingId()).toBeNull();
    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'members.toast.approveFailed' }));
  });
});

// #133: Phone (Figma 244:2693, 951:97625 / 951:97733).
describe('MembersListComponent — phone', () => {
  function setup(content: MemberSummary[] = [member(undefined)]) {
    TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'en' }),
        { provide: BreakpointService, useValue: { isPhone: signal(true) } },
        { provide: RoleService, useValue: { canWrite: () => true, hasAnyRole: () => true, isAdmin: () => true } },
      ],
    });

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { members: { unassigned: 'Unassigned', noTraining: 'No training' } }, true);
    translate.use('en');
    TestBed.inject(TrainingCatalogService).entries.set(CATALOG);

    const fixture = TestBed.createComponent(MembersListComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.match(r => r.url.endsWith('/v1/members')).forEach(req =>
      req.flush({
        success: true,
        message: null,
        data: { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 },
      }),
    );
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  }

  it('puts 청년 추가 full width below the header, not inside it', () => {
    const { fixture } = setup();

    expect(fixture.debugElement.query(By.css('[data-testid="add-member-phone"]'))).not.toBeNull();
    expect(fixture.debugElement.query(By.css('app-page-header p-button'))).toBeNull();
  });

  it('hides the filter chips until the funnel button opens them', () => {
    const { fixture } = setup();
    const chips = () => fixture.debugElement.queryAll(By.css('app-filter-select')).length;
    const toggle = fixture.debugElement.query(By.css('[data-testid="filter-toggle"] button'));

    expect(chips()).toBe(0);
    expect(toggle.attributes['aria-expanded']).toBe('false');

    toggle.nativeElement.click();
    fixture.detectChanges();

    expect(chips()).toBe(8);
    expect(toggle.attributes['aria-expanded']).toBe('true');
  });

  it('subtitles each card with 순 · 양육', () => {
    const { component } = setup([
      { ...member(undefined), publicId: 'a', groupName: '1순', latestTraining: 'One-to-One Discipleship Training' },
      { ...member(undefined), publicId: 'b' },
    ]);

    expect(component.records().map(r => r.subtitle)).toEqual([
      '1순 · One-to-One Discipleship Training',
      'Unassigned · No training',
    ]);
  });
});

// #286: the 순 select of 승인 sits in the table's scroll container; its list
// must open on body, or the container clips it to nothing.
describe('MembersListComponent — 승인 순 select', () => {
  afterEach(() => document.querySelectorAll('.p-select-overlay').forEach(el => el.remove()));

  // #286: with two 대기중 rows, either row's list opens in full, not clipped by the table.
  it('opens the full group list outside the table for each pending row', async () => {
    TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateService({ fallbackLang: 'en' }),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})) } },
        { provide: BreakpointService, useValue: { isPhone: signal(false) } },
        { provide: RoleService, useValue: { canWrite: () => true, hasAnyRole: () => true, isAdmin: () => true } },
      ],
    });
    const service = TestBed.inject(MemberService);
    spyOn(service, 'loadMembers');
    spyOn(service, 'getChurchGroups').and.returnValue(
      of([
        { publicId: 'g-1', division: null, name: '1순' },
        { publicId: 'g-2', division: null, name: '2순' },
        { publicId: 'g-3', division: null, name: '3순' },
      ]),
    );
    const fixture = TestBed.createComponent(MembersListComponent);
    fixture.detectChanges();

    const pending: MemberSummary[] = ['p-1', 'p-2'].map(publicId => ({ ...member(undefined), publicId, memberStatus: 'PENDING' }));
    service.members.set(pending);
    service.listLoading.set(false);
    fixture.detectChanges();

    for (const row of pending) {
      document.querySelectorAll('.p-select-overlay').forEach(el => el.remove());
      fixture.componentInstance.startApprove(row, new Event('click'));
      fixture.detectChanges();

      const select = fixture.debugElement.query(By.css('p-select:not([appFilters])'));
      expect(select).withContext(`the 승인 순 select of ${row.publicId}`).not.toBeNull();
      (select.nativeElement as HTMLElement).click();
      fixture.detectChanges();
      // PrimeNG moves the overlay when its CSS enter transition starts.
      await new Promise(resolve => setTimeout(resolve, 100));
      fixture.detectChanges();

      const overlay = document.querySelector('.p-select-overlay');
      expect(overlay).withContext(`the opened group list of ${row.publicId}`).not.toBeNull();
      expect(fixture.nativeElement.contains(overlay)).withContext(row.publicId).toBeFalse();
      const options = Array.from(overlay!.querySelectorAll('[role="option"]')).map(o => o.textContent!.trim());
      expect(options).withContext(row.publicId).toEqual(['1순', '2순', '3순']);
    }
  });
});

// HDT-215: the 양육 tag opens the details popover on demand — it never loads
// details with the list and never navigates the row.
describe('MembersListComponent — training details trigger', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [MembersListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateService({ fallbackLang: 'en' }),
        { provide: BreakpointService, useValue: { isPhone: signal(false) } },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})) } },
      ],
    });
    TestBed.inject(TrainingCatalogService).entries.set(CATALOG);
    const fixture = TestBed.createComponent(MembersListComponent);
    return { fixture, http: TestBed.inject(HttpTestingController), router: TestBed.inject(Router) };
  }

  function ok<T>(data: T) {
    return { success: true, message: null, data };
  }

  async function renderWithSyntheticMember() {
    const ctx = setup();
    ctx.fixture.detectChanges();
    ctx.http.match(r => r.url.endsWith('/v1/members')).forEach(req =>
      req.flush(ok({
        content: [member([{ name: 'QT Basic Seminar', status: 'COMPLETED' }])],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 20,
      })),
    );
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
    ctx.fixture.detectChanges();
    return ctx;
  }

  afterEach(() => document.querySelectorAll('.p-popover').forEach(el => el.remove()));

  it('requests no member details while the list loads', async () => {
    const { http } = await renderWithSyntheticMember();
    // `/v1/members/count` feeds the 대기중 label; a detail request names the member.
    expect(http.match(r => r.url.endsWith('/v1/members/m-1')).length).toBe(0);
  });

  it('opens the details from the tag without navigating the row', async () => {
    const { fixture, http, router } = await renderWithSyntheticMember();
    const navigate = spyOn(router, 'navigate');
    const tag = fixture.nativeElement.querySelector('[data-testid="training-tag"]') as HTMLButtonElement;
    expect(tag).withContext('the 양육 tag is a button').not.toBeNull();

    tag.click();
    fixture.detectChanges();

    expect(navigate).not.toHaveBeenCalled();
    expect(http.match(r => r.url.endsWith('/v1/members/m-1')).length).toBe(1);
  });
});
