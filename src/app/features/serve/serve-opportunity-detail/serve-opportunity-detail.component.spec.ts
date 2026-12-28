import { RoleService } from '../../../core/services/role.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService } from '@ngx-translate/core';

import { AuthService } from '../../../core/services/auth.service';
import { SERVE_OPPORTUNITIES_ROUTES } from '../serve-opportunities.routes';

const firstId = 'c3e3a58b-5bbb-48d3-8327-3f969d800308';
const secondId = 'c3e3a58b-5bbb-48d3-8327-3f969d800309';
const api = '/api/v1/serve/opportunities';
const route = '/serve/opportunities';
const registrations = (id: string) => `${api}/admin/${id}/registrations`;

@Component({ template: '' })
class ForbiddenPage {}

describe('ServeOpportunityDetailComponent', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  const roles = signal(['admin']);

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateService(),
        provideRouter([
          { path: 'serve/opportunities', children: SERVE_OPPORTUNITIES_ROUTES },
          { path: 'forbidden', component: ForbiddenPage },
        ]),
        { provide: AuthService, useValue: { roles } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    roles.set(['admin']);
    TestBed.inject(RoleService).setPermissions({ serveOpportunities: ['READ', 'CREATE', 'UPDATE', 'DELETE'] });
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  function open(id = firstId) {
    return harness.navigateByUrl(`${route}/${id}`);
  }

  function detail(id = firstId, patch = {}) {
    http.expectOne({ method: 'GET', url: `${api}/admin/${id}` }).flush({
      success: true,
      data: {
        publicId: id, title: 'Sunday cleanup', category: 'CLEANING',
        startsAt: '2099-01-10T09:00:00Z', location: 'Main hall', contactPerson: 'Coordinator',
        capacity: 5, registrationCount: 2, eligibility: 'OPEN_TO_ALL',
        qualificationText: null, description: null, hasStarted: false, ...patch,
      },
    });
    harness.detectChanges();
  }

  function names() {
    return Array.from(harness.routeNativeElement?.querySelectorAll('[data-testid="serve-participant"] span.type-body') ?? [])
      .map(row => row.textContent?.trim());
  }

  function text() {
    return harness.routeNativeElement?.textContent ?? '';
  }

  function entries(id: string, names: string[]) {
    http.expectOne({ method: 'GET', url: registrations(id) }).flush({
      success: true,
      data: names.map((name, index) => ({
        memberPublicId: `${id}-${index}`, name, registeredAt: '2098-12-01T10:00:00Z',
      })),
    });
    harness.detectChanges();
  }

  it('allows operations editors to edit but not cancel, and viewers to read only', async () => {
    roles.set(['general_operations_editor']);
    TestBed.inject(RoleService).setPermissions({ serveOpportunities: ['READ', 'UPDATE'] });
    await open();
    detail();
    entries(firstId, ['Person A']);
    const action = (id: string) => harness.routeNativeElement?.querySelector(`[data-testid="${id}"]`);
    expect(action('serve-edit')).not.toBeNull();
    expect(action('serve-delete')).toBeNull();
    expect(action('serve-remove')).toBeNull();
    roles.set(['general_operations_viewer']);
    TestBed.inject(RoleService).setPermissions({ serveOpportunities: ['READ'] });
    harness.detectChanges();
    expect(names()).toEqual(['Person A']);
    expect(action('serve-edit')).toBeNull();
    expect(action('serve-remove')).toBeNull();
  });

  it('lets a pastor open the detail and shows ordered names, including equal names', async () => {
    roles.set(['pastor']);
    TestBed.inject(RoleService).setPermissions({ serveOpportunities: ['READ', 'CREATE', 'UPDATE', 'DELETE'] });
    await open();
    detail();
    expect(harness.routeNativeElement?.querySelector('[data-testid="serve-participants"]')?.getAttribute('aria-busy'))
      .toBe('true');
    entries(firstId, ['Person B', 'Person A', 'Person A']);

    expect(names()).toEqual(['Person B', 'Person A', 'Person A']);
    expect(text()).not.toContain('2098-12-01');
    expect(text()).not.toContain('serve.dialog.description');
    expect(text()).not.toContain('serve.dialog.qualificationText');
  });

  function clickAction(id: string, index = 0) {
    document.querySelectorAll<HTMLButtonElement>(`[data-testid="${id}"] button`)[index].click();
    harness.detectChanges();
  }

  it('keeps unsaved edits and revalidates capacity when registrations arrive late', async () => {
    await open();
    detail();
    clickAction('serve-edit');
    const title = document.querySelector<HTMLTextAreaElement>('#serve-title')!;
    const capacity = document.querySelector<HTMLInputElement>('#serve-capacity')!;
    title.value = 'Draft';
    title.dispatchEvent(new Event('input'));
    capacity.value = '3';
    capacity.dispatchEvent(new Event('input'));
    harness.detectChanges();
    entries(firstId, ['Kim', 'Lee', 'Park', 'Cho']);
    expect(title.value).toBe('Draft');
    expect(capacity.value).toBe('3');
    clickAction('serve-save');
    expect(document.body.textContent).toContain('serve.dialog.errors.belowRegistrations');
    http.expectNone(req => req.method === 'PUT');
  });

  it('confirms the selected registration once and reloads the server count on 204', async () => {
    await open();
    detail();
    entries(firstId, ['Kim', 'Kim']);
    clickAction('serve-remove');
    clickAction('serve-dismiss-remove');
    http.expectNone(req => req.method === 'DELETE');
    clickAction('serve-remove', 1);
    clickAction('serve-confirm-remove');
    clickAction('serve-confirm-remove');
    http.expectOne({ method: 'DELETE', url: `${registrations(firstId)}/${firstId}-1` })
      .flush(null, { status: 204, statusText: 'No Content' });
    detail();
    entries(firstId, ['Kim', 'New']);
    expect(names()).toEqual(['Kim', 'New']);
  });

  it('keeps names on a network failure and clears them on forbidden retry', async () => {
    await open();
    detail();
    entries(firstId, ['Kim']);
    clickAction('serve-remove');
    for (const status of [500, 403]) {
      clickAction('serve-confirm-remove');
      http.expectOne(req => req.method === 'DELETE').flush({}, { status, statusText: 'Failed' });
      harness.detectChanges();
      if (status === 500) {
        expect(names()).toEqual(['Kim']);
        expect(document.body.textContent).toContain('serve.detail.removeFailed');
      }
    }
    expect(names()).toEqual([]);
    expect(text()).toContain('serve.detail.forbidden');
    expect(document.querySelector('[data-testid="serve-confirm-remove"]')).toBeNull();
  });

  it('clears names and the pending confirmation at start on tab return', async () => {
    await open();
    detail();
    entries(firstId, ['Kim']);
    clickAction('serve-remove');
    spyOn(Date, 'now').and.returnValue(Date.parse('2099-01-10T09:00:00Z'));
    document.dispatchEvent(new Event('visibilitychange'));
    harness.detectChanges();
    expect(names()).toEqual([]);
    expect(text()).toContain('serve.detail.started');
    expect(document.querySelector('[data-testid="serve-confirm-remove"]')).toBeNull();
  });

  it('clears already loaded names when cancellation is forbidden', async () => {
    await open();
    detail();
    entries(firstId, ['Kim']);
    clickAction('serve-delete');
    clickAction('serve-confirm-delete');
    http.expectOne(`${api}/admin/${firstId}/cancellation`).flush({}, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();
    expect(names()).toEqual([]);
    expect(text()).toContain('serve.detail.forbidden');
  });

  it('confirms deletion once and shows only cancelled records in History', async () => {
    await open();
    detail();
    entries(firstId, []);
    const click = (id: string) => {
      const button = document.querySelector<HTMLButtonElement>(`[data-testid="${id}"] button`)!;
      button.click();
      harness.detectChanges();
    };
    click('serve-delete');
    const url = `${api}/admin/${firstId}/cancellation`;
    http.expectNone(url);
    click('serve-confirm-delete');
    const request = http.expectOne({ method: 'PUT', url });
    request.flush({ success: true, data: { publicId: firstId, cancelled: true } });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe(`${route}?tab=history`);
    const row = { category: 'OTHER', eligibility: 'OPEN_TO_ALL', startsAt: '2020-01-01T10:00:00Z' };
    http.expectOne(`${api}/admin`).flush({ success: true, data: [
      { ...row, publicId: firstId, title: 'Archived event', cancelled: true },
      { ...row, publicId: secondId, title: 'Active event', cancelled: false },
    ] });
    harness.detectChanges();
    expect(text()).toContain('Archived event');
    expect(text()).not.toContain('Active event');
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('app-segmented-control button')?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe(route);
    http.expectOne(`${api}/admin`).flush({ success: true, data: [] });
    harness.detectChanges();
    expect(text()).not.toContain('Archived event');
  });

  it('discards an outstanding names request when cancellation is forbidden', async () => {
    await open();
    detail();
    const pending = http.expectOne(registrations(firstId));
    clickAction('serve-delete');
    clickAction('serve-confirm-delete');
    http.expectOne(`${api}/admin/${firstId}/cancellation`).flush({}, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();
    expect(pending.cancelled).toBeTrue();
    expect(text()).toContain('serve.detail.forbidden');
    expect(document.querySelector('[data-testid="serve-confirm-delete"]')).toBeNull();
  });

  it('shows names without removal after a concurrent cancellation', async () => {
    await open();
    detail();
    entries(firstId, ['Kim']);
    clickAction('serve-remove');
    clickAction('serve-confirm-remove');
    http.expectOne(req => req.method === 'DELETE').flush(
      { code: 'SERVE_OPPORTUNITY_CANCELLED' }, { status: 409, statusText: 'Conflict' });
    detail(firstId, { cancelled: true });
    entries(firstId, ['Kim']);
    expect(names()).toEqual(['Kim']);
    expect(text()).toContain('serve.dialog.failure.unavailable');
    expect(document.querySelector('[data-testid="serve-remove"]')).toBeNull();
  });

  it('keeps cancelled details read-only', async () => {
    await open();
    detail(firstId, { cancelled: true, hasStarted: true });
    expect(text()).toContain('serve.cancelled');
    expect(harness.routeNativeElement?.querySelector('[data-testid="serve-edit"]')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('[data-testid="serve-delete"]')).toBeNull();
  });

  it('guards a direct link for other roles and handles an invalid ID locally', async () => {
    roles.set(['note_taker']);
    TestBed.inject(RoleService).setPermissions({ serveOpportunities: [] });
    await open();
    expect(TestBed.inject(Router).url).toBe('/forbidden');
    http.expectNone(() => true);

    roles.set(['admin']);
    TestBed.inject(RoleService).setPermissions({ serveOpportunities: ['READ', 'CREATE', 'UPDATE', 'DELETE'] });
    await open('invalid-id');
    expect(text()).toContain('serve.detail.notFound');
    http.expectNone(() => true);
  });

  it('cancels the old participant request when the public ID changes', async () => {
    await open();
    detail();
    const previous = http.expectOne(registrations(firstId));

    await open(secondId);
    expect(previous.cancelled).toBeTrue();
    detail(secondId);
    entries(secondId, ['Current participant']);
    expect(names()).toEqual(['Current participant']);
  });

  it('clears names when access is revoked on the open page', async () => {
    await open();
    detail();
    entries(firstId, ['Participant']);
    roles.set(['note_taker']);
    TestBed.inject(RoleService).setPermissions({ serveOpportunities: [] });
    harness.detectChanges();

    expect(names()).toEqual([]);
    expect(text()).toContain('serve.detail.forbidden');
  });

  for (const [status, code, key] of [
    [403, null, 'forbidden'],
    [404, 'SERVE_OPPORTUNITY_NOT_FOUND', 'notFound'],
    [409, 'SERVE_OPPORTUNITY_STARTED', 'started'],
    [500, null, 'participantsFailed'],
  ] as const) {
    it(`shows ${key} for a participant request returning ${status}`, async () => {
      await open();
      detail();
      http.expectOne(registrations(firstId)).flush({ code }, { status, statusText: 'Request failed' });
      harness.detectChanges();

      expect(text()).toContain(`serve.detail.${key}`);
      expect(text()).not.toContain('serve.detail.empty');
      expect(names()).toEqual([]);
    });
  }

  it('shows the empty state after a successful response with no registrations', async () => {
    await open();
    detail();
    entries(firstId, []);
    expect(text()).toContain('serve.detail.empty');
  });
});
