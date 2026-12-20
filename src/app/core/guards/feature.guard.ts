import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FeatureId } from '../navigation/feature-access';
import { RoleService } from '../services/role.service';

/**
 * Blocks a direct URL to a screen the role matrix does not grant, and sends the
 * user to the 403 page (Figma 745:41755) instead of an empty or broken screen.
 * Creation and editing require their own grants in addition to read access.
 */
export function featureGuard(feature: FeatureId, mode: 'read' | 'write' | 'create' = 'read'): CanActivateFn {
  return () => {
    const roles = inject(RoleService);
    const granted = mode === 'create' ? roles.canCreate(feature)
      : mode === 'write' ? roles.canWrite(feature)
      : roles.canRead(feature);
    return granted || inject(Router).createUrlTree(['/forbidden']);
  };
}

/**
 * 양육 기록: admin, pastor, and training_editor. A training_viewer may open the
 * table and is sent to /forbidden if a route uses this guard for the record.
 */
export function trainingRecordGuard(): CanActivateFn {
  return () => inject(RoleService).canWrite('churchGroups') || inject(Router).createUrlTree(['/forbidden']);
}
