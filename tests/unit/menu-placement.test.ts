import { describe, expect, it } from 'vitest';
import { menuPlacement } from '../../src/lib/menu-placement';

describe('menuPlacement', () => {
  it('opens down when there is room below', () => {
    expect(
      menuPlacement(
        { top: 100, bottom: 140 },
        { menuHeight: 160, viewportHeight: 800 },
      ),
    ).toBe('down');
  });

  it('opens up near the bottom of the viewport', () => {
    expect(
      menuPlacement(
        { top: 720, bottom: 760 },
        { menuHeight: 160, viewportHeight: 800 },
      ),
    ).toBe('up');
  });

  it('prefers the side with more space when both are tight', () => {
    expect(
      menuPlacement(
        { top: 40, bottom: 80 },
        { menuHeight: 200, viewportHeight: 200 },
      ),
    ).toBe('down');
    expect(
      menuPlacement(
        { top: 120, bottom: 160 },
        { menuHeight: 200, viewportHeight: 200 },
      ),
    ).toBe('up');
  });
});
