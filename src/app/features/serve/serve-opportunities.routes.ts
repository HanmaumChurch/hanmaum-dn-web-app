import { Routes } from '@angular/router';
import { featureGuard } from '../../core/guards/feature.guard';

export const SERVE_OPPORTUNITIES_ROUTES: Routes = [
  {
    path: '',
    canActivate: [featureGuard('serveOpportunities')],
    loadComponent: () =>
      import('./serve-opportunities-list/serve-opportunities-list.component').then(
        m => m.ServeOpportunitiesListComponent,
      ),
  },
];
