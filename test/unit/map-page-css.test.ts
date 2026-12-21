import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../app/assets/css/v4-map.css', import.meta.url), 'utf8');

function rule(selector: string): string {
  const start = css.indexOf(`${selector} {`);

  expect(start, `missing rule ${selector}`).toBeGreaterThanOrEqual(0);

  return css.slice(start, css.indexOf('}', start));
}

describe('map page v4 css', () => {
  it('uses a 56px header', () => {
    expect(rule('.v4-shell .v4-map-page .v4-unified-header')).toContain('height: 56px');
  });

  it('docks a 316px translucent inspector top-right beside the control rail', () => {
    const inspector = rule('.v4-shell .v4-map-inspector');
    const surface = rule('.v4-shell .v4-map-surface');

    expect(inspector).toContain('width: 316px');
    expect(inspector).toContain('border-radius: 8px');
    expect(inspector).toContain('top: 12px');
    expect(inspector).toContain('right: 56px');
    expect(surface).toContain('backdrop-filter: blur(12px)');
    expect(surface).toMatch(/color-mix\(in srgb, var\(--ui-bg/);
  });

  it('keeps a 36px control rail in the top-right corner', () => {
    const rail = rule('.v4-shell .v4-map-control-rail');

    expect(rail).toContain('width: 36px');
    expect(rail).toContain('top: 12px');
    expect(rail).toContain('right: 12px');
    expect(rail).toContain('border-radius: 8px');
  });

  it('draws off chips dashed with toned text and 8px radius', () => {
    expect(rule('.v4-shell .v4-map-layer-chip')).toContain('border-radius: 8px');
    expect(rule('.v4-shell .v4-map-layer-chip--off')).toContain('border-style: dashed');
    expect(rule('.v4-shell .v4-map-layer-chip--off')).toContain('--ui-text-toned');
  });

  it('only references Nuxt UI tokens and avoids focus-within traps', () => {
    const tokens = new Set(css.match(/var\(--[a-z0-9-]+/g)?.map((token) => token.slice(4)) ?? []);

    for (const token of tokens) {
      expect(token.startsWith('--ui-') || token === '--v4-map-attrib-icon-filter', token).toBe(true);
    }

    expect(css).not.toContain('--color-');
    expect(css).not.toContain(':focus-within');
  });

  it('styles the selected-marker halo and callsign pill', () => {
    expect(css).toContain('.v4-map-selection-marker__halo');
    expect(css).toContain('.v4-map-selection-marker__pill');
  });
});
