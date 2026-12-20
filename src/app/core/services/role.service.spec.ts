import { TestBed } from '@angular/core/testing';
import { Route } from '@angular/router';
import { APP_ROUTES } from '../../app.routes';
import { DASHBOARD_TABS, FEATURE_ACCESS, FeatureId } from '../navigation/feature-access';
import { HOME_BLOCKS } from '../navigation/home-blocks';
import { NAV_GROUPS } from '../navigation/nav-config';
import { AuthService } from './auth.service';
import { RoleService } from './role.service';

/** `RoleService` reads the roles at call time, so one TestBed serves several calls. */
function withRoles(roles: string[]): RoleService {
  TestBed.inject(AuthService).roles.set(roles);
  const service = TestBed.inject(RoleService);
  const keys = roles.map(role => role.toLowerCase());
  // Fixture for the existing navigation tests. Production grants only arrive from the API.
  const grants: Record<string, string[]> = {};
  if (keys.some(key => ['admin', 'pastor'].includes(key))) {
    for (const tab of DASHBOARD_TABS) grants[tab] = ['READ', 'CREATE', 'UPDATE', 'DELETE'];
  }
  if (keys.some(key => ['group_leader', 'leader', 'ministry_leader'].includes(key))) {
    grants['announcements'] = ['READ', 'CREATE'];
  }
  if (keys.some(key => key.startsWith('general_operations_'))) {
    for (const tab of ['eventRsvps', 'serveOpportunities', 'bulletin']) {
      grants[tab] = keys.includes('general_operations_editor') ? ['READ', 'UPDATE'] : ['READ'];
    }
  }
  service.setPermissions(grants);
  return service;
}

/** The paths the shell route actually declares, `/`-prefixed like nav-config. */
function declaredRoutes(): string[] {
  // The shell is the route with children; public pages like `register/:token` sit beside it.
  const shell = APP_ROUTES.find(route => route.path === '' && route.children)!;
  return (shell.children ?? []).map((child: Route) => `/${child.path ?? ''}`);
}

describe('RoleService', () => {
  describe('can', () => {
    it('lets every authenticated user see an ungated item', () => {
      expect(withRoles([]).can(undefined)).toBeTrue();
    });

    it('matches a realm role case-insensitively', () => {
      expect(withRoles(['ADMIN']).can('admin')).toBeTrue();
    });

    it('denies admin-only items to a user without the role', () => {
      expect(withRoles(['USER']).can('admin')).toBeFalse();
    });

    it('shows leader/pastor items to an admin until those realm roles exist', () => {
      const roles = withRoles(['ADMIN']);
      expect(roles.can('leader')).toBeTrue();
      expect(roles.can('pastor')).toBeTrue();
    });

    it('hides leader/pastor items from a plain user', () => {
      const roles = withRoles(['USER']);
      expect(roles.can('leader')).toBeFalse();
      expect(roles.can('pastor')).toBeFalse();
    });
  });

  describe('canAccess', () => {
    const ALL = Object.keys(FEATURE_ACCESS) as FeatureId[];

    it('opens every screen to an admin', () => {
      const roles = withRoles(['ADMIN']);
      ALL.forEach(feature => expect(roles.canAccess(feature)).withContext(feature).toBeTrue());
    });

    it('opens every screen to a pastor once the realm role exists', () => {
      const roles = withRoles(['pastor']);
      ALL.forEach(feature => expect(roles.canAccess(feature)).withContext(feature).toBeTrue());
    });

    it('gives a plain member only 홈', () => {
      const roles = withRoles(['member']);
      expect(ALL.filter(feature => roles.canAccess(feature))).toEqual(['home']);
    });

    it('gives a user without any role only 홈', () => {
      const roles = withRoles([]);
      expect(ALL.filter(feature => roles.canAccess(feature))).toEqual(['home']);
    });

    it('gives the 새가족 roles 홈 and 새가족, in any case', () => {
      ['NEWCOMER_VIEWER', 'newcomer_editor'].forEach(role => {
        const roles = withRoles([role]);
        expect(ALL.filter(feature => roles.canAccess(feature))).toEqual(['home', 'newcomers']);
      });
    });

    it('gives a 순장 their 순 but keeps admin-only screens closed', () => {
      ['group_leader', 'LEADER'].forEach(role => {
        const roles = withRoles([role]);
        expect(roles.canAccess('churchGroups')).toBeTrue();
        expect(roles.canAccess('members')).toBeFalse();
        expect(roles.canAccess('attendance')).toBeFalse();
      });
    });

    it('adds up several roles', () => {
      const roles = withRoles(['group_leader', 'NEWCOMER_VIEWER']);
      expect(roles.canAccess('churchGroups')).toBeTrue();
      expect(roles.canAccess('newcomers')).toBeTrue();
      expect(roles.canAccess('announcements')).toBeTrue();
    });
  });

  describe('HDT-234', () => {
    it('never falls back to local roles when grants are malformed or missing', () => {
      const roles = withRoles(['admin', 'general_operations_editor']);
      roles.setPermissions({ ministry: 'READ', announcements: ['CREATE'], bulletin: ['UNKNOWN'], unknown: ['READ'] });
      for (const tab of DASHBOARD_TABS) {
        expect(roles.canRead(tab)).toBeFalse();
        expect(roles.canCreate(tab)).toBeFalse();
        expect(roles.canWrite(tab)).toBeFalse();
        expect(roles.canDelete(tab)).toBeFalse();
      }
    });

    it('does not grant legacy tab access to note takers', () => {
      const roles = withRoles(['NOTE_TAKER']);
      for (const feature of Object.keys(FEATURE_ACCESS) as FeatureId[]) {
        expect(roles.canRead(feature)).withContext(feature).toBe(feature === 'home');
        expect(roles.canWrite(feature)).toBeFalse();
      }
    });

    it('allows leaders to create announcements without editing or gaining ministry access', () => {
      for (const role of ['leader', 'GROUP_LEADER', 'ministry_leader']) {
        const roles = withRoles([role]);
        expect(roles.canRead('announcements')).toBeTrue();
        expect(roles.canCreate('announcements')).toBeTrue();
        expect(roles.canWrite('announcements')).toBeFalse();
        expect(roles.canRead('ministry')).toBeFalse();
      }
    });

    it('combines grants without opening privileged tabs', () => {
      const roles = withRoles(['general_operations_viewer', 'GENERAL_OPERATIONS_EDITOR', 'note_taker']);
      roles.setPermissions({
        eventRsvps: ['READ', 'UPDATE'], bulletin: ['READ', 'UPDATE'], serveOpportunities: ['READ', 'UPDATE'],
        ministry: ['READ', 'CREATE', 'UPDATE'], announcements: ['READ', 'CREATE'],
      });
      for (const feature of ['eventRsvps', 'serveOpportunities', 'bulletin'] as const) {
        expect(roles.canWrite(feature)).toBeTrue();
        expect(roles.canCreate(feature)).toBeFalse();
      }
      for (const feature of ['archive', 'analytics', 'attendance'] as const) {
        expect(roles.canRead(feature)).toBeFalse();
        expect(roles.canWrite(feature)).toBeFalse();
      }
      expect(roles.canWrite('ministry')).toBeTrue();
      expect(roles.canCreate('announcements')).toBeTrue();
    });
  });

  describe('총괄팀 (#213)', () => {
    const ALL = Object.keys(FEATURE_ACCESS) as FeatureId[];
    const GENERAL_OPERATIONS: FeatureId[] = ['eventRsvps', 'serveOpportunities', 'bulletin'];

    it('reads 홈, 이벤트, 단기 사역 and 주보, in any case', () => {
      ['general_operations_viewer', 'GENERAL_OPERATIONS_EDITOR'].forEach(role => {
        const roles = withRoles([role]);
        expect(ALL.filter(feature => roles.canRead(feature)))
          .withContext(role)
          .toEqual(jasmine.arrayWithExactContents(['home', ...GENERAL_OPERATIONS]));
      });
    });

    it('lets the editor write those three screens and nothing else', () => {
      const roles = withRoles(['general_operations_editor']);
      expect(ALL.filter(feature => roles.canWrite(feature)))
        .toEqual(jasmine.arrayWithExactContents(GENERAL_OPERATIONS));
    });

    it('never lets the viewer write', () => {
      const roles = withRoles(['general_operations_viewer']);
      ALL.forEach(feature => expect(roles.canWrite(feature)).withContext(feature).toBeFalse());
    });

    it('shows both roles 홈, 이벤트, 단기 사역 and 주보 in the navigation', () => {
      ['general_operations_viewer', 'general_operations_editor'].forEach(role => {
        const routes = withRoles([role])
          .navGroups()
          .flatMap(group => group.items.map(item => item.route));
        expect(routes).withContext(role).toEqual(
          jasmine.arrayWithExactContents(['/', '/event-rsvps', '/serve/opportunities', '/bulletins']),
        );
      });
    });
  });

  describe('양육팀 (#214)', () => {
    const ALL = Object.keys(FEATURE_ACCESS) as FeatureId[];

    it('reads only 홈 and 양육, in any case', () => {
      ['training_viewer', 'TRAINING_EDITOR'].forEach(role => {
        const roles = withRoles([role]);
        expect(ALL.filter(feature => roles.canRead(feature)))
          .withContext(role)
          .toEqual(jasmine.arrayWithExactContents(['home', 'churchGroups']));
      });
    });

    it('lets the editor write 양육 and nothing else', () => {
      const roles = withRoles(['training_editor']);
      expect(ALL.filter(feature => roles.canWrite(feature))).toEqual(['churchGroups']);
    });

    it('never lets the viewer write', () => {
      const roles = withRoles(['training_viewer']);
      ALL.forEach(feature => expect(roles.canWrite(feature)).withContext(feature).toBeFalse());
    });

    it('shows both roles 홈 and 양육 in the navigation', () => {
      ['training_viewer', 'training_editor'].forEach(role => {
        const routes = withRoles([role])
          .navGroups()
          .flatMap(group => group.items.map(item => item.route));
        expect(routes).withContext(role).toEqual(jasmine.arrayWithExactContents(['/', '/church-groups']));
      });
    });

    it('hides the 청년-data blocks on 홈', () => {
      ['training_viewer', 'TRAINING_EDITOR'].forEach(role => {
        const roles = withRoles([role]);
        expect(roles.showsHomeBlock('groupAttendance')).withContext(role).toBeFalse();
        expect(roles.showsHomeBlock('overview')).withContext(role).toBeFalse();
        expect(roles.showsHomeBlock('recentActivity')).withContext(role).toBeFalse();
      });
    });

    it('keeps every block for a 양육팀 member who is also admin', () => {
      const roles = withRoles(['training_editor', 'ADMIN']);
      expect(roles.showsHomeBlock('overview')).toBeTrue();
      expect(roles.showsHomeBlock('recentActivity')).toBeTrue();
    });
  });

  describe('단기 사역 (#293)', () => {
    it('opens 단기 사역 to admin and pastor only, in the navigation too', () => {
      ['admin', 'PASTOR'].forEach(role => {
        const roles = withRoles([role]);
        expect(roles.canRead('serveOpportunities')).withContext(role).toBeTrue();
        expect(roles.canWrite('serveOpportunities')).withContext(role).toBeTrue();
        const routes = roles.navGroups().flatMap(group => group.items.map(item => item.route));
        expect(routes).withContext(role).toContain('/serve/opportunities');
      });
    });

    it('keeps 단기 사역 closed to unrelated roles', () => {
      [
        'note_taker',
        'group_leader', 'newcomer_editor', 'training_editor', 'member',
      ].forEach(role => {
        const roles = withRoles([role]);
        expect(roles.canRead('serveOpportunities')).withContext(role).toBeFalse();
        expect(roles.canWrite('serveOpportunities')).withContext(role).toBeFalse();
      });
    });
  });

  describe('canWrite', () => {
    const ALL = Object.keys(FEATURE_ACCESS) as FeatureId[];

    it('lets admin and pastor write every screen', () => {
      ['ADMIN', 'pastor'].forEach(role => {
        const roles = withRoles([role]);
        ALL.forEach(feature => expect(roles.canWrite(feature)).withContext(feature).toBeTrue());
      });
    });

    it('lets only the 새가족 editor write 새가족', () => {
      expect(withRoles(['NEWCOMER_EDITOR']).canWrite('newcomers')).toBeTrue();
      expect(withRoles(['NEWCOMER_VIEWER']).canWrite('newcomers')).toBeFalse();
    });

    it('never lets a 순장 write, not even 순', () => {
      const roles = withRoles(['group_leader']);
      ALL.forEach(feature => expect(roles.canWrite(feature)).withContext(feature).toBeFalse());
    });

    it('keeps every write role a read role', () => {
      ALL.forEach(feature => {
        const { read, write } = FEATURE_ACCESS[feature];
        write.forEach(role =>
          expect(read === 'all' || read.includes(role)).withContext(`${feature}: ${role}`).toBeTrue(),
        );
      });
    });
  });

  describe('hasWebAccess', () => {
    it('admits admin, pastor, note_taker, 순장 and the 새가족 roles', () => {
      ['ADMIN', 'pastor', 'note_taker', 'group_leader', 'NEWCOMER_VIEWER'].forEach(role =>
        expect(withRoles([role]).hasWebAccess()).withContext(role).toBeTrue(),
      );
    });

    it('admits 총무 through its Home block alone, in any case (#211)', () => {
      ['general_operations_viewer', 'GENERAL_OPERATIONS_EDITOR'].forEach(role =>
        expect(withRoles([role]).hasWebAccess()).withContext(role).toBeTrue(),
      );
    });

    it('keeps out a member, an unknown ministry role and a user without roles', () => {
      [['member'], ['worship_viewer'], ['default-roles-hanmaum'], []].forEach(roles =>
        expect(withRoles(roles).hasWebAccess()).withContext(roles.join()).toBeFalse(),
      );
    });
  });

  describe('navGroups', () => {
    it('shows a member without web access no navigation at all', () => {
      expect(withRoles(['member']).navGroups()).toEqual([]);
    });

    it('shows a note_taker only 홈', () => {
      const routes = withRoles(['note_taker'])
        .navGroups()
        .flatMap(group => group.items.map(item => item.route));
      expect(routes).toEqual(
        jasmine.arrayWithExactContents(['/']),
      );
    });

    it('shows a 순장 홈, 순 and 공지사항', () => {
      const groups = withRoles(['group_leader']).navGroups();
      expect(groups.flatMap(group => group.items.map(item => item.route))).toEqual(['/', '/church-groups', '/announcements']);
      expect(groups.map(group => group.labelKey)).toEqual(['nav.groups.people', 'nav.groups.admin']);
    });

    it('shows 통계 to admin and pastor only', () => {
      const routesOf = (roles: string[]) =>
        withRoles(roles)
          .navGroups()
          .flatMap(group => group.items.map(item => item.route));
      expect(routesOf(['ADMIN'])).toContain('/analytics');
      expect(routesOf(['pastor'])).toContain('/analytics');
      expect(routesOf(['note_taker'])).not.toContain('/analytics');
    });

    it('renders every remaining item as a route the app declares', () => {
      const declared = declaredRoutes();
      const routes = withRoles(['ADMIN'])
        .navGroups()
        .flatMap(group => group.items.map(item => item.route));
      expect(routes.length).toBeGreaterThan(0);
      routes.forEach(route => expect(declared).toContain(route));
    });

    it('keeps a group only while it has a visible item', () => {
      const labels = withRoles(['ADMIN']).navGroups().map(group => group.labelKey);
      expect(labels).toEqual(NAV_GROUPS.map(group => group.labelKey));
      expect(withRoles(['ADMIN']).navGroups().every(group => group.items.length > 0)).toBeTrue();
    });
  });

  describe('homeBlocks', () => {
    it('shows only Guide Home to a Guide-only reader or editor and preserves additional role blocks', () => {
      for (const role of ['GUIDE_VIEWER', 'guide_editor']) expect([...withRoles([role]).homeBlocks()]).toEqual(['guide']);
      const newcomer = withRoles(['GUIDE_VIEWER', 'NEWCOMER_EDITOR']);
      expect([...newcomer.homeBlocks()]).toEqual(jasmine.arrayWithExactContents(['guide', 'quickRecords']));
      const leader = withRoles(['GUIDE_EDITOR', 'GROUP_LEADER']);
      expect(leader.showsHomeBlock('guide')).toBeTrue(); expect(leader.showsHomeBlock('sundayCheckins')).toBeTrue();
    });

    it('gives an admin every block the matrix grants 관리자', () => {
      const blocks = withRoles(['ADMIN']).homeBlocks();
      expect(blocks.has('pendingApprovals')).toBeTrue();
      expect(blocks.has('awaitingRsvps')).toBeTrue();
      expect(blocks.has('groupAttendance')).toBeTrue();
      expect(blocks.has('overview')).toBeTrue();
      expect(blocks.has('recentActivity')).toBeTrue();
      expect(blocks.has('upcomingEvents')).toBeTrue();
    });

    it('hides 승인 대기 from a user who is neither 관리자 nor 목사님', () => {
      expect(withRoles(['USER']).showsHomeBlock('pendingApprovals')).toBeFalse();
    });

    it('still shows the three ungated blocks to a plain user', () => {
      const roles = withRoles(['USER']);
      expect(roles.showsHomeBlock('awaitingRsvps')).toBeTrue();
      expect(roles.showsHomeBlock('upcomingEvents')).toBeTrue();
      expect(roles.showsHomeBlock('groupAttendance')).toBeTrue();
    });

    it('drops blocks no endpoint backs yet, for every role', () => {
      ['ADMIN', 'PASTOR', 'USER'].forEach(role => {
        const roles = withRoles([role]);
        expect(roles.showsHomeBlock('statistics')).toBeFalse();
      });
    });

    it('shows 장기결석자 to admin and pastor only, in any case (#277)', () => {
      ['ADMIN', 'admin', 'PASTOR', 'pastor'].forEach(role => {
        expect(withRoles([role]).showsHomeBlock('longAbsent')).withContext(role).toBeTrue();
      });
      expect(withRoles(['pastor', 'guide_viewer']).showsHomeBlock('longAbsent')).toBeTrue();
      [
        'USER', 'member', 'leader', 'group_leader', 'note_taker', 'general_operations_editor',
        'training_editor', 'newcomer_editor', 'guide_editor',
      ].forEach(role => {
        expect(withRoles([role]).showsHomeBlock('longAbsent')).withContext(role).toBeFalse();
      });
    });

    it('keeps analytics, both tabs, to admin and pastor (#277)', () => {
      ['ADMIN', 'pastor'].forEach(role => {
        expect(withRoles([role]).canRead('analytics')).withContext(role).toBeTrue();
        expect(withRoles([role]).canWrite('analytics')).withContext(role).toBeTrue();
      });
      ['USER', 'group_leader', 'note_taker', 'general_operations_editor', 'guide_editor'].forEach(role => {
        expect(withRoles([role]).canRead('analytics')).withContext(role).toBeFalse();
      });
    });

    it('hides 순별 참석 and 최근 활동 from a note_taker, in any case (#207)', () => {
      ['note_taker', 'NOTE_TAKER'].forEach(role => {
        const roles = withRoles([role]);
        expect(roles.showsHomeBlock('groupAttendance')).toBeFalse();
        expect(roles.showsHomeBlock('recentActivity')).toBeFalse();
        expect(roles.showsHomeBlock('overview')).toBeTrue();
        expect(roles.showsHomeBlock('upcomingEvents')).toBeTrue();
      });
    });

    it('keeps every block for a note_taker who is also admin or pastor (#207)', () => {
      ['ADMIN', 'pastor'].forEach(superRole => {
        const roles = withRoles(['note_taker', superRole]);
        expect(roles.showsHomeBlock('groupAttendance')).toBeTrue();
        expect(roles.showsHomeBlock('recentActivity')).toBeTrue();
      });
    });

    it('gives 총무 only 응답 대기, 일요일 순별 참석 현황 and 순별 체크인 (#211, #206)', () => {
      ['general_operations_viewer', 'GENERAL_OPERATIONS_EDITOR'].forEach(role => {
        const blocks = withRoles([role]).homeBlocks();
        expect([...blocks]).withContext(role).toEqual(
          jasmine.arrayWithExactContents(['awaitingRsvps', 'sundayGroupCounts', 'sundayCheckins']),
        );
      });
    });

    it('shows 일요일 순별 참석 현황 to admin and pastor but not to a 순장 or note_taker (#211)', () => {
      expect(withRoles(['ADMIN']).showsHomeBlock('sundayGroupCounts')).toBeTrue();
      expect(withRoles(['pastor']).showsHomeBlock('sundayGroupCounts')).toBeTrue();
      expect(withRoles(['group_leader']).showsHomeBlock('sundayGroupCounts')).toBeFalse();
      expect(withRoles(['note_taker']).showsHomeBlock('sundayGroupCounts')).toBeFalse();
    });

    it('shows 이번 주 순별 체크인 to 순장, 총무, admin and pastor only (#206)', () => {
      ['group_leader', 'leader', 'general_operations_viewer', 'ADMIN', 'pastor'].forEach(role =>
        expect(withRoles([role]).showsHomeBlock('sundayCheckins')).withContext(role).toBeTrue(),
      );
      ['NEWCOMER_VIEWER', 'NEWCOMER_EDITOR', 'note_taker', 'member'].forEach(role =>
        expect(withRoles([role]).showsHomeBlock('sundayCheckins')).withContext(role).toBeFalse(),
      );
    });

    it('keeps every block for a 총무 who is also admin (#211)', () => {
      const roles = withRoles(['general_operations_viewer', 'ADMIN']);
      expect(roles.showsHomeBlock('overview')).toBeTrue();
      expect(roles.showsHomeBlock('recentActivity')).toBeTrue();
      expect(roles.showsHomeBlock('sundayGroupCounts')).toBeTrue();
    });

    it('gives the 새가족 roles only 빠른 기록 (#202)', () => {
      ['newcomer_viewer', 'NEWCOMER_EDITOR'].forEach(role => {
        const blocks = withRoles([role]).homeBlocks();
        expect([...blocks]).withContext(role).toEqual(['quickRecords']);
      });
    });

    it('shows 빠른 기록 to admin and pastor but not to a 순장 or 총무 (#202)', () => {
      expect(withRoles(['ADMIN']).showsHomeBlock('quickRecords')).toBeTrue();
      expect(withRoles(['pastor']).showsHomeBlock('quickRecords')).toBeTrue();
      expect(withRoles(['group_leader']).showsHomeBlock('quickRecords')).toBeFalse();
      expect(withRoles(['general_operations_viewer']).showsHomeBlock('quickRecords')).toBeFalse();
    });

    it('keeps every block for a 새가족 role who is also admin (#202)', () => {
      const roles = withRoles(['newcomer_editor', 'ADMIN']);
      expect(roles.showsHomeBlock('overview')).toBeTrue();
      expect(roles.showsHomeBlock('awaitingRsvps')).toBeTrue();
      expect(roles.showsHomeBlock('quickRecords')).toBeTrue();
    });

    it('covers every registry entry — no block decides its own visibility', () => {
      const roles = withRoles(['ADMIN']);
      HOME_BLOCKS.forEach(block =>
        expect(roles.showsHomeBlock(block.id)).toBe(!block.pending),
      );
    });
  });

  describe('homeBlockScope', () => {
    it('scopes an admin to the whole church', () => {
      expect(withRoles(['ADMIN']).homeBlockScope('groupAttendance')).toBe('all');
    });

    it('scopes a 순장 to their own 순', () => {
      expect(withRoles(['LEADER']).homeBlockScope('overview')).toBe('own-group');
    });

    it('leaves an ungated block unscoped', () => {
      expect(withRoles(['LEADER']).homeBlockScope('upcomingEvents')).toBe('all');
    });
  });
});
