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
 * Opening it on another target while it is open moves it in place: it stays
 * open and is aligned to the new anchor. PrimeNG would hide it and show it again
 * once the leave animation ends — but its `onAnimationEnd` clears `render` after
 * that `show()`, so nothing renders, and an outside click during the animation
 * is lost. Without a container yet it is shown at the new anchor straight away.
 * Clicking another target while it is still leaving shows it there once the
 * animation ends.
 */
export function toggleExclusive(own: Popover, event: Event, target: HTMLElement): void {
  if (openPopover && openPopover !== own) closePopover(openPopover);
  // Hidden but still in its leave animation — a scroll closed it, e.g. the one
  // that brought `target` into view for this very click. `show()` now would drop
  // the leaving container and nothing would render; show at `target` once the
  // animation ends instead, as a move does.
  if (!own.overlayVisible && own.container && own.target !== target) {
    showAfterLeave(own, target);
    openPopover = own;
    return;
  }
  const moving = own.overlayVisible && own.hasTargetChanged(event, target);
  if (moving) {
    event.stopPropagation();
    own.target = target;
    if (own.container) {
      own.align();
      // Clicking a tag half out of view scrolls it in; that scroll lands after
      // this click and must not close the popover just moved there.
      own.unbindScrollListener();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (own.overlayVisible && own.target === target) own.bindScrollListener();
      }));
    } else {
      own.show(event, target);
    }
    openPopover = own;
    return;
  }
  own.toggle(event, target);
  // A second click closed it through `hide()`, possibly before its first render.
  if (!own.overlayVisible) closePopover(own);
  openPopover = own.overlayVisible ? own : null;
}

/**
 * Shows `own` at `target` once its leave animation ends. Calling `show()` from
 * `destroyCallback` alone is not enough: `onAnimationEnd` clears `target` and
 * `render` after it, so the popover counts as open but nothing renders. Showing
 * it there keeps it the open one for `onHide`; showing it again a task later,
 * once that cleanup ran, renders it.
 */
function showAfterLeave(own: Popover, target: HTMLElement): void {
  own.destroyCallback = () => {
    own.show(null, target);
    setTimeout(() => {
      if (own.overlayVisible && !own.render) own.show(null, target);
    });
  };
}

/**
 * For `onHide` and destroy. `onHide` fires at the end of the leave animation,
 * possibly after this popover was opened again — then it is still the open one.
 */
export function releasePopover(own: Popover, destroyed = false): void {
  if (openPopover === own && (destroyed || !own.overlayVisible)) openPopover = null;
}
