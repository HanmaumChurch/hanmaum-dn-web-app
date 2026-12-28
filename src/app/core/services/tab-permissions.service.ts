import { inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, firstValueFrom, of, timeout } from 'rxjs';
import { NAV_GROUPS } from '../navigation/nav-config';
import { isDashboardTab } from '../navigation/feature-access';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { RoleService } from './role.service';

@Injectable({ providedIn: 'root' })
export class TabPermissionsService {
  private readonly api = inject(ApiService);
  private readonly roles = inject(RoleService);
  private readonly router = inject(Router);
  private latest?: Promise<void>;

  constructor() {
    inject(AuthService).tokenRefreshed.pipe(takeUntilDestroyed()).subscribe(() => {
      void this.load().then(() => {
        const path = this.router.url.split(/[?#]/)[0];
        const item = NAV_GROUPS.flatMap(group => group.items).find(({ route }) =>
          path === route || path.startsWith(route + '/'));
        if (!item || !isDashboardTab(item.feature)) return;
        const denied = !this.roles.canRead(item.feature)
          || (item.feature === 'ministry' && path.endsWith('/new') && !this.roles.canCreate('ministry'))
          || (item.feature === 'ministry' && path.endsWith('/edit') && !this.roles.canWrite('ministry'));
        if (denied) void this.router.navigateByUrl('/forbidden', { replaceUrl: true });
      });
    });
  }

  load(): Promise<void> {
    // A permission request can itself trigger a token refresh. Only the newest response may grant access.
    const request: Promise<void> = firstValueFrom(
      this.api.get<unknown>('/v1/members/me/permissions').pipe(timeout(10000), catchError(() => of(null))),
    ).then(data => {
      if (request !== this.latest) return this.latest;
      this.roles.setPermissions(data);
      return undefined;
    });
    this.latest = request;
    return request;
  }
}
