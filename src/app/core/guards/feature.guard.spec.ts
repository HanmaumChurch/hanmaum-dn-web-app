import { DASHBOARD_TABS } from '../navigation/feature-access';
import { RoleService } from '../services/role.service';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { featureGuard, trainingRecordGuard } from './feature.guard';

describe('featureGuard', () => {
  function run(
    roles: string[],
    feature: Parameters<typeof featureGuard>[0],
    mode: Parameters<typeof featureGuard>[1] = 'read',
    actions: string[] = [],
  ) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(AuthService).roles.set(roles);
    TestBed.inject(RoleService).setPermissions({ [feature]: actions });
    return TestBed.runInInjectionContext(() =>
      featureGuard(feature, mode)({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  for (const tab of DASHBOARD_TABS) {
    it(`rejects direct ${tab} access without a server grant even with an admin token`, () => {
      expect(run(['admin'], tab) instanceof UrlTree).toBeTrue();
    });
    it(`accepts a direct ${tab} link with a read grant`, () => {
      expect(run([], tab, 'read', ['READ'])).toBeTrue();
    });
  }

  it('lets a granted role through', () => {
    expect(run(['admin'], 'members')).toBeTrue();
  });

  it('sends a direct URL without the role to /forbidden', () => {
    const result = run(['member'], 'members');
    expect(result instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/forbidden');
  });

  it('matches roles case-insensitively', () => {
    expect(run(['GROUP_LEADER'], 'churchGroups')).toBeTrue();
  });

  it('lets a read-only role read', () => {
    expect(run(['general_operations_viewer'], 'serveOpportunities', 'read', ['READ'])).toBeTrue();
  });

  it('sends a read-only role on a write route to /forbidden', () => {
    const result = run(['general_operations_viewer'], 'serveOpportunities', 'write', ['READ']);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/forbidden');
  });

  it('lets a write role through a write route', () => {
    expect(run(['general_operations_editor'], 'eventRsvps', 'write', ['READ', 'UPDATE'])).toBeTrue();
  });

  it('denies attendance even to an operations editor', () => {
    expect(run(['general_operations_editor'], 'attendance') instanceof UrlTree).toBeTrue();
  });

  it('checks create separately from update on direct ministry links', () => {
    expect(run(['admin'], 'ministry', 'create', ['READ', 'UPDATE']) instanceof UrlTree).toBeTrue();
  });

  it('allows creation through the server grant without a local role', () => {
    expect(run([], 'ministry', 'create', ['READ', 'CREATE'])).toBeTrue();
  });

  it('lets a pastor write every screen', () => {
    expect(run(['pastor'], 'members', 'write')).toBeTrue();
  });
});

describe('trainingRecordGuard', () => {
  function run(roles: string[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(AuthService).roles.set(roles);
    return TestBed.runInInjectionContext(() =>
      trainingRecordGuard()({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  it('lets an admin through', () => {
    expect(run(['admin'])).toBeTrue();
  });

  it('lets a pastor through', () => {
    expect(run(['pastor'])).toBeTrue();
  });

  it('lets TRAINING_EDITOR through', () => {
    expect(run(['TRAINING_EDITOR'])).toBeTrue();
  });

  it('lets training_editor through', () => {
    expect(run(['training_editor'])).toBeTrue();
  });

  it('sends a training viewer to /forbidden', () => {
    const result = run(['training_viewer']);
    expect(result instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/forbidden');
  });

  it('sends a group leader to /forbidden', () => {
    const result = run(['group_leader']);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/forbidden');
  });
});
