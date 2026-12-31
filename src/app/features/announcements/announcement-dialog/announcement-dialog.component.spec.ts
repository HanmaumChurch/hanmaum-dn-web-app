import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';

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
    service = jasmine.createSpyObj<AnnouncementsService>('AnnouncementsService', ['createAnnouncement', 'updateAnnouncement', 'saveWithImage']);
    service.createAnnouncement.and.returnValue(of(EXISTING));
    service.updateAnnouncement.and.returnValue(of(EXISTING));
    service.saveWithImage.and.returnValue(of(EXISTING));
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

  it('submits the release note category without requiring a tag', () => {
    const c = render().componentInstance;
    expect(c.form.value.category).toBe('NOTICE');
    c.form.patchValue({ title: '1.0', body: 'Update', category: 'RELEASE_NOTE', startAt: new Date(2026, 8, 1) });
    c.submit();
    expect(service.createAnnouncement.calls.mostRecent().args[0].category).toBe('RELEASE_NOTE');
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
    expect(options.length).toBe(4);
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

  function picker(file: File): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'file';
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    return input;
  }

  function imageFile(): File { return new File(['image'], 'poster.png', { type: 'image/png' }); }

  for (const [reason, file] of [
    ['format', new File(['text'], 'text.txt', { type: 'text/plain' })],
    ['size', new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })],
  ] as const) {
    it(`rejects ${reason} and releases a superseded decoding operation`, async () => {
      let finish!: () => void;
      spyOn(HTMLImageElement.prototype, 'decode').and.returnValue(new Promise<void>(resolve => { finish = resolve; }));
      const c = render(EXISTING).componentInstance;
      const pending = c.chooseImage(picker(imageFile()));
      expect(c.checking()).toBeTrue();
      await c.chooseImage(picker(file));
      expect(c.imageError()).toBe(reason);
      expect(c.checking()).toBeFalse();
      finish();
      await pending;
      expect(c.preview()).toBe(EXISTING.imageUrl!);
      expect(c.imageError()).toBe(reason);
      c.submit();
      expect(service.updateAnnouncement).toHaveBeenCalled();
    });
  }

  it('rejects undecodable images without losing the text or existing preview', async () => {
    spyOn(HTMLImageElement.prototype, 'decode').and.returnValue(Promise.reject(new Error('decode')));
    const c = render(EXISTING).componentInstance;
    await c.chooseImage(picker(imageFile()));
    expect(c.imageError()).toBe('invalid');
    expect(c.checking()).toBeFalse();
    expect(c.form.value.title).toBe(EXISTING.title);
    expect(c.preview()).toBe(EXISTING.imageUrl!);
  });

  for (const announcement of [null, EXISTING]) {
    it(`saves a selected image in ${announcement ? 'edit' : 'create'} mode`, async () => {
      spyOn(HTMLImageElement.prototype, 'decode').and.returnValue(Promise.resolve());
      const c = render(announcement).componentInstance;
      c.form.patchValue({ title: 'Poster', body: 'Sunday', startAt: new Date(2026, 8, 1) });
      const file = imageFile();
      await c.chooseImage(picker(file));
      expect(c.preview()).toMatch(/^blob:/);
      c.submit();
      expect(service.saveWithImage).toHaveBeenCalledWith(announcement?.id, jasmine.any(String),
        jasmine.objectContaining({ title: 'Poster' }), file);
      expect(service.createAnnouncement).not.toHaveBeenCalled();
      expect(service.updateAnnouncement).not.toHaveBeenCalled();
    });
  }

  for (const [status, reason] of [[413, 'size'], [400, 'validation'], [415, 'format'], [503, 'uncertain'], [0, 'uncertain']] as const) {
    it(`keeps the image and request ID on HTTP ${status} for a retry`, async () => {
      spyOn(HTMLImageElement.prototype, 'decode').and.returnValue(Promise.resolve());
      service.saveWithImage.and.returnValue(throwError(() => ({ status })));
      const c = render().componentInstance;
      c.form.patchValue({ title: 'Poster', body: 'Sunday', startAt: new Date(2026, 8, 1) });
      await c.chooseImage(picker(imageFile()));
      const preview = c.preview();
      c.submit();
      expect(c.imageError()).toBe(reason);
      expect(c.visible()).toBeTrue();
      expect(c.saving()).toBeFalse();
      expect(c.preview()).toBe(preview);
      expect(c.form.value.title).toBe('Poster');
      if (reason === 'uncertain') {
        expect(c.form.disabled).toBeTrue();
        c.removeImage();
        await c.chooseImage(picker(imageFile()));
        expect(c.preview()).toBe(preview);
      } else {
        expect(c.form.enabled).toBeTrue();
      }
      c.submit();
      expect(service.createAnnouncement).not.toHaveBeenCalled();
      const calls = service.saveWithImage.calls.allArgs();
      expect(calls).toHaveSize(2);
      expect(calls[0][1]).toMatch(/^[0-9a-f-]{36}$/);
      expect(calls[1][1]).toBe(calls[0][1]);
      expect(calls[1][3]).toBe(calls[0][3]);
      expect(calls[1][2]).toEqual(calls[0][2]);
      if (reason !== 'uncertain') {
        c.removeImage();
        expect(c.preview()).toBeNull();
      }
    });
  }

  it('restores an uncertain creation after closing and editing another record, then clears it on confirmation', async () => {
    spyOn(HTMLImageElement.prototype, 'decode').and.returnValue(Promise.resolve());
    const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
    service.saveWithImage.and.returnValue(throwError(() => ({ status: 0 })));
    const fixture = render();
    const c = fixture.componentInstance;
    c.form.patchValue({ title: 'Original', body: 'Snapshot', startAt: new Date(2026, 8, 1) });
    await c.chooseImage(picker(imageFile()));
    c.submit();
    const original = service.saveWithImage.calls.mostRecent().args;
    const preview = c.preview();
    c.close();
    fixture.detectChanges();
    expect(revoke).toHaveBeenCalledWith(preview!);
    fixture.componentRef.setInput('announcement', EXISTING);
    c.visible.set(true);
    fixture.detectChanges();
    expect(c.form.enabled).toBeTrue();
    c.form.patchValue({ title: 'Edited separately' });
    c.submit();
    expect(service.updateAnnouncement).toHaveBeenCalled();
    fixture.detectChanges();
    fixture.componentRef.setInput('announcement', null);
    c.visible.set(true);
    fixture.detectChanges();
    expect(c.form.getRawValue().title).toBe('Original');
    expect(c.form.disabled).toBeTrue();
    expect(c.retryOnly()).toBeTrue();
    expect(c.preview()).toMatch(/^blob:/);
    expect(c.preview()).not.toBe(preview);
    // Even a later explicit rejection cannot disprove the first uncertain result.
    service.saveWithImage.and.returnValue(throwError(() => ({ status: 413 })));
    c.submit();
    expect(c.retryOnly()).toBeTrue();
    expect(c.imageError()).toBe('uncertain');
    service.saveWithImage.and.returnValue(of(EXISTING));
    c.submit();
    expect(service.saveWithImage.calls.mostRecent().args).toEqual(original);
    fixture.detectChanges();
    c.visible.set(true);
    fixture.detectChanges();
    expect(c.retryOnly()).toBeFalse();
    expect(c.form.enabled).toBeTrue();
    expect(c.form.value.title).toBe('');
    expect(c.preview()).toBeNull();
  });

  it('cancels a local selection without writing and ignores decoding completed after closing', async () => {
    let finish!: () => void;
    spyOn(HTMLImageElement.prototype, 'decode').and.returnValue(new Promise<void>(resolve => { finish = resolve; }));
    const fixture = render(EXISTING);
    const c = fixture.componentInstance;
    const pending = c.chooseImage(picker(imageFile()));
    c.close();
    fixture.detectChanges();
    c.visible.set(true);
    fixture.detectChanges();
    finish();
    await pending;
    expect(c.preview()).toBe(EXISTING.imageUrl!);
    expect(c.checking()).toBeFalse();
    expect(service.saveWithImage).not.toHaveBeenCalled();
    expect(service.updateAnnouncement).not.toHaveBeenCalled();
  });

  it('keeps a managed image without a URL and can explicitly remove it', () => {
    const c = render({ ...EXISTING, imageUrl: null, imageVersion: 'v1' }).componentInstance;
    expect(c.hasImage()).toBeTrue();
    expect(c.previewUnavailable()).toBeTrue();
    c.submit();
    expect(service.updateAnnouncement.calls.mostRecent().args[1].removeImage).toBeUndefined();
    c.removeImage();
    c.submit();
    expect(service.updateAnnouncement.calls.mostRecent().args[1].removeImage).toBeTrue();
  });

  it('locks duplicate saves and every close path during a slow upload', async () => {
    spyOn(HTMLImageElement.prototype, 'decode').and.returnValue(Promise.resolve());
    const response = new Subject<AnnouncementDto>();
    service.saveWithImage.and.returnValue(response);
    const fixture = render();
    const c = fixture.componentInstance;
    c.form.patchValue({ title: 'Poster', body: 'Sunday', startAt: new Date(2026, 8, 1) });
    await c.chooseImage(picker(imageFile()));
    c.submit();
    fixture.detectChanges();
    c.submit();
    c.close();
    expect(c.visible()).toBeTrue();
    expect(c.form.disabled).toBeTrue();
    expect(service.saveWithImage).toHaveBeenCalledTimes(1);
    response.error({ status: 400 });
    expect(c.saving()).toBeFalse();
    expect(c.form.enabled).toBeTrue();
  });
  it('restores a pending creation after closing and editing another post, only until confirmed', async () => {
    spyOn(HTMLImageElement.prototype, 'decode').and.resolveTo();
    const fixture = render();
    const c = fixture.componentInstance;
    const reopen = (item: AnnouncementDto | null) => {
      c.close();
      fixture.detectChanges();
      fixture.componentRef.setInput('announcement', item);
      c.visible.set(true);
      fixture.detectChanges();
    };
    c.form.patchValue({ title: 'Retry me', body: 'Sunday', startAt: new Date(2026, 8, 1) });
    await c.chooseImage(picker(imageFile()));
    service.saveWithImage.and.returnValue(throwError(() => ({ status: 0 })));
    c.submit();
    const original = service.saveWithImage.calls.mostRecent().args;
    reopen(EXISTING);
    expect(c.form.enabled).toBeTrue();
    expect(c.form.value.title).toBe(EXISTING.title);
    c.finishPreview(EXISTING.imageUrl!, true);
    expect(c.linkFailed()).toBeTrue();
    c.submit();
    expect(service.updateAnnouncement.calls.mostRecent().args[1].imageUrl).toBe(EXISTING.imageUrl!);
    reopen(null);
    expect(c.form.disabled).toBeTrue();
    expect(c.form.value.title).toBe('Retry me');
    expect(c.imageError()).toBe('uncertain');
    service.saveWithImage.and.returnValue(of(EXISTING));
    c.submit();
    expect(service.saveWithImage.calls.mostRecent().args).toEqual(original);
    reopen(null);
    expect(c.form.enabled).toBeTrue();
    expect(c.preview()).toBeNull();
    expect(c.form.value.title).toBe('');
  });

  it('allows correction for a confirmed storage failure', async () => {
    spyOn(HTMLImageElement.prototype, 'decode').and.resolveTo();
    const c = render().componentInstance;
    c.form.patchValue({ title: 'Poster', body: 'Sunday', startAt: new Date(2026, 8, 1) });
    await c.chooseImage(picker(imageFile()));
    service.saveWithImage.and.returnValue(throwError(() => ({
      status: 503, error: { message: 'Image storage unavailable. Please retry.' },
    })));
    c.submit();
    expect(c.form.enabled).toBeTrue();
    expect(c.imageError()).toBe('retry');
    c.removeImage();
    expect(c.preview()).toBeNull();
  });
});
