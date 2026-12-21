import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('map page v4 css', () => {
  it('defines overlay controls and inspector styles under v4-shell', () => {
    const css = readFileSync(new URL('../../app/assets/css/v4-map.css', import.meta.url), 'utf8');
    const section = css;

    expect(section).toContain('.v4-map-layer-chip');
    expect(section).toContain('.v4-map-inspector');
    expect(section).toContain('.v4-map-control-rail');
    expect(section).toContain('--ui-bg');
  });
});