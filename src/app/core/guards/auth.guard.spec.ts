import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { RoleService } from '../services/role.service';
import { authGuard } from './auth.guard';
import { featureGuard } from './feature.guard';

describe('Ministry membership at shell entry', () => {
  const get = jasmine.createSpy('get');
  const enter = () => TestBed.runInInjectionContext(() =>
    authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

  beforeEach(() => {
    get.calls.reset();
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: { get } }] });
    TestBed.inject(AuthService).isAuthenticated.set(true);
  });

  it('resolves membership before navigation and direct ministry edit links', async () => {
    get.and.returnValue(of({ activeMinistries: ['Choir'] }));
    expect(await enter()).toBeTrue();
    expect(get).toHaveBeenCalledOnceWith('/v1/members/me');
    const roles = TestBed.inject(RoleService);
    expect(roles.navGroups().flatMap(g => g.items.map(i => i.route)))
      .toEqual(['/', '/ministry', '/announcements']);
    expect(roles.canCreate('ministry')).toBeTrue();
    expect(roles.canCreate('announcements')).toBeTrue();
    expect(roles.canWrite('announcements')).toBeFalse();
    expect(TestBed.runInInjectionContext(() =>
      featureGuard('ministry', 'write')({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot))).toBeTrue();
    get.and.returnValue(of({ activeMinistries: [] }));
    await enter();
    expect(roles.hasWebAccess()).toBeFalse();
  });

  it('preserves independent roles when profile lookup fails', async () => {
    TestBed.inject(AuthService).roles.set(['leader']);
    get.and.returnValue(throwError(() => new Error('unavailable')));
    await enter();
    const roles = TestBed.inject(RoleService);
    expect(roles.canCreate('announcements')).toBeTrue();
    expect(roles.canRead('ministry')).toBeFalse();
  });

  it('does not depend on profile data for privileged roles', async () => {
    TestBed.inject(AuthService).roles.set(['PASTOR']);
    expect(await enter()).toBeTrue();
    expect(get).not.toHaveBeenCalled();
    expect(TestBed.inject(RoleService).canCreate('announcements')).toBeTrue();
  });
});
