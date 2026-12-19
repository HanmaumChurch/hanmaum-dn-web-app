import { Popover } from 'primeng/popover';

/**
 * The one popover open on the page — a filter list or the 양육 details (#301,
 * HDT-215). PrimeNG stops the click that opens a popover, and the 양육 trigger
 * stops its own click so the table row does not navigate; either way another
 * open popover never sees an outside click and would stay open. Opening one
 * closes the other instead.
 *
 * Kept in sync inside the click handler, from `overlayVisible`, which
 * `show()`/`hide()` set synchronously. PrimeNG's `onShow` only fires once the
 * popover renders, so two clicks in one frame would both still see the older
 * value and leave two popovers open.
 */
let openPopover: Popover | null = null;

/**
 * `hide()` only clears `overlayVisible`; `render` stays set. A popover opened
 * and closed within one frame has no container yet, so no leave animation will
 * ever reset `render` — it would still be created, visible, on the next render.
 */
export function closePopover(popover: Popover): void {
  popover.hide();
  if (!popover.container) popover.render = false;
}

/**
 * Toggles `own` at `target`, closing whichever other popover is open first.
 *
 * Opening it on another target while it is open moves it: PrimeNG hides it and
 * shows it again at the new anchor once the leave animation ends, so it stays
 * the open one throughout. Without a container yet there is no animation to
 * wait for, and it is shown at the new anchor straight away.
 */
export function toggleExclusive(own: Popover, event: Event, target: HTMLElement): void {
  if (openPopover && openPopover !== own) closePopover(openPopover);
  const moving = own.overlayVisible && own.hasTargetChanged(event, target);
  own.toggle(event, target);
  if (!own.overlayVisible) {
    if (moving && !own.container) {
      own.destroyCallback = null;
      own.show(event, target);
    } else if (!moving) {
      // A second click closed it through `hide()`, possibly before its first render.
      closePopover(own);
    }
  }
  openPopover = own.overlayVisible || moving ? own : null;
}

/**
 * For `onHide` and destroy. `onHide` fires at the end of the leave animation,
 * possibly after this popover was opened again — then it is still the open one.
 */
export function releasePopover(own: Popover, destroyed = false): void {
  if (openPopover === own && (destroyed || !own.overlayVisible)) openPopover = null;
}
