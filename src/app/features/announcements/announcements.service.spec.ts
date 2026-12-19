import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementRequest } from './announcements.model';

describe('AnnouncementsService image requests', () => {
  let service: AnnouncementsService;
  let http: HttpTestingController;
  const fields: CreateAnnouncementRequest = {
    title: 'Poster', body: 'Sunday', category: 'NOTICE', startAt: '2026-12-15T00:00:00Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AnnouncementsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  for (const id of [undefined, 'a1']) {
    it(`sends multipart ${id ? 'PUT with the existing ID' : 'POST with the request ID'}`, async () => {
      const image = new File(['image'], 'poster.png', { type: 'image/png' });
      const received = jasmine.createSpy('received');
      service.saveWithImage(id, 'request-id', fields, image).subscribe(received);
      const req = http.expectOne(id ? '/api/v1/announcements/a1/with-image' : '/api/v1/announcements/with-image/request-id');
      expect(req.request.method).toBe(id ? 'PUT' : 'POST');
      const data = req.request.body as FormData;
      expect(data instanceof FormData).toBeTrue();
      expect(data.get('image')).toBe(image);
      const announcement = data.get('announcement') as Blob;
      expect(announcement.type).toBe('application/json');
      expect(JSON.parse(await announcement.text())).toEqual(fields);
      req.flush({ success: true, data: { id: 'a1', ...fields } });
      expect(received).toHaveBeenCalledWith({ id: 'a1', ...fields });
    });
  }
});
