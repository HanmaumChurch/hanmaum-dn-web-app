import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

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
    return this.api.get<ServeOpportunitySummary[]>('/v1/serve/opportunities/admin').pipe(
      map(items => items.filter(item => !item.cancelled)),
    );
  }

  getHistory(): Observable<ServeOpportunitySummary[]> {
    return this.api.get<ServeOpportunitySummary[]>('/v1/serve/opportunities/admin').pipe(
      map(items => items.filter(item => item.cancelled)),
    );
  }

  updateOpportunity(publicId: string, request: CreateServeOpportunityRequest): Observable<ServeOpportunityDetail> {
    return this.api.put<ServeOpportunityDetail>(`/v1/serve/opportunities/admin/${publicId}`, request);
  }

  cancelOpportunity(publicId: string): Observable<ServeOpportunityDetail> {
    return this.api.put<ServeOpportunityDetail>(`/v1/serve/opportunities/admin/${publicId}/cancellation`, null);
  }

  getOpportunity(publicId: string): Observable<ServeOpportunityDetail> {
    return this.api.get<ServeOpportunityDetail>(`/v1/serve/opportunities/admin/${publicId}`);
  }

  getRegistrations(publicId: string): Observable<ServeRegistration[]> {
    return this.api.get<ServeRegistration[]>(`/v1/serve/opportunities/admin/${publicId}/registrations`);
  }

  removeRegistration(publicId: string, memberPublicId: string): Observable<void> {
    return this.api.delete(`/v1/serve/opportunities/admin/${publicId}/registrations/${memberPublicId}`);
  }

  createOpportunity(req: CreateServeOpportunityRequest): Observable<ServeOpportunityDetail> {
    return this.api.post<ServeOpportunityDetail>('/v1/serve/opportunities', req);
  }
}
