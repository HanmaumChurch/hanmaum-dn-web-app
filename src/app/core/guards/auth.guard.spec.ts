import { fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { RoleService } from '../services/role.service';
import { TabPermissionsService } from '../services/tab-permissions.service';
import { authGuard } from './auth.guard';

describe('Server permissions at shell entry', () => {
  const get = jasmine.createSpy('get');
  const enter = () => TestBed.runInInjectionContext(() =>
    authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

  beforeEach(() => {
    get.calls.reset();
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: { get } }] });
    TestBed.inject(AuthService).isAuthenticated.set(true);
  });

  it('resolves permissions before deep links without deriving grants from the token', async () => {
    get.and.returnValue(of({ ministry: ['READ', 'UPDATE'], announcements: ['READ', 'CREATE'] }));
    expect(await enter()).toBeTrue();
    expect(get).toHaveBeenCalledOnceWith('/v1/members/me/permissions');
    const roles = TestBed.inject(RoleService);
    expect(roles.navGroups().flatMap(g => g.items.map(i => i.route))).toEqual(['/', '/ministry', '/announcements']);
    expect(roles.canCreate('ministry')).toBeFalse();
    expect(roles.canWrite('ministry')).toBeTrue();
    expect(roles.canCreate('announcements')).toBeTrue();
    expect(roles.canWrite('announcements')).toBeFalse();
  });

  it('clears prior grants on failure, even for an admin token', async () => {
    TestBed.inject(AuthService).roles.set(['admin']);
    const roles = TestBed.inject(RoleService);
    roles.setPermissions({ attendance: ['READ'] });
    get.and.returnValue(throwError(() => new Error('unavailable')));
    await enter();
    expect(roles.canRead('attendance')).toBeFalse();
    expect(roles.canRead('members')).toBeTrue();
  });

  it('leaves a protected route if a token refresh removes its grants', fakeAsync(() => {
    const router = TestBed.inject(Router);
    spyOnProperty(router, 'url').and.returnValue('/ministry/team/edit?from=home');
    const redirect = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    get.and.returnValues(of({ ministry: ['READ', 'UPDATE'] }), of({ ministry: ['READ'] }));
    void enter();
    flushMicrotasks();
    TestBed.inject(AuthService).tokenRefreshed.next();
    flushMicrotasks();
    expect(redirect).toHaveBeenCalledWith('/forbidden', { replaceUrl: true });
  }));

  it('ignores a stale response after token refresh', async () => {
    const delayed = new Subject<unknown>();
    get.and.returnValues(delayed, of({ bulletin: ['READ'] }));
    const first = TestBed.inject(TabPermissionsService).load();
    TestBed.inject(AuthService).tokenRefreshed.next();
    delayed.next({ bulletin: ['READ', 'UPDATE'] });
    await first;
    expect(TestBed.inject(RoleService).canRead('bulletin')).toBeTrue();
    expect(TestBed.inject(RoleService).canWrite('bulletin')).toBeFalse();
  });
});
