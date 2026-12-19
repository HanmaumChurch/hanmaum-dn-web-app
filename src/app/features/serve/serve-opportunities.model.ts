import { BadgeVariant } from '../../core/ui/variant-tokens';

/** hanmaum-dn-ops `openapi.yaml`, ServeOpportunity* schemas (server#457). */
export const SERVE_CATEGORIES = ['CLEANING', 'WORSHIP', 'SERVICE', 'OTHER'] as const;
export type ServeCategory = (typeof SERVE_CATEGORIES)[number];

export const SERVE_ELIGIBILITIES = ['OPEN_TO_ALL', 'QUALIFICATION_REQUIRED'] as const;
export type ServeEligibility = (typeof SERVE_ELIGIBILITIES)[number];

export interface ServeOpportunitySummary {
  publicId: string;
  title: string;
  category: ServeCategory;
  /** ISO date-time with offset. */
  startsAt: string;
  location: string;
  capacity: number;
  eligibility: ServeEligibility;
  registrationCount: number;
  registered: boolean;
  cancelled?: boolean;
}

export interface ServeOpportunityDetail extends ServeOpportunitySummary {
  contactPerson: string;
  qualificationText: string | null;
  description: string | null;
  hasStarted: boolean;
}

/** Ops #100, ServeRegistrationResponse, in server registration order. */
export interface ServeRegistration {
  memberPublicId: string;
  name: string;
  registeredAt: string;
}

export interface CreateServeOpportunityRequest {
  title: string;
  category: ServeCategory;
  startsAt: string;
  location: string;
  contactPerson: string;
  capacity: number;
  eligibility: ServeEligibility;
  qualificationText: string | null;
  description: string | null;
}

/** Limits from the API contract, counted in Unicode codepoints. */
export const SERVE_LIMITS = {
  title: 100,
  location: 200,
  contactPerson: 200,
  qualificationText: 500,
  description: 2000,
  capacityMax: 2_147_483_647,
} as const;

/** Figma: 누구나 is `active`, 자격 필요 is `pending`. */
export const SERVE_ELIGIBILITY_BADGE: Readonly<Record<ServeEligibility, BadgeVariant>> = {
  OPEN_TO_ALL: 'active',
  QUALIFICATION_REQUIRED: 'pending',
};

/** Length in codepoints, so an emoji counts once — as the server counts it. */
export function codepointLength(value: string): number {
  return [...value].length;
}

/** Next date first. */
export function sortByStart(items: readonly ServeOpportunitySummary[]): ServeOpportunitySummary[] {
  return [...items].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
