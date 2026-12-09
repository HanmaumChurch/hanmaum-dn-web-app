import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { FilterChipComponent } from '../filter-chip/filter-chip.component';
import { FilterSelectComponent, FilterSelectOption } from './filter-select.component';

@Component({
  standalone: true,
  imports: [FilterSelectComponent],
  template: `<app-filter-select label="상태" [options]="options" [value]="value()" (valueChange)="chosen.push($event); value.set($event)" />`,
})
class HostComponent {
  readonly options: FilterSelectOption<string>[] = [
    { label: '전체', value: null },
    { label: '대기중', value: 'PENDING' },
    { label: '활성', value: 'ACTIVE' },
  ];
  readonly value = signal<string | null>(null);
  readonly chosen: (string | null)[] = [];
}

// Figma: 청년 · 필터 칩 (열림) (949:96712).
describe('FilterSelectComponent', () => {
  function setup() {
    TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideNoopAnimations()] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const chip = () => fixture.debugElement.query(By.directive(FilterChipComponent)).componentInstance as FilterChipComponent;
    const openList = () => {
      (fixture.nativeElement.querySelector('app-filter-chip button') as HTMLButtonElement).click();
      fixture.detectChanges();
      return Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
    };
    return { fixture, host: fixture.componentInstance, chip, openList };
  }

  afterEach(() => document.querySelectorAll('.p-popover').forEach(el => el.remove()));

  it('shows the bare column name, unselected, while 전체 is chosen', () => {
    const { chip } = setup();
    expect(chip().label()).toBe('상태');
    expect(chip().selected()).toBeFalse();
  });

  it('shows "상태 · 활성" and Selected once a value is set', () => {
    const { fixture, host, chip } = setup();
    host.value.set('ACTIVE');
    fixture.detectChanges();
    expect(chip().label()).toBe('상태 · 활성');
    expect(chip().selected()).toBeTrue();
  });

  it('opens the options on a chip click and marks the chosen one', () => {
    const { fixture, host, openList } = setup();
    host.value.set('ACTIVE');
    fixture.detectChanges();
    const options = openList();
    expect(options.map(o => o.textContent!.trim())).toEqual(['전체', '대기중', '활성']);
    expect(options.map(o => o.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true']);
  });

  it('emits the picked value, and null for 전체', () => {
    const { fixture, host, openList } = setup();
    openList()[1].click();
    fixture.detectChanges();
    openList()[0].click();
    expect(host.chosen).toEqual(['PENDING', null]);
  });

  it('does not emit when the chosen option is picked again', () => {
    const { openList, host } = setup();
    openList()[0].click();
    expect(host.chosen).toEqual([]);
  });
});

@Component({
  standalone: true,
  imports: [FilterSelectComponent],
  template: `
    <app-filter-select label="상태" [options]="status" [value]="null" />
    <app-filter-select label="출처" [options]="source" [value]="null" />
  `,
})
class TwoFiltersHostComponent {
  readonly status: FilterSelectOption<string>[] = [{ label: '전체', value: null }, { label: '대기중', value: 'PENDING' }];
  readonly source: FilterSelectOption<string>[] = [{ label: '전체', value: null }, { label: '웹', value: 'WEB' }];
}

// #301: PrimeNG stops the opening click, so the other popover never sees it
// as an outside click — opening one filter has to close the other itself.
describe('FilterSelectComponent — several filters', () => {
  afterEach(() => document.querySelectorAll('.p-popover').forEach(el => el.remove()));

  function setup() {
    TestBed.configureTestingModule({ imports: [TwoFiltersHostComponent], providers: [provideNoopAnimations()] });
    const fixture = TestBed.createComponent(TwoFiltersHostComponent);
    fixture.detectChanges();
    const chips = fixture.nativeElement.querySelectorAll('app-filter-chip button') as NodeListOf<HTMLButtonElement>;
    // A hidden popover stays in the DOM until its CSS leave transition has run,
    // which a test browser does not reliably finish; it is closed once leaving.
    const options = () =>
      Array.from(document.querySelectorAll('.p-popover:not(.p-anchored-overlay-leave-active) [role="option"]')).map(o =>
        o.textContent!.trim(),
      );
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, chips, options, settle };
  }

  it('closes the open filter when another one is opened', async () => {
    const { chips, options, settle } = setup();

    chips[0].click();
    await settle();
    expect(options()).toEqual(['전체', '대기중']);

    chips[1].click();
    await settle();
    expect(options()).toEqual(['전체', '웹']);
  });

  // Review on #302: PrimeNG's onShow fires only once the popover renders, so
  // clicks within one frame must not depend on it.
  it('keeps one list open when two chips are clicked before a render', async () => {
    const { chips, options, settle } = setup();

    chips[0].click();
    chips[1].click();
    await settle();
    expect(options()).toEqual(['전체', '웹']);
  });

  it('keeps one list open when switching A → B → A before a render', async () => {
    const { chips, options, settle } = setup();

    chips[0].click();
    chips[1].click();
    chips[0].click();
    await settle();
    expect(options()).toEqual(['전체', '대기중']);
  });

  it('stays closed when one chip is clicked twice before a render', async () => {
    const { chips, options, settle } = setup();

    chips[0].click();
    chips[0].click();
    await settle();
    expect(options()).toEqual([]);
  });

  it('opens only B when A is clicked twice and then B before a render', async () => {
    const { chips, options, settle } = setup();

    chips[0].click();
    chips[0].click();
    chips[1].click();
    await settle();
    expect(options()).toEqual(['전체', '웹']);
  });

  it('closes on a second click of the same chip, and opens again after that', async () => {
    const { chips, options, settle } = setup();

    chips[0].click();
    await settle();
    chips[0].click();
    await settle();
    expect(options()).toEqual([]);

    chips[1].click();
    await settle();
    expect(options()).toEqual(['전체', '웹']);
  });

  it('closes after an option is chosen, and the next chip opens alone', async () => {
    const { chips, options, settle } = setup();

    chips[0].click();
    await settle();
    (document.querySelectorAll<HTMLElement>('[role="option"]')[1]).click();
    await settle();
    expect(options()).toEqual([]);

    chips[1].click();
    await settle();
    expect(options()).toEqual(['전체', '웹']);
  });

  it('closes on an outside click', async () => {
    const { chips, options, settle } = setup();

    chips[0].click();
    await settle();
    document.body.click();
    await settle();
    expect(options()).toEqual([]);
  });
});
