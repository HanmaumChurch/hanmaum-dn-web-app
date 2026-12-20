import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';

import { Member } from '../../../core/models/member.model';
import { UserTraining } from '../../../core/models/member-activity.model';
import { MemberService } from '../member.service';
import { TrainingDetailsLoader } from './training-details.loader';

describe('TrainingDetailsLoader', () => {
  /** One pending response per request, answered by the test in any order. */
  let pending: Map<string, Subject<Member>[]>;
  let loader: TrainingDetailsLoader;

  const record = (name: string): UserTraining => ({ trainingPublicId: name, name, status: 'COMPLETED', completedAt: null });
  const member = (publicId: string, trainings: UserTraining[]) => ({ publicId, trainings }) as unknown as Member;
  const respond = (id: string, trainings: UserTraining[]) => {
    const r = pending.get(id)!.shift()!;
    r.next(member(id, trainings));
    r.complete();
  };
  const fail = (id: string, status: number) =>
    pending.get(id)!.shift()!.error(new HttpErrorResponse({ status }));
  const calls = () => [...pending.entries()].flatMap(([id, subjects]) => subjects.map(() => id));

  beforeEach(() => {
    pending = new Map();
    const getMember = jasmine.createSpy('getMember').and.callFake((id: string) => {
      const response = new Subject<Member>();
      pending.set(id, [...(pending.get(id) ?? []), response]);
      return response.asObservable();
    });
    TestBed.configureTestingModule({
      providers: [TrainingDetailsLoader, { provide: MemberService, useValue: { getMember } }],
    });
    loader = TestBed.inject(TrainingDetailsLoader);
  });

  it('requests nothing until it is opened', () => {
    expect(loader.state()).toEqual({ kind: 'idle' });
    expect(TestBed.inject(MemberService).getMember).not.toHaveBeenCalled();
  });

  it('loads the opened member and shows its records', () => {
    loader.open('a');
    expect(loader.state()).toEqual({ kind: 'loading', memberId: 'a' });
    respond('a', [record('QBS')]);
    expect(loader.state()).toEqual({ kind: 'ready', memberId: 'a', trainings: [record('QBS')] });
  });

  it('has its own empty state for an authorized member without records', () => {
    loader.open('a');
    respond('a', []);
    expect(loader.state()).toEqual({ kind: 'empty', memberId: 'a' });
  });

  it('keeps a 403 apart from a recoverable error and offers no retry for it', () => {
    loader.open('a');
    fail('a', 403);
    expect(loader.state()).toEqual({ kind: 'forbidden', memberId: 'a' });
    loader.retry();
    expect(calls()).toEqual([]);
  });

  it('clears A at once when B opens, and A answering last never replaces B', () => {
    loader.open('a');
    loader.open('b');
    expect(loader.state()).toEqual({ kind: 'loading', memberId: 'b' });
    respond('b', [record('B course')]);
    respond('a', [record('A course')]);
    expect(loader.state()).toEqual({ kind: 'ready', memberId: 'b', trainings: [record('B course')] });
  });

  it('ignores A failing late while B is loading', () => {
    loader.open('a');
    loader.open('b');
    fail('a', 500);
    expect(loader.state()).toEqual({ kind: 'loading', memberId: 'b' });
  });

  it('retries only the active member after an error', () => {
    loader.open('a');
    loader.open('b');
    fail('b', 500);
    expect(loader.state()).toEqual({ kind: 'error', memberId: 'b' });
    loader.retry();
    expect(loader.state()).toEqual({ kind: 'loading', memberId: 'b' });
    expect(calls()).toEqual(['a', 'b']); // the cancelled A plus the new B — no new A
    respond('b', [record('B course')]);
    expect(loader.state().kind).toBe('ready');
  });

  it('drops a response that arrives after closing', () => {
    loader.open('a');
    loader.close();
    expect(loader.state()).toEqual({ kind: 'idle' });
    respond('a', [record('A course')]);
    expect(loader.state()).toEqual({ kind: 'idle' });
  });
});
