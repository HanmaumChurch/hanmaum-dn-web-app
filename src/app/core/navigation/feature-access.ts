export type FeatureId =
  | 'guide'
  | 'home'
  | 'members'
  | 'newcomers'
  | 'churchGroups'
  | 'attendance'
  | 'eventRsvps'
  | 'ministry'
  | 'serveOpportunities'
  | 'announcements'
  | 'archive'
  | 'analytics'
  | 'bulletin';

/** Realm roles that read and write every screen. */
export const SUPER_ROLES: readonly string[] = ['admin', 'pastor'];

const LEADER_ROLES = ['group_leader', 'leader'] as const;

export const DASHBOARD_TABS = [
  'announcements', 'ministry', 'eventRsvps', 'serveOpportunities', 'bulletin', 'attendance', 'analytics', 'archive',
] as const satisfies readonly FeatureId[];
export type DashboardTab = typeof DASHBOARD_TABS[number];
export type TabAction = 'READ' | 'CREATE' | 'UPDATE' | 'DELETE';

export function isDashboardTab(feature: FeatureId): feature is DashboardTab {
  return DASHBOARD_TABS.some(tab => tab === feature);
}

/** 양육팀 (#214): the viewer reads 양육, the editor also writes. */
const TRAINING_READ = ['training_viewer', 'training_editor'] as const;
const TRAINING_WRITE = ['training_editor'] as const;

/**
 * Extra roles per feature, on top of `SUPER_ROLES`. `read: 'all'` = every
 * authenticated user. A write role should also be a read role.
 */
export interface FeatureAccess {
  readonly read: 'all' | readonly string[];
  readonly write: readonly string[];
}

const NONE: FeatureAccess = { read: [], write: [] };

/** Only legacy screens retain local role rules. Dashboard tabs always require a server grant. */
export const FEATURE_ACCESS: Readonly<Record<FeatureId, FeatureAccess>> = {
  home: { read: 'all', write: [] },
  guide: { read: ['guide_viewer', 'guide_editor'], write: ['guide_editor'] },
  members: NONE,
  newcomers: { read: ['newcomer_viewer', 'newcomer_editor'], write: ['newcomer_editor'] },
  churchGroups: { read: [...LEADER_ROLES, ...TRAINING_READ], write: TRAINING_WRITE },
  ...Object.fromEntries(DASHBOARD_TABS.map(tab => [tab, NONE])) as Record<DashboardTab, FeatureAccess>,
};

/**
 * Who may permanently delete a member (#144). Narrower than the members write row:
 * the server allows `DELETE /v1/members/{publicId}/permanent` to ADMIN only.
 */
export const MEMBER_PURGE_ROLES: readonly string[] = ['admin'];
