import { Routes } from '@angular/router';
import { featureGuard } from '../../core/guards/feature.guard';

export const SERVE_OPPORTUNITIES_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [featureGuard('serveOpportunities')],
    loadComponent: () =>
      import('./serve-opportunities-list/serve-opportunities-list.component').then(
        m => m.ServeOpportunitiesListComponent,
      ),
  },
  {
    path: ':publicId',
    canActivate: [featureGuard('serveOpportunities')],
    loadComponent: () =>
      import('./serve-opportunity-detail/serve-opportunity-detail.component').then(
        m => m.ServeOpportunityDetailComponent,
      ),
  },
];
