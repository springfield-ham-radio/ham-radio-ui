import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('v4-radio-tabs.css', () => {
  it('uses Nuxt UI tokens and unscoped popover class', () => {
    const css = readFileSync(new URL('../../app/assets/css/v4-radio-tabs.css', import.meta.url), 'utf8');

    expect(css).toContain('--ui-bg');
    expect(css).toContain('--ui-border');
    expect(css).toContain('.v4-radio-popover');
    expect(css).not.toMatch(/\.v4-shell\s+\.v4-radio-popover/);
    expect(css).toContain('42px');
  });
});
