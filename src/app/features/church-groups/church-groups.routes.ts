import { RedirectFunction, Routes } from '@angular/router';
import { featureGuard } from '../../core/guards/feature.guard';
import { ChurchGroupsListComponent } from './church-groups-list/church-groups-list.component';

/** Old full-page record URLs open the same 양육 page with the form under the table. */
const openRecordUnderTable: RedirectFunction = ({ params, queryParams }) => {
  const record = encodeURIComponent(params['publicId'] ?? '');
  const stage = queryParams['stage'];
  return stage
    ? `/church-groups?record=${record}&stage=${encodeURIComponent(String(stage))}`
    : `/church-groups?record=${record}`;
};

export const CHURCH_GROUPS_ROUTES: Routes = [
  { path: '', component: ChurchGroupsListComponent, canActivate: [featureGuard('churchGroups')] },
  { path: 'members/:publicId', redirectTo: openRecordUnderTable },
];
