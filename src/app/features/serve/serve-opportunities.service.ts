import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiService } from '../../core/services/api.service';
import {
  CreateServeOpportunityRequest,
  ServeOpportunityDetail,
  ServeOpportunitySummary,
  ServeRegistration,
} from './serve-opportunities.model';

@Injectable({ providedIn: 'root' })
export class ServeOpportunitiesService {
  private readonly api = inject(ApiService);

  getOpportunities(): Observable<ServeOpportunitySummary[]> {
    return this.api.get<ServeOpportunitySummary[]>('/v1/serve/opportunities');
  }

  getOpportunity(publicId: string): Observable<ServeOpportunityDetail> {
    return this.api.get<ServeOpportunityDetail>(`/v1/serve/opportunities/${publicId}`);
  }

  getRegistrations(publicId: string): Observable<ServeRegistration[]> {
    return this.api.get<ServeRegistration[]>(`/v1/serve/opportunities/admin/${publicId}/registrations`);
  }

  createOpportunity(req: CreateServeOpportunityRequest): Observable<ServeOpportunityDetail> {
    return this.api.post<ServeOpportunityDetail>('/v1/serve/opportunities', req);
  }
}
