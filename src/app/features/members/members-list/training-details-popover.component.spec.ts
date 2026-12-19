import { Component, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';

import { Member } from '../../../core/models/member.model';
import { TrainingCatalogEntry, UserTraining } from '../../../core/models/member-activity.model';
import { TrainingCatalogService } from '../../../core/services/training-catalog.service';
import { MemberService } from '../member.service';
import { TrainingDetailsPopoverComponent } from './training-details-popover.component';

const entry = (code: string, publicId: string, name: string, sortOrder: number): TrainingCatalogEntry => ({
  publicId, code, name, nameKo: name, sortOrder, category: null, isActive: true, hasCohorts: false, prerequisiteCode: null,
});

const CATALOG = [
  entry('QT_BASIC_SEMINAR', 'qbs', 'QBS', 1),
  entry('ONE_ON_ONE', 'one', 'One on One', 2),
  entry('YOUTH_POWER_DISCIPLESHIP', 'disc', 'Discipleship', 3),
];

// Synthetic records only — no real member data.
const record = (trainingPublicId: string, name: string, note = ''): UserTraining => ({
  trainingPublicId, name, status: 'IN_PROGRESS', completedAt: null, note,
});
const A = [record('qbs', 'QBS', 'note A'), record('one', 'One on One'), record('disc', 'Discipleship')];
const B = [record('qbs', 'QBS', 'note B')];

@Component({
  standalone: true,
  imports: [TrainingDetailsPopoverComponent],
  template: `
    <button #a1 type="button" (click)="details.toggle($event, a1, 'a', 'QBS')">A QBS</button>
    <button #a2 type="button" (click)="details.toggle($event, a2, 'a', 'Discipleship')">A Disc</button>
    <button #b type="button" (click)="details.toggle($event, b, 'b', 'QBS')">B QBS</button>
    <app-training-details-popover #details />
  `,
})
class HostComponent {
  readonly details = viewChild.required(TrainingDetailsPopoverComponent);
}

describe('TrainingDetailsPopoverComponent', () => {
  let pending: Map<string, Subject<Member>[]>;
  let getMember: jasmine.Spy;
  let fixture: ComponentFixture<HostComponent>;

  const respond = (id: string, trainings: UserTraining[]) => {
    const r = pending.get(id)!.shift()!;
    r.next({ publicId: id, trainings } as unknown as Member);
    r.complete();
    fixture.detectChanges();
  };
  const fail = (id: string, status: number) => {
    pending.get(id)!.shift()!.error(new HttpErrorResponse({ status }));
    fixture.detectChanges();
  };
  const button = (label: string) =>
    Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find(b => b.textContent === label)!;
  const click = (label: string) => {
    button(label).click();
    fixture.detectChanges();
  };
  const panel = () => document.querySelector<HTMLElement>('[data-testid="training-details"]');
  const testId = (id: string) => document.querySelector(`[data-testid="${id}"]`);
  const courseNames = () =>
    Array.from(document.querySelectorAll('[data-testid="training-record"] h3')).map(h => h.textContent!.trim());
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  /** PrimeNG hides through a CSS leave transition, so `onHide` comes a few frames later. */
  const until = async (done: () => boolean) => {
    for (let i = 0; i < 100 && !done(); i++) {
      await new Promise(resolve => setTimeout(resolve, 10));
      fixture.detectChanges();
    }
  };

  beforeEach(() => {
    pending = new Map();
    getMember = jasmine.createSpy('getMember').and.callFake((id: string) => {
      const response = new Subject<Member>();
      pending.set(id, [...(pending.get(id) ?? []), response]);
      return response.asObservable();
    });
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateService({ fallbackLang: 'ko' }),
        { provide: MemberService, useValue: { getMember } },
        { provide: TrainingCatalogService, useValue: { entries: signal(CATALOG) } },
      ],
    });
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  afterEach(() => document.querySelectorAll('.p-popover').forEach(el => el.remove()));

  it('requests nothing until a tag is opened', () => {
    expect(getMember).not.toHaveBeenCalled();
    expect(panel()).toBeNull();
  });

  it('shows loading, then the records with the chosen course first', async () => {
    click('A Disc');
    await settle();
    expect(getMember).toHaveBeenCalledOnceWith('a');
    expect(testId('training-details-loading')).not.toBeNull();
    respond('a', A);
    expect(courseNames()).toEqual(['Discipleship', 'QBS', 'One on One']);
  });

  it('marks only the open tag as expanded', async () => {
    const details = fixture.componentInstance.details();
    click('A QBS');
    await settle();
    expect(details.isOpenOn(button('A QBS'))).toBeTrue();
    expect(details.isOpenOn(button('B QBS'))).toBeFalse();
  });

  it('switching tags of the same member reorders without a new request', async () => {
    click('A QBS');
    await settle();
    respond('a', A);
    click('A Disc');
    await settle();
    expect(getMember).toHaveBeenCalledTimes(1);
    expect(courseNames()[0]).toBe('Discipleship');
  });

  it('never shows A once B is open, whether A answers or fails late', async () => {
    click('A QBS');
    await settle();
    click('B QBS');
    await settle();
    respond('a', A);
    expect(testId('training-details-loading')).not.toBeNull();
    respond('b', B);
    expect(panel()!.textContent).toContain('note B');
    expect(panel()!.textContent).not.toContain('note A');
  });

  it('a late error of A does not replace B', async () => {
    click('A QBS');
    await settle();
    click('B QBS');
    await settle();
    fail('a', 500);
    expect(testId('training-details-error')).toBeNull();
    respond('b', B);
    expect(panel()!.textContent).toContain('note B');
  });

  it('retry asks again for the active member only', async () => {
    click('A QBS');
    await settle();
    click('B QBS');
    await settle();
    fail('b', 500);
    expect(testId('training-details-error')).not.toBeNull();
    getMember.calls.reset();
    (testId('training-details-error')!.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(getMember.calls.allArgs()).toEqual([['b']]);
    respond('b', B);
    expect(panel()!.textContent).toContain('note B');
  });

  it('shows its own state for an authorized empty response', async () => {
    click('A QBS');
    await settle();
    respond('a', []);
    expect(testId('training-details-empty')).not.toBeNull();
    expect(testId('training-record')).toBeNull();
  });

  it('shows no details without access', async () => {
    click('A QBS');
    await settle();
    fail('a', 403);
    expect(testId('training-details-forbidden')).not.toBeNull();
    expect(testId('training-record')).toBeNull();
  });

  it('closing before the response arrives drops it and reopening loads again', async () => {
    click('A QBS');
    await settle();
    click('A QBS');
    await settle();
    respond('a', A);
    expect(courseNames()).toEqual([]);
    click('A QBS');
    await settle();
    expect(getMember).toHaveBeenCalledTimes(2);
  });

  it('returns focus to the tag on Escape', async () => {
    button('A QBS').focus();
    click('A QBS');
    await settle();
    respond('a', A);
    expect(panel()!.contains(document.activeElement)).toBeTrue();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await until(() => document.activeElement === button('A QBS'));
    expect(document.activeElement).toBe(button('A QBS'));
    expect(fixture.componentInstance.details().isOpenOn(button('A QBS'))).toBeFalse();
  });

  it('Tab past the last control closes it and lands back on the tag', async () => {
    click('B QBS');
    await settle();
    respond('b', B);
    panel()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    await until(() => document.activeElement === button('B QBS'));
    expect(document.activeElement).toBe(button('B QBS'));
  });
});
