import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { TabPermissionsService } from '../services/tab-permissions.service';

/** Resolve server grants before the shell checks web access, including on deep links. */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const permissions = inject(TabPermissionsService);
  if (!await auth.ensureLogin()) return false;
  await permissions.load();
  return true;
};
