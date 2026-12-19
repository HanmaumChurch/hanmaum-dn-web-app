import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { MemberTrainingItem, TrainingCatalogEntry, UserTraining } from '../../../core/models/member-activity.model';
import { MemberService } from '../../members/member.service';
import { ChurchGroupsService, TrainingRecord } from '../church-groups.service';
import { TrainingRecordFormComponent, ageInYears } from './training-record-form.component';

const KO = {
  groups: {
    record: {
      eyebrow: '양육 관리',
      cardTitle: '양육 기록',
      gender: { M: '형제', F: '자매' },
      age: '{{age}}세',
      course: '양육 과정',
      status: '상태',
      statusText: { IN_PROGRESS: '진행 중' },
      appliedOn: '신청일',
      startedOn: '시작일',
      completedAt: '수료일',
      mentor: '양육자',
      cohort: '기수',
      note: '기타',
      summaryApplied: '신청 {{date}}',
      summaryStarted: '시작 {{date}}',
      editTitle: '{{course}} 기록 수정',
      addTitle: '{{course}} 양육 추가',
      addTitleEmpty: '양육 추가',
      short: { QT_BASIC_SEMINAR: '큐베세', ONE_ON_ONE: '일대일' },
      add: '양육 추가',
      edit: '수정',
      delete: '삭제',
      remove: '양육 삭제',
      confirmRemove: {
        header: '양육 삭제',
        message: '{{course}} 기록을 삭제할까요?',
        messageEmpty: '이 양육 기록을 삭제할까요?',
        accept: '삭제',
      },
      emptyHeading: '등록된 양육이 없습니다',
      emptyDescription: '양육 과정을 추가하세요',
      save: '저장',
      cancel: '취소',
      loadFailed: '양육 기록을 불러오지 못했습니다',
      retry: '다시 시도',
      saveFailed: '저장하지 못했습니다',
    },
  },
  members: {
    trainingStatus: {
      APPLIED: '신청',
      ENROLLED: '등록',
      IN_PROGRESS: '진행',
      COMPLETED: '수료',
      DROPPED: '중단',
      UNKNOWN: '알 수 없음',
    },
  },
};

function entry(over: Partial<TrainingCatalogEntry> & { code: string; name: string }): TrainingCatalogEntry {
  return {
    publicId: `p-${over.code}`,
    nameKo: `${over.code}-ko`,
    category: null,
    sortOrder: 1,
    hasCohorts: false,
    isActive: true,
    prerequisiteCode: null,
    ...over,
  };
}

const CATALOG: TrainingCatalogEntry[] = [
  entry({ code: 'QT_BASIC_SEMINAR', name: 'Quiet Time Basic Seminar', nameKo: '큐티베이직세미나', sortOrder: 1 }),
  entry({ code: 'ONE_ON_ONE', name: 'One-to-One Discipleship Training', nameKo: '일대일제자양육', sortOrder: 2 }),
];

const TRAININGS: UserTraining[] = [
  {
    trainingPublicId: 'p-QT_BASIC_SEMINAR',
    name: 'Quiet Time Basic Seminar',
    status: 'COMPLETED',
    completedAt: '2024-06-01',
    startedOn: '2024-01-15',
  },
  {
    trainingPublicId: 'p-ONE_ON_ONE',
    name: 'One-to-One Discipleship Training',
    status: 'IN_PROGRESS',
    completedAt: null,
    startedOn: '2024-02-01',
  },
];

const MEMBER = {
  publicId: 'm1',
  lastName: '김',
  firstName: '철수',
  gender: 'M',
  birthDate: '1994-06-01',
  groupName: '믿음',
  trainings: TRAININGS,
} as TrainingRecord;

describe('ageInYears', () => {
  const today = new Date(2026, 11, 8);

  it('counts completed birthdays only', () => {
    expect(ageInYears('1994-06-01', today)).toBe(32);
    expect(ageInYears('1994-12-08', today)).toBe(32);
    expect(ageInYears('1994-12-09', today)).toBe(31);
  });

  it('returns null when the date is missing or not a birth date', () => {
    expect(ageInYears(null, today)).toBeNull();
    expect(ageInYears('not-a-date', today)).toBeNull();
    expect(ageInYears('2027-01-01', today)).toBeNull();
  });
});

describe('TrainingRecordFormComponent', () => {
  const routeSnapshot = {
    paramMap: convertToParamMap({ publicId: 'm1' }),
    queryParamMap: convertToParamMap({}),
  };
  let memberService: jasmine.SpyObj<MemberService>;
  let groups: jasmine.SpyObj<ChurchGroupsService>;

  beforeEach(() => {
    routeSnapshot.paramMap = convertToParamMap({ publicId: 'm1' });
    routeSnapshot.queryParamMap = convertToParamMap({});
    memberService = jasmine.createSpyObj<MemberService>('MemberService', ['getTrainingCatalog']);
    memberService.getTrainingCatalog.and.returnValue(of(CATALOG));
    groups = jasmine.createSpyObj<ChurchGroupsService>('ChurchGroupsService', [
      'getTrainingRecord', 'replaceTrainingRecord',
    ]);
    groups.getTrainingRecord.and.returnValue(of(MEMBER));
    groups.replaceTrainingRecord.and.returnValue(of(MEMBER));

    TestBed.configureTestingModule({
      imports: [TrainingRecordFormComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateService({ fallbackLang: 'ko' }),
        { provide: MemberService, useValue: memberService },
        { provide: ChurchGroupsService, useValue: groups },
        { provide: ActivatedRoute, useValue: { snapshot: routeSnapshot } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('ko', KO);
    translate.use('ko');
  });

  function render() {
    const fixture = TestBed.createComponent(TrainingRecordFormComponent);
    fixture.detectChanges();
    return fixture;
  }

  function text(element: Element | null): string {
    return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  it('lists each course as a summary row and keeps the editor closed', () => {
    const fixture = render();
    const rows = [...fixture.nativeElement.querySelectorAll('[data-testid="record-row"]')] as HTMLElement[];

    expect(rows.length).toBe(2);
    expect(text(rows[0])).toContain('큐베세');
    expect(text(rows[0])).toContain('2024.01.15');
    expect(text(rows[0])).toContain('2024.06.01');
    expect(text(rows[0])).not.toContain('양육자');
    const qbsOrder = ['신청일', '시작일', '수료일', '상태', '기수', '기타'];
    qbsOrder.reduce((at, label) => {
      const next = text(rows[0]).indexOf(label);
      expect(next).toBeGreaterThan(at);
      return next;
    }, -1);
    expect(text(rows[0])).toContain('수료');
    expect(rows[0].querySelector('.badge-ministry-active')).not.toBeNull();
    expect(text(rows[1])).toContain('일대일');
    expect(text(rows[1])).not.toContain('기수');
    const oneOnOneOrder = ['신청일', '시작일', '수료일', '상태', '양육자', '기타'];
    oneOnOneOrder.reduce((at, label) => {
      const next = text(rows[1]).indexOf(label);
      expect(next).toBeGreaterThan(at);
      return next;
    }, -1);
    expect(text(rows[1])).toContain('2024.02.01');
    expect(text(rows[1])).toContain('진행 중');
    expect(rows[1].querySelector('.badge-active')).not.toBeNull();
    expect(rows[0].querySelectorAll('[data-testid="record-fields"] .record-cell').length).toBe(6);
    expect(rows[1].querySelectorAll('[data-testid="record-fields"] .record-cell').length).toBe(6);
    expect(rows[0].querySelector('[data-testid="record-fields"]')?.className).toContain('record-fields');
    expect(fixture.nativeElement.querySelector('[data-testid="record-editor"]')).toBeNull();
    expect(fixture.componentInstance.records()[0].completedAt).toEqual(new Date(2024, 5, 1));
  });

  it('paints 신청 with the 일대일대기 color', () => {
    const fixture = render();
    const rows = fixture.componentInstance.records();
    fixture.componentInstance.records.set(rows.map((row, index) =>
      index === 1 ? { ...row, status: 'APPLIED' } : row));
    fixture.detectChanges();

    const pill = fixture.nativeElement.querySelectorAll('.record-pill')[1] as HTMLElement;
    expect(pill.className).toContain('record-applied');
    expect(pill.className).not.toContain('badge-active');
    expect(text(pill)).toBe('신청');
  });

  it('puts gender, age, and group under the name, with no record count', () => {
    const fixture = TestBed.createComponent(TrainingRecordFormComponent);
    fixture.componentRef.setInput('memberId', 'm1');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-page-header')).toBeNull();
    expect(text(fixture.nativeElement.querySelector('h2'))).toContain('김철수 양육 기록');
    expect(fixture.nativeElement.querySelector('h2 [data-testid="record-gender"]')).toBeNull();
    const basics = fixture.nativeElement.querySelector('[data-testid="record-basics"]') as HTMLElement;
    const icon = basics.querySelector('[data-testid="record-gender"]') as HTMLElement;
    expect(icon.className).toContain('pi-mars');
    expect(icon.className).toContain('text-[var(--blue-700)]');
    expect(icon.getAttribute('aria-label')).toBe('형제');
    const years = ageInYears('1994-06-01');
    expect(text(basics)).toBe(`${years}세 · 믿음`);
    expect(text(basics)).not.toContain('기록');
    const remove = fixture.nativeElement.querySelector('.record-action-danger') as HTMLElement;
    expect(remove.querySelector('.pi-trash')).not.toBeNull();
    expect(text(remove)).toBe('');
    expect(remove.getAttribute('aria-label')).toBe('양육 삭제');
    expect(fixture.nativeElement.querySelector('.record-action .pi-pencil')).not.toBeNull();
  });

  it('shows a red venus icon for a sister', () => {
    groups.getTrainingRecord.and.returnValue(of({ ...MEMBER, gender: 'F' }));
    const fixture = TestBed.createComponent(TrainingRecordFormComponent);
    fixture.componentRef.setInput('memberId', 'm1');
    fixture.detectChanges();

    const icon = fixture.nativeElement.querySelector('[data-testid="record-gender"]') as HTMLElement;
    expect(icon.className).toContain('pi-venus');
    expect(icon.className).toContain('text-[var(--red-700)]');
    expect(icon.getAttribute('aria-label')).toBe('자매');
  });

  it('opens the fields in a dialog when the pen is clicked', () => {
    const fixture = render();
    const rows = () => [...fixture.nativeElement.querySelectorAll('[data-testid="record-row"]')] as HTMLElement[];
    const edit = rows()[0].querySelector('button') as HTMLButtonElement;
    edit.click();
    fixture.detectChanges();

    const editor = fixture.nativeElement.querySelector('[data-testid="record-editor"]') as HTMLElement;
    expect(editor).not.toBeNull();
    expect(rows()[0].querySelector('[data-testid="record-editor"]')).toBeNull();
    expect(text(fixture.nativeElement.querySelector('[data-testid="record-editor-title"]'))).toBe('큐베세 기록 수정');
    const labels = ['양육 과정', '상태', '신청일', '시작일', '수료일', '기수', '기타'];
    const body = text(editor);
    labels.reduce((at, label) => {
      const next = body.indexOf(label);
      expect(next).toBeGreaterThan(at);
      return next;
    }, -1);
    expect(editor.querySelector('#record-completed')).not.toBeNull();
    expect(editor.querySelector('#record-mentor')).toBeNull();
    expect(editor.querySelector('#record-cohort')).not.toBeNull();
    expect(text(editor)).not.toContain('양육자');
    expect(text(editor)).toContain('기수');
    expect(editor.querySelector('#record-applied')?.closest('[class*="grid-cols"]')?.className).toContain('tablet:grid-cols-3');
    expect(editor.querySelector('#record-course')?.closest('p-select')?.classList.contains('p-disabled')).toBeTrue();
    expect(fixture.componentInstance.trainingStatusOptions().map(option => option.value))
      .toEqual(['APPLIED', 'IN_PROGRESS', 'COMPLETED']);
    expect(rows().length).toBe(2);
    expect(fixture.componentInstance.editor.get('startedOn')!.value).toEqual(new Date(2024, 0, 15));
    expect(fixture.componentInstance.editor.get('completedAt')!.value).toEqual(new Date(2024, 5, 1));
  });

  it('opens 양육 추가 in the same dialog', () => {
    groups.getTrainingRecord.and.returnValue(of({ ...MEMBER, trainings: [TRAININGS[1]] }));
    const fixture = render();
    fixture.componentInstance.addTraining();
    fixture.detectChanges();

    const editor = fixture.nativeElement.querySelector('[data-testid="record-editor"]') as HTMLElement;
    expect(fixture.nativeElement.querySelector('[data-testid="record-row"] [data-testid="record-editor"]')).toBeNull();
    expect(text(fixture.nativeElement.querySelector('[data-testid="record-editor-title"]'))).toBe('양육 추가');
    expect(text(editor)).toContain('양육 과정');
    expect(editor.querySelector('#record-course')?.closest('p-select')?.classList.contains('p-disabled')).toBeFalse();
    expect(editor.querySelector('#record-completed')).not.toBeNull();
    expect(fixture.componentInstance.editor.get('completedAt')!.disabled).toBeTrue();
    expect(editor.querySelector('#record-mentor')).toBeNull();
    expect(editor.querySelector('#record-applied')?.closest('[class*="grid-cols"]')?.className).toContain('tablet:grid-cols-3');

    fixture.componentInstance.editor.get('code')!.setValue('QT_BASIC_SEMINAR');
    fixture.detectChanges();
    expect(editor.querySelector('#record-mentor')).toBeNull();
    expect(editor.querySelector('#record-cohort')).not.toBeNull();

    fixture.componentInstance.editor.patchValue({ cohort: '12', note: 'keep' });
    fixture.componentInstance.editor.get('code')!.setValue('YOUTH_POWER_DISCIPLESHIP');
    expect(fixture.componentInstance.editor.value.cohort).toBe('');
    expect(fixture.componentInstance.editor.value.note).toBe('keep');
    fixture.detectChanges();
    expect(editor.querySelector('#record-cohort')).not.toBeNull();
    expect(editor.querySelector('#record-mentor')).toBeNull();

    fixture.componentInstance.editor.get('code')!.setValue('ONE_ON_ONE');
    fixture.detectChanges();
    expect(editor.querySelector('#record-mentor')).not.toBeNull();
    expect(editor.querySelector('#record-cohort')).toBeNull();
    expect(text(editor)).toContain('양육자');
  });

  it('keeps 수료일 visible and editable only while the status is 수료', () => {
    const fixture = render();
    fixture.componentInstance.editTraining(1);
    fixture.detectChanges();

    const editor = () => fixture.nativeElement.querySelector('[data-testid="record-editor"]') as HTMLElement;
    const completed = () => fixture.componentInstance.editor.get('completedAt')!;
    expect(editor().querySelector('#record-completed')).not.toBeNull();
    expect(completed().disabled).toBeTrue();
    expect((editor().querySelector('#record-completed') as HTMLInputElement).disabled).toBeTrue();
    expect(editor().querySelector('#record-mentor')).not.toBeNull();
    expect(editor().querySelector('#record-cohort')).toBeNull();
    expect(text(editor())).toContain('수료일');
    expect(text(editor())).toContain('양육자');

    fixture.componentInstance.editor.get('status')!.setValue('COMPLETED');
    fixture.detectChanges();
    expect(editor().querySelector('#record-completed')).not.toBeNull();
    expect(completed().disabled).toBeFalse();
    expect((editor().querySelector('#record-completed') as HTMLInputElement).disabled).toBeFalse();
    expect(completed().value).toBeNull();

    fixture.componentInstance.editor.get('status')!.setValue('IN_PROGRESS');
    fixture.detectChanges();
    expect(editor().querySelector('#record-completed')).not.toBeNull();
    expect(completed().disabled).toBeTrue();
    expect(completed().value).toBeNull();
    expect(fixture.componentInstance.editor.get('startedOn')!.value).toEqual(new Date(2024, 1, 1));
  });

  it('clears the stored completion date when the status leaves 수료', () => {
    const fixture = render();
    fixture.componentInstance.editTraining(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#record-completed')).not.toBeNull();
    expect(fixture.componentInstance.editor.get('completedAt')!.disabled).toBeFalse();
    fixture.componentInstance.editor.get('status')!.setValue('IN_PROGRESS');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#record-completed')).not.toBeNull();
    expect(fixture.componentInstance.editor.get('completedAt')!.disabled).toBeTrue();
    expect(fixture.componentInstance.editor.get('completedAt')!.value).toBeNull();
    expect(fixture.componentInstance.editor.get('startedOn')!.value).toEqual(new Date(2024, 0, 15));
  });

  it('asks before deleting and writes the remaining rows from the red confirm', () => {
    const fixture = render();
    const confirm = fixture.debugElement.injector.get(ConfirmationService);
    const spy = spyOn(confirm, 'confirm');

    fixture.componentInstance.confirmRemove(0);

    expect(fixture.componentInstance.records().length).toBe(2);
    expect(groups.replaceTrainingRecord).not.toHaveBeenCalled();
    const options = spy.calls.mostRecent().args[0];
    expect(options.acceptButtonStyleClass).toBe('p-button-danger');
    expect(options.header).toBe('양육 삭제');
    expect(options.message).toContain('큐베세');
    options.accept?.();

    expect(groups.replaceTrainingRecord).toHaveBeenCalledOnceWith('m1', [
      {
        trainingPublicId: 'p-ONE_ON_ONE',
        status: 'IN_PROGRESS',
        completedAt: null,
        startedOn: '2024-02-01',
        appliedOn: null,
        mentorNameRaw: null,
        note: null,
      },
    ]);
    expect(fixture.componentInstance.records().length).toBe(1);
  });

  it('cancel on the editor leaves the list and does not close the card', () => {
    const fixture = TestBed.createComponent(TrainingRecordFormComponent);
    fixture.componentRef.setInput('memberId', 'm1');
    const closed = jasmine.createSpy('closed');
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
    fixture.componentInstance.editTraining(0);
    fixture.componentInstance.editor.get('note')!.setValue('토요일');

    fixture.componentInstance.cancelEditor();

    expect(fixture.componentInstance.editorMode()).toBeNull();
    expect(fixture.componentInstance.records().length).toBe(2);
    expect(groups.replaceTrainingRecord).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });

  it('saves the edited row and keeps a completion date', () => {
    routeSnapshot.queryParamMap = convertToParamMap({ stage: 'qbs' });
    const fixture = render();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.componentInstance.editTraining(0);
    fixture.componentInstance.editor.get('mentorName')!.setValue('김양육');
    fixture.componentInstance.editor.get('cohort')!.setValue('12');
    fixture.componentInstance.editor.get('note')!.setValue('토요일 오전에 진행');

    fixture.componentInstance.saveEditor();

    expect(groups.replaceTrainingRecord).toHaveBeenCalledOnceWith('m1', [
      {
        trainingPublicId: 'p-QT_BASIC_SEMINAR',
        status: 'COMPLETED',
        completedAt: '2024-06-01',
        startedOn: '2024-01-15',
        appliedOn: null,
        cohortText: '12',
        note: '토요일 오전에 진행',
      },
      {
        trainingPublicId: 'p-ONE_ON_ONE',
        status: 'IN_PROGRESS',
        completedAt: null,
        startedOn: '2024-02-01',
        appliedOn: null,
        mentorNameRaw: null,
        note: null,
      },
    ]);
    expect(fixture.componentInstance.editorMode()).toBeNull();
    expect(fixture.componentInstance.records()[0].mentorName).toBe('');
    expect(fixture.componentInstance.records()[0].cohort).toBe('12');
    expect(fixture.componentInstance.records()[0].note).toBe('토요일 오전에 진행');

    fixture.componentInstance.editTraining(1);
    fixture.componentInstance.editor.get('mentorName')!.setValue('김양육');
    fixture.componentInstance.saveEditor();
    expect(fixture.componentInstance.records()[1].mentorName).toBe('김양육');
    expect(fixture.componentInstance.records()[0].mentorName).toBe('');
    const second = groups.replaceTrainingRecord.calls.mostRecent().args[1] as MemberTrainingItem[];
    expect(second[1].mentorNameRaw).toBe('김양육');
    expect(second[0].mentorNameRaw).toBeUndefined();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('reads 기수 from the saved record and sends null when cleared', () => {
    groups.getTrainingRecord.and.returnValue(of({
      ...MEMBER,
      trainings: [{ ...TRAININGS[0], cohortText: '12기' }],
    }));
    const fixture = render();
    expect(text(fixture.nativeElement.querySelector('[data-testid="record-row"]'))).toContain('12기');
    const form = fixture.componentInstance;
    form.editTraining(0);
    expect(form.editor.value.cohort).toBe('12기');
    form.editor.patchValue({ cohort: '  ' });
    form.saveEditor();
    const [item] = groups.replaceTrainingRecord.calls.mostRecent().args[1] as MemberTrainingItem[];
    expect(item.cohortText).toBeNull();
    expect(item.mentorNameRaw).toBeUndefined();
  });

  it('loads 신청일, 양육자, and 기타 from the member and writes them back', () => {
    groups.getTrainingRecord.and.returnValue(of({
      ...MEMBER,
      trainings: [{
        ...TRAININGS[1],
        appliedOn: '2024-01-20',
        mentorNameRaw: '박양육',
        note: '주중 저녁',
      }],
    }));
    const fixture = render();
    const row = fixture.nativeElement.querySelector('[data-testid="record-row"]') as HTMLElement;

    expect(fixture.componentInstance.records()[0].appliedOn).toEqual(new Date(2024, 0, 20));
    expect(fixture.componentInstance.records()[0].mentorName).toBe('박양육');
    expect(fixture.componentInstance.records()[0].note).toBe('주중 저녁');
    expect(text(row)).toContain('2024.01.20');
    expect(text(row)).toContain('박양육');
    expect(text(row)).toContain('주중 저녁');

    fixture.componentInstance.editTraining(0);
    fixture.componentInstance.editor.get('appliedOn')!.setValue(null);
    fixture.componentInstance.editor.get('mentorName')!.setValue('  ');
    fixture.componentInstance.editor.get('note')!.setValue('');
    fixture.componentInstance.saveEditor();

    expect(groups.replaceTrainingRecord).toHaveBeenCalledOnceWith('m1', [
      {
        trainingPublicId: 'p-ONE_ON_ONE',
        status: 'IN_PROGRESS',
        completedAt: null,
        startedOn: '2024-02-01',
        appliedOn: null,
        mentorNameRaw: null,
        note: null,
      },
    ]);
  });

  it('stays on the editor and toasts when the PUT fails', () => {
    groups.replaceTrainingRecord.and.returnValue(throwError(() => new Error('500')));
    const fixture = render();
    const messages = fixture.debugElement.injector.get(MessageService);
    spyOn(messages, 'add');
    fixture.componentInstance.editTraining(1);
    fixture.componentInstance.editor.get('status')!.setValue('COMPLETED');

    fixture.componentInstance.saveEditor();

    expect(groups.replaceTrainingRecord).toHaveBeenCalled();
    expect(fixture.componentInstance.editorMode()).toBe(1);
    expect(fixture.componentInstance.records()[1].status).toBe('IN_PROGRESS');
    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({
      severity: 'error',
      summary: '저장하지 못했습니다',
    }));
  });

  it('saves a 시작일 typed as YYYY-MM-DD', () => {
    const fixture = render();
    fixture.componentInstance.editTraining(0);
    fixture.detectChanges();
    const started = fixture.nativeElement.querySelector('#record-started') as HTMLInputElement;
    started.value = '2024-03-02';
    started.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
    started.dispatchEvent(new Event('input', { bubbles: true }));
    started.dispatchEvent(new FocusEvent('blur', { bubbles: true }));

    fixture.componentInstance.saveEditor();

    const saved = groups.replaceTrainingRecord.calls.mostRecent().args[1] as MemberTrainingItem[];
    expect(saved[0].startedOn).toBe('2024-03-02');
    expect(saved[0].completedAt).toBe('2024-06-01');
  });

  it('goes back to /church-groups and keeps ?stage=', () => {
    routeSnapshot.queryParamMap = convertToParamMap({ stage: 'qbs' });
    const fixture = render();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    fixture.componentInstance.goBack();

    expect(groups.replaceTrainingRecord).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledOnceWith(['/church-groups'], { queryParams: { stage: 'qbs' } });
  });
});
