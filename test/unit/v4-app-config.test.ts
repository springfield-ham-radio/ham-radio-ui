import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('v4 app config', () => {
  it('does not keep hardcoded amber as the primary color', () => {
    const source = readFileSync(new URL('../../app/app.config.ts', import.meta.url), 'utf8');
    expect(source).toContain("primary: 'blue'");
    expect(source).not.toMatch(/primary:\s*'amber'/);
  });
});
