/** Vertical placement for anchored dropdown menus near the viewport edge. */
export type MenuPlacement = 'up' | 'down';

const DEFAULT_MENU_HEIGHT = 160;
const DEFAULT_PAD = 8;

/**
 * Prefer opening below the trigger; flip upward when there isn’t enough room
 * below and there is more room above.
 */
export function menuPlacement(
  trigger: Pick<DOMRect, 'top' | 'bottom'>,
  opts?: {
    menuHeight?: number;
    pad?: number;
    viewportHeight?: number;
  },
): MenuPlacement {
  const menuHeight = opts?.menuHeight ?? DEFAULT_MENU_HEIGHT;
  const pad = opts?.pad ?? DEFAULT_PAD;
  const vh =
    opts?.viewportHeight ??
    (typeof window !== 'undefined' ? window.innerHeight : menuHeight * 2);

  const spaceBelow = vh - trigger.bottom;
  const spaceAbove = trigger.top;
  const need = menuHeight + pad;

  if (spaceBelow >= need) return 'down';
  if (spaceAbove > spaceBelow) return 'up';
  return 'down';
}
