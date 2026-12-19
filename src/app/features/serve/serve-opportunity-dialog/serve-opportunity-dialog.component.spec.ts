import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { NEVER, Subject, of, throwError } from 'rxjs';

import { ServeOpportunityDetail } from '../serve-opportunities.model';
import { ServeOpportunitiesService } from '../serve-opportunities.service';
import { ServeOpportunityDialogComponent } from './serve-opportunity-dialog.component';

const NOW = new Date('2026-12-09T12:00:00Z');

const SAVED: ServeOpportunityDetail = {
  publicId: '7b0c1a52-0000-4000-8000-000000000001', title: '교회 대청소', category: 'CLEANING',
  startsAt: '2026-12-13T09:00:00Z', location: '본당', capacity: 12, eligibility: 'OPEN_TO_ALL',
  registrationCount: 0, registered: false, contactPerson: '홍길동',
  qualificationText: null, description: null, hasStarted: false,
};

function httpError(status: number, error: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error });
}

describe('ServeOpportunityDialogComponent', () => {
  let service: jasmine.SpyObj<ServeOpportunitiesService>;

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(NOW);
    service = jasmine.createSpyObj<ServeOpportunitiesService>('ServeOpportunitiesService', ['createOpportunity', 'updateOpportunity']);
    service.createOpportunity.and.returnValue(of(SAVED));
    TestBed.configureTestingModule({
      imports: [ServeOpportunityDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateService({ fallbackLang: 'ko' }),
        { provide: ServeOpportunitiesService, useValue: service },
      ],
    });
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    document.querySelectorAll('.p-dialog-mask, .p-select-overlay, .p-datepicker').forEach(el => el.remove());
  });

  function render() {
    const fixture = TestBed.createComponent(ServeOpportunityDialogComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    return fixture;
  }

  /** A valid form: 2026-12-13 (일) 10:00 Berlin. */
  function fill(c: ServeOpportunityDialogComponent, patch: Record<string, unknown> = {}) {
    c.form.patchValue({
      title: ' 교회 대청소 ', category: 'CLEANING', capacity: ' 12 ',
      date: new Date(2026, 11, 13), time: '10:00',
      location: ' 본당 ', contactPerson: ' 홍길동 ',
      eligibility: 'OPEN_TO_ALL', qualificationText: 'ignored', description: '  ',
      ...patch,
    });
  }

  it('prefills all fields in Berlin time and updates only the selected opportunity', () => {
    const fixture = TestBed.createComponent(ServeOpportunityDialogComponent);
    fixture.componentRef.setInput('opportunity', {
      ...SAVED, registrationCount: 3, eligibility: 'QUALIFICATION_REQUIRED',
      qualificationText: 'Experience', description: 'Bring gloves',
    });
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    expect(c.form.getRawValue()).toEqual({
      title: SAVED.title, category: SAVED.category, date: new Date(2026, 11, 13), time: '10:00',
      capacity: '12', location: SAVED.location, contactPerson: SAVED.contactPerson,
      eligibility: 'QUALIFICATION_REQUIRED', qualificationText: 'Experience', description: 'Bring gloves',
    });
    c.form.patchValue({ capacity: '2' });
    c.submit();
    expect(c.errorKey('capacity')).toBe('serve.dialog.errors.belowRegistrations');
    expect(service.updateOpportunity).not.toHaveBeenCalled();
    service.updateOpportunity.and.returnValue(of(SAVED));
    c.form.patchValue({
      title: 'Updated', category: 'OTHER', date: new Date(2027, 5, 1), time: '14:15',
      location: 'Hall', contactPerson: 'Kim', capacity: '3', eligibility: 'OPEN_TO_ALL', description: '',
    });
    c.submit();
    expect(service.updateOpportunity).toHaveBeenCalledOnceWith(SAVED.publicId, {
      title: 'Updated', category: 'OTHER', startsAt: '2027-06-01T12:15:00.000Z',
      location: 'Hall', contactPerson: 'Kim', capacity: 3, eligibility: 'OPEN_TO_ALL',
      qualificationText: null, description: null,
    });
    expect(service.createOpportunity).not.toHaveBeenCalled();
  });

  for (const startsAt of ['2027-10-31T00:30:45Z', '2027-10-31T01:30:00Z']) {
    it(`preserves the unchanged Berlin overlap instant ${startsAt} when editing the title`, () => {
      const fixture = TestBed.createComponent(ServeOpportunityDialogComponent);
      fixture.componentRef.setInput('opportunity', { ...SAVED, startsAt });
      fixture.componentRef.setInput('visible', true);
      fixture.detectChanges();
      const c = fixture.componentInstance;
      expect(c.form.controls.time.value).toBe('02:30');
      c.form.controls.title.setValue('Changed title');
      service.updateOpportunity.and.returnValue(of(SAVED));
      c.submit();
      expect(service.updateOpportunity).toHaveBeenCalledOnceWith(SAVED.publicId,
        jasmine.objectContaining({ title: 'Changed title', startsAt }));
    });
  }

  it('does not post an empty form and shows the Figma messages', () => {
    const c = render().componentInstance;
    c.submit();
    expect(service.createOpportunity).not.toHaveBeenCalled();
    expect(c.errorKey('title')).toBe('serve.dialog.errors.titleRequired');
    expect(c.errorKey('capacity')).toBe('serve.dialog.errors.required');
    expect(c.errorKey('date')).toBe('serve.dialog.errors.startsAt.dateRequired');
    expect(c.errorKey('time')).toBe('serve.dialog.errors.startsAt.timeRequired');
  });

  it('keeps the selected date valid and saves 10:00 Berlin once the time is entered', () => {
    const fixture = render();
    const c = fixture.componentInstance;
    fill(c, { date: new Date(2027, 0, 13), time: '' });
    c.submit();
    expect(c.invalid('date')).toBeFalse();
    expect(c.errorKey('time')).toBe('serve.dialog.errors.startsAt.timeRequired');
    expect(service.createOpportunity).not.toHaveBeenCalled();

    const input = document.querySelector<HTMLInputElement>('#serve-time')!;
    input.value = '10:00';
    input.dispatchEvent(new Event('input'));
    c.submit();
    expect(service.createOpportunity).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({ startsAt: '2027-01-13T09:00:00.000Z' }),
    );
  });

  it('marks only the date when a time is entered first', () => {
    const c = render().componentInstance;
    fill(c, { date: null });
    c.submit();
    expect(c.errorKey('date')).toBe('serve.dialog.errors.startsAt.dateRequired');
    expect(c.invalid('time')).toBeFalse();
  });

  it('posts trimmed values with startsAt as a UTC instant', () => {
    const c = render().componentInstance;
    fill(c);
    c.submit();
    expect(service.createOpportunity).toHaveBeenCalledOnceWith({
      title: '교회 대청소', category: 'CLEANING', startsAt: '2026-12-13T09:00:00.000Z',
      location: '본당', contactPerson: '홍길동', capacity: 12, eligibility: 'OPEN_TO_ALL',
      qualificationText: null, description: null,
    });
  });

  it('sends 자격 요건 only when 자격 필요 is chosen, and then requires it', () => {
    const c = render().componentInstance;
    fill(c, { qualificationText: '' });
    c.setEligibility('QUALIFICATION_REQUIRED');
    expect(c.needsQualification()).toBeTrue();
    c.submit();
    expect(service.createOpportunity).not.toHaveBeenCalled();
    expect(c.errorKey('qualificationText')).toBe('serve.dialog.errors.qualificationTextRequired');

    c.form.controls.qualificationText.setValue(' 운전면허 ');
    c.submit();
    expect(service.createOpportunity.calls.mostRecent().args[0].qualificationText).toBe('운전면허');
  });

  it('counts length in codepoints, as the server does', () => {
    const c = render().componentInstance;
    fill(c, { title: '😀'.repeat(100) });
    expect(c.form.controls.title.valid).toBeTrue();
    c.form.controls.title.setValue('😀'.repeat(101));
    expect(c.form.controls.title.hasError('tooLong')).toBeTrue();
    expect(c.tooLongMax('title')).toBe(100);
  });

  it('accepts only whole numbers of 1 or more for 모집 인원', () => {
    const c = render().componentInstance;
    for (const bad of ['0', '-1', '1.5', 'abc', '2147483648']) {
      c.form.controls.capacity.setValue(bad);
      expect(c.form.controls.capacity.hasError('capacity')).withContext(bad).toBeTrue();
    }
    c.form.controls.capacity.setValue('1');
    expect(c.form.controls.capacity.valid).toBeTrue();
  });

  it('rejects a past time, the skipped DST hour and the doubled one', () => {
    const c = render().componentInstance;
    fill(c, { date: new Date(2026, 11, 9), time: '12:00' });   // 11:00Z, before now
    expect(c.startsAtError()).toBe('past');
    fill(c, { date: new Date(2027, 2, 28), time: '02:30' });
    expect(c.startsAtError()).toBe('gap');
    fill(c, { date: new Date(2027, 9, 31), time: '02:30' });
    expect(c.startsAtError()).toBe('ambiguous');
    fill(c, { date: new Date(2026, 11, 13), time: '25:00' });
    expect(c.startsAtError()).toBe('format');
    c.submit();
    expect(service.createOpportunity).not.toHaveBeenCalled();
    expect(c.errorKey('time')).toBe('serve.dialog.errors.startsAt.format');
  });

  it('posts exactly once on a quick double click', () => {
    service.createOpportunity.and.returnValue(NEVER);
    const c = render().componentInstance;
    fill(c);
    c.submit();
    c.submit();
    expect(service.createOpportunity).toHaveBeenCalledTimes(1);
    expect(c.saving()).toBeTrue();
  });

  it('emits saved and closes after a successful save', () => {
    const c = render().componentInstance;
    const saved = jasmine.createSpy('saved');
    c.saved.subscribe(saved);
    fill(c);
    c.submit();
    expect(saved).toHaveBeenCalledOnceWith(SAVED);
    expect(c.visible()).toBeFalse();
  });

  it('shows a 400 startsAt error at 시간 and clears it when the value changes', () => {
    service.createOpportunity.and.returnValue(throwError(() =>
      httpError(400, { code: 'VALIDATION_FAILED', fieldErrors: { startsAt: 'must be in the future' } })));
    const c = render().componentInstance;
    fill(c);
    c.submit();
    expect(c.visible()).toBeTrue();
    expect(c.errorKey('time')).toBe('serve.dialog.errors.server');
    expect(c.invalid('date')).toBeTrue();
    expect(c.failure()).toBeNull();

    c.form.controls.time.setValue('11:00');
    expect(c.errorKey('time')).toBeNull();
  });

  it('keeps the form on 403 and says access is missing', () => {
    service.createOpportunity.and.returnValue(throwError(() => httpError(403)));
    const c = render().componentInstance;
    fill(c);
    c.submit();
    expect(c.failure()).toBe('forbidden');
    expect(c.visible()).toBeTrue();
    expect(c.form.controls.title.value).toBe(' 교회 대청소 ');
  });

  it('shows the unclear result on 500 and lets the parent reload the list', () => {
    service.createOpportunity.and.returnValue(throwError(() => httpError(500)));
    const fixture = render();
    const c = fixture.componentInstance;
    const refresh = jasmine.createSpy('refreshList');
    c.refreshList.subscribe(refresh);
    fill(c);
    c.submit();
    expect(c.failure()).toBe('unclear');
    expect(c.saving()).toBeFalse();
    fixture.detectChanges();
    const button = document.querySelector<HTMLElement>('[data-testid="serve-refresh-list"] button');
    expect(button).withContext('목록 새로고침 button').not.toBeNull();
    button!.click();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(service.createOpportunity).toHaveBeenCalledTimes(1);
  });

  it('starts empty again when reopened', () => {
    const fixture = render();
    const c = fixture.componentInstance;
    fill(c);
    c.submit();
    // The parent binds [(visible)]: closed, then opened again.
    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    expect(c.form.controls.title.value).toBe('');
    expect(c.submitted()).toBeFalse();
  });

  it('locks the dialog while saving: no close, no reset, no second POST', () => {
    service.createOpportunity.and.returnValue(NEVER);
    const fixture = render();
    const c = fixture.componentInstance;
    fill(c);
    c.submit();
    expect(c.form.disabled).toBeTrue();
    c.close();
    c.onVisibleChange(false);
    expect(c.visible()).toBeTrue();
    // The parent toggling visible must not wipe the running request's form.
    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    expect(c.form.controls.title.value).toBe(' 교회 대청소 ');
    c.submit();
    expect(service.createOpportunity).toHaveBeenCalledTimes(1);
  });

  it('unlocks the form after a failed save so it can be corrected', () => {
    service.createOpportunity.and.returnValue(throwError(() => httpError(500)));
    const c = render().componentInstance;
    fill(c);
    c.submit();
    expect(c.form.enabled).toBeTrue();
    expect(c.saving()).toBeFalse();
  });

  it('clears the qualification text when switching back to 누구나', () => {
    const c = render().componentInstance;
    c.form.controls.eligibility.setValue('QUALIFICATION_REQUIRED');
    c.form.controls.qualificationText.setValue('세례 교인');
    c.form.controls.eligibility.setValue('OPEN_TO_ALL');
    expect(c.form.controls.qualificationText.value).toBe('');
    expect(c.form.controls.qualificationText.errors).toBeNull();
  });

  it('shows an eligibility 400 at the selector', () => {
    service.createOpportunity.and.returnValue(throwError(() =>
      httpError(400, { code: 'SERVE_INVALID_REQUEST', fieldErrors: { eligibility: 'invalid' } })));
    const c = render().componentInstance;
    fill(c);
    c.submit();
    expect(c.visible()).toBeTrue();
    expect(c.errorKey('eligibility')).not.toBeNull();
  });
  // PrimeNG binds its close listeners when the dialog opens and animates on real
  // time, so these run against the rendered dialog without the mocked clock.
  describe('closing the rendered dialog', () => {
    let post: Subject<ServeOpportunityDetail>;

    beforeEach(() => {
      jasmine.clock().uninstall();
      spyOn(Date, 'now').and.returnValue(NOW.getTime());
      post = new Subject<ServeOpportunityDetail>();
      service.createOpportunity.and.returnValue(post);
    });

    async function settle(fixture: ReturnType<typeof render>) {
      fixture.detectChanges();
      await new Promise(resolve => setTimeout(resolve, 500));
      fixture.detectChanges();
    }

    const pressEscape = () =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const clickMask = () =>
      document.querySelector('.p-dialog-mask')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    for (const [name, dismiss] of [['Escape', pressEscape], ['a mask click', clickMask]] as const) {
      it(`stays open on ${name} while saving and shows the error afterwards`, async () => {
        const fixture = render();
        await settle(fixture);
        fill(fixture.componentInstance);
        fixture.componentInstance.submit();
        await settle(fixture);

        dismiss();
        await settle(fixture);
        post.error(httpError(500));
        await settle(fixture);

        expect(document.querySelector('.p-dialog')).withContext('dialog').not.toBeNull();
        expect(document.querySelector('[data-testid="serve-save-failure"]')).withContext('error box').not.toBeNull();
      });

      it(`closes on ${name} again after a failed save`, async () => {
        const fixture = render();
        await settle(fixture);
        fill(fixture.componentInstance);
        fixture.componentInstance.submit();
        await settle(fixture);
        post.error(httpError(500));
        await settle(fixture);

        dismiss();
        await settle(fixture);

        expect(fixture.componentInstance.visible()).toBeFalse();
        expect(document.querySelector('.p-dialog')).toBeNull();
      });
    }

    // Every control is disabled while saving, so PrimeNG's focus trap lets Tab leave the dialog.
    it('keeps the focus in the dialog while saving and gives the keyboard back after a 500', async () => {
      const fixture = render();
      const c = fixture.componentInstance;
      await settle(fixture);
      fill(c);
      const dialog = document.querySelector('.p-dialog')!;
      const form = dialog.querySelector<HTMLFormElement>('[data-testid="serve-form"]')!;
      dialog.querySelector<HTMLButtonElement>('[data-testid="serve-save"] button')!.focus();
      c.submit();
      await settle(fixture);

      expect(document.activeElement).withContext('focus after submit').toBe(form);
      expect(form.getAttribute('aria-busy')).toBe('true');
      for (const shiftKey of [false, true]) {
        const tab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
        document.dispatchEvent(tab);
        expect(tab.defaultPrevented).withContext(`Tab, shift=${shiftKey}`).toBeTrue();
        expect(dialog.contains(document.activeElement)).withContext(`focus, shift=${shiftKey}`).toBeTrue();
      }
      // Focus that reaches the page behind (e.g. the Home link) is brought back.
      const outside = document.body.appendChild(document.createElement('a'));
      outside.href = '#home';
      outside.focus();
      expect(document.activeElement).withContext('focus pulled back').toBe(form);
      outside.remove();

      post.error(httpError(500));
      await settle(fixture);

      expect(document.querySelector('[data-testid="serve-save-failure"]')).withContext('error box').not.toBeNull();
      expect(c.form.controls.title.value).toBe(' 교회 대청소 ');
      expect(form.getAttribute('aria-busy')).toBe('false');
      const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      document.dispatchEvent(tab);
      expect(tab.defaultPrevented).withContext('Tab after the error').toBeFalse();
      const title = dialog.querySelector<HTMLTextAreaElement>('#serve-title')!;
      title.focus();
      expect(document.activeElement).withContext('title is operable again').toBe(title);
    });

    it('keeps 자격 필요 and its text when 누구나 is clicked during a save that fails', async () => {
      const fixture = render();
      const c = fixture.componentInstance;
      await settle(fixture);
      fill(c, { eligibility: 'QUALIFICATION_REQUIRED', qualificationText: '세례 교인' });
      c.submit();
      await settle(fixture);

      const segments = Array.from(
        document.querySelectorAll<HTMLButtonElement>('[data-testid="serve-eligibility"] button'));
      expect(segments.map(b => b.disabled)).toEqual([true, true]);
      segments[0].click();
      c.setEligibility('OPEN_TO_ALL');
      post.error(httpError(500));
      await settle(fixture);

      expect(c.form.controls.eligibility.value).toBe('QUALIFICATION_REQUIRED');
      expect(c.form.controls.qualificationText.value).toBe('세례 교인');
      expect(segments.map(b => b.disabled)).toEqual([false, false]);
    });
  });
});
