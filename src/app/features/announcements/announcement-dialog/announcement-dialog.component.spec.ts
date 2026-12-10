import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { AnnouncementDto } from '../announcements.model';
import { AnnouncementsService } from '../announcements.service';
import { AnnouncementDialogComponent } from './announcement-dialog.component';

const EXISTING: AnnouncementDto = {
  id: 'a1', title: '수련회 안내', body: '여름 수련회', category: 'EVENT',
  startAt: '2026-09-01T00:00:00+09:00', endAt: null,
  imageUrl: 'https://img/1.png', location: '본당', isPinned: true,
  contact: '교회 사무실', tags: ['수련회', '청년부'],
};

describe('AnnouncementDialogComponent', () => {
  let service: jasmine.SpyObj<AnnouncementsService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<AnnouncementsService>('AnnouncementsService', ['createAnnouncement', 'updateAnnouncement']);
    service.createAnnouncement.and.returnValue(of(EXISTING));
    service.updateAnnouncement.and.returnValue(of(EXISTING));
    TestBed.configureTestingModule({
      imports: [AnnouncementDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateService({ fallbackLang: 'ko' }),
        { provide: AnnouncementsService, useValue: service },
      ],
    });
  });

  function render(announcement: AnnouncementDto | null = null) {
    const fixture = TestBed.createComponent(AnnouncementDialogComponent);
    fixture.componentRef.setInput('announcement', announcement);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    return fixture;
  }

  it('does not submit an empty form', () => {
    const c = render().componentInstance;
    c.submit();
    expect(service.createAnnouncement).not.toHaveBeenCalled();
    expect(c.hasError('title')).toBeTrue();
    expect(c.hasError('startAt')).toBeTrue();
  });

  it('creates with whole days: 시작일 from 00:00, 종료일 until 23:59', () => {
    const c = render().componentInstance;
    c.form.setValue({
      title: ' 공지 ', body: '내용', category: 'MINISTRY', isPinned: true,
      location: ' 비전홀 ', contact: ' 담당자 0123 ', tags: ' 태그 1 \n\n태그 2 ',
      startAt: new Date(2026, 8, 1, 15), endAt: new Date(2026, 8, 3, 9),
    });
    c.submit();
    const req = service.createAnnouncement.calls.mostRecent().args[0];
    expect(req.title).toBe('공지');
    expect(req.category).toBe('MINISTRY');
    expect(req.location).toBe('비전홀');
    expect(req.contact).toBe('담당자 0123');
    expect(req.tags).toEqual(['태그 1', '태그 2']);
    expect(req.isPinned).toBeTrue();
    expect(new Date(req.startAt).getHours()).toBe(0);
    expect(new Date(req.endAt!).getHours()).toBe(23);
  });

  it('keeps the category selected from the dropdown when opening an existing announcement', async () => {
    const fixture = render();
    fixture.componentRef.setInput('announcement', EXISTING);
    fixture.detectChanges();
    await fixture.whenStable();

    const select = fixture.nativeElement.querySelector('[role="combobox"]') as HTMLElement;
    select.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const options = document.querySelectorAll<HTMLElement>('[role="option"]');
    expect(options.length).toBe(3);
    options[1].click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.form.controls.category.value).toBe('MINISTRY');
    expect(select.textContent).toContain('announcements.category.MINISTRY');
    fixture.componentInstance.submit();
    expect(service.updateAnnouncement).toHaveBeenCalledWith('a1', jasmine.objectContaining({ category: 'MINISTRY' }));
  });

  it('rejects a 종료일 before the 시작일', () => {
    const c = render().componentInstance;
    c.form.patchValue({ title: 't', body: 'b', startAt: new Date(2026, 8, 5), endAt: new Date(2026, 8, 4) });
    expect(c.endBeforeStart()).toBeTrue();
    c.submit();
    expect(service.createAnnouncement).not.toHaveBeenCalled();
  });

  it('fills the form for 수정 and keeps imageUrl and an untouched 장소 on update', () => {
    const fixture = render(EXISTING);
    const c = fixture.componentInstance;
    expect(c.form.value.title).toBe('수련회 안내');
    expect(c.form.value.isPinned).toBeTrue();
    expect(c.form.value.location).toBe('본당');
    expect(c.form.value.contact).toBe('교회 사무실');
    expect(c.form.value.tags).toBe('수련회\n청년부');
    c.form.patchValue({ contact: '', tags: '' });
    c.submit();
    expect(service.updateAnnouncement).toHaveBeenCalledWith('a1', jasmine.objectContaining({
      imageUrl: 'https://img/1.png', location: '본당', endAt: null, contact: '', tags: [],
    }));
  });

  it('renders the optional 장소 field right before 문의, limited to 255 characters', () => {
    render();
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('[data-testid="announcement-form"] input'))
      .map(input => input.id);
    expect(inputs.indexOf('announcement-location')).toBe(inputs.indexOf('announcement-contact') - 1);
    const location = document.querySelector<HTMLInputElement>('#announcement-location')!;
    expect(location.maxLength).toBe(255);
    expect(location.required).toBeFalse();
  });

  it('sends a blank 장소 as null when creating and when clearing it', () => {
    const created = render().componentInstance;
    created.form.patchValue({ title: 't', body: 'b', startAt: new Date(2026, 8, 1) });
    created.submit();
    expect(service.createAnnouncement.calls.mostRecent().args[0].location).toBeNull();

    const edited = render(EXISTING).componentInstance;
    edited.form.patchValue({ location: '   ' });
    edited.submit();
    expect(service.updateAnnouncement.calls.mostRecent().args[1].location).toBeNull();
  });

  it('sends a changed 장소 trimmed, and keeps the input when saving fails', () => {
    service.updateAnnouncement.and.returnValue(throwError(() => new Error('500')));
    const c = render(EXISTING).componentInstance;
    c.form.patchValue({ location: ' 비전홀 ' });
    c.submit();
    expect(service.updateAnnouncement.calls.mostRecent().args[1].location).toBe('비전홀');
    expect(c.visible()).toBeTrue();
    expect(c.form.value.location).toBe(' 비전홀 ');
  });

  it('emits saved and closes on success, failed on error', () => {
    const fixture = render(EXISTING);
    const c = fixture.componentInstance;
    const saved = jasmine.createSpy('saved');
    const failed = jasmine.createSpy('failed');
    c.saved.subscribe(saved);
    c.failed.subscribe(failed);

    c.submit();
    expect(saved).toHaveBeenCalledWith(EXISTING);
    expect(c.visible()).toBeFalse();

    service.updateAnnouncement.and.returnValue(throwError(() => new Error('500')));
    c.submit();
    expect(failed).toHaveBeenCalled();
    expect(c.saving()).toBeFalse();
  });
});
