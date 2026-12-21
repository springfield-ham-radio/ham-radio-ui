import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('station log v4 css', () => {
  it('uses ui tokens and focus-visible row action reveal without focus-within', () => {
    const css = readFileSync(new URL('../../app/assets/css/v4-shell.css', import.meta.url), 'utf8');
    const logSection = css.slice(css.indexOf('.v4-log-kpi-strip'));

    expect(logSection).toContain('--ui-bg');
    expect(logSection).not.toMatch(/\.v4-log-[^{]*--color-/);
    expect(logSection).toContain('.v4-log-library-table tbody tr:hover .v4-log-row-actions');
    expect(logSection).toContain('.v4-log-library-table tbody tr:has(:focus-visible) .v4-log-row-actions');
    expect(logSection).toContain("[aria-expanded='true']");
    expect(logSection).toContain('.v4-log-row-actions');
    expect(logSection).not.toMatch(/\.v4-log-library-table tbody tr:focus-within \.v4-log-row-actions/);
  });
});
