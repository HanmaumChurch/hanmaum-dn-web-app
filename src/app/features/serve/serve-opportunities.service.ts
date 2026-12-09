import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiService } from '../../core/services/api.service';
import {
  CreateServeOpportunityRequest,
  ServeOpportunityDetail,
  ServeOpportunitySummary,
} from './serve-opportunities.model';

@Injectable({ providedIn: 'root' })
export class ServeOpportunitiesService {
  private readonly api = inject(ApiService);

  getOpportunities(): Observable<ServeOpportunitySummary[]> {
    return this.api.get<ServeOpportunitySummary[]>('/v1/serve/opportunities');
  }

  createOpportunity(req: CreateServeOpportunityRequest): Observable<ServeOpportunityDetail> {
    return this.api.post<ServeOpportunityDetail>('/v1/serve/opportunities', req);
  }
}
