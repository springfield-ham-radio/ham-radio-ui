import { describe, expect, it } from 'vitest';
import {
  DEFAULT_V4_ACCENT,
  parseV4AccentPreset,
  v4AccentTokens,
  v4ThemeCssVariables,
} from '../../app/utils/v4-accent-theme.ts';

describe('v4 accent theme', () => {
  it('parses curated presets and rejects unknown values', () => {
    expect(parseV4AccentPreset('rf-teal')).toBe('rf-teal');
    expect(parseV4AccentPreset('custom')).toBe(DEFAULT_V4_ACCENT);
  });

  it('exposes light and dark token sets for each preset', () => {
    const light = v4AccentTokens('signal-blue', false);
    const dark = v4AccentTokens('signal-blue', true);

    expect(light.ctaBg).toBe('#1d4ed8');
    expect(dark.focusBar).toBe('#60a5fa');
    expect(v4AccentTokens('rf-teal', false).ctaBg).toBe('#0f766e');
    expect(v4AccentTokens('amber', true).ctaText).toBe('#111114');
  });

  it('maps tokens to CSS custom properties', () => {
    const vars = v4ThemeCssVariables('rf-teal', true);
    expect(vars['--v4-accent-cta-bg']).toBe('#2dd4bf');
    expect(vars['--v4-main-bg']).toBe('#111114');
    expect(vars['--v4-status-live-border']).toBe('#15803d');
  });
});
