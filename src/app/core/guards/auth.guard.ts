import { CanActivateFn } from '@angular/router';
import { inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { ApiService } from '../services/api.service';
import { RoleService } from '../services/role.service';
import { AuthService } from '../services/auth.service';

/**
 * Lets a logged-in user through. A session started on a public page (#42)
 * has no login yet; navigating inward starts it here.
 */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const roles = inject(RoleService);
  const api = inject(ApiService);
  if (!await auth.ensureLogin()) return false;

  // Resolve membership before the shell checks web access, including on deep links.
  roles.activeMinistryMember.set(false);
  if (!roles.hasFullAccess()) {
    try {
      const profile = await firstValueFrom(
        api.get<{ activeMinistries?: string[] }>('/v1/members/me').pipe(timeout(10000)),
      );
      roles.activeMinistryMember.set(Array.isArray(profile.activeMinistries) && profile.activeMinistries.length > 0);
    } catch {
      // A missing profile must never grant membership or suppress independent realm roles.
    }
  }
  return true;
};
