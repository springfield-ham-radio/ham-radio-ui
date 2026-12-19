// @vitest-environment node
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');

describe('nuxt shell component registration', () => {
  it('scans shell without prefix and the rest of ~/components in nuxt.config', () => {
    const source = readFileSync(join(repoRoot, 'nuxt.config.ts'), 'utf8');

    expect(source).toMatch(/path:\s*['"]~\/components\/shell['"]/);
    expect(source).toMatch(/pathPrefix:\s*false/);
    expect(source).toMatch(/path:\s*['"]~\/components['"]/);
    expect(source).toMatch(/ignore:\s*\[[^\]]*shell/);
  });

  it('registers shell and root components after nuxi prepare', () => {
    execSync('yarn nuxi prepare', { cwd: repoRoot, stdio: 'pipe' });
    const generated = readFileSync(join(repoRoot, '.nuxt/components.d.ts'), 'utf8');

    for (const name of [
      'AppShellSidebar',
      'AppUnifiedPageHeader',
      'CommandPaletteModal',
      'RadioBoard',
      'AppPage',
      'RadioCard',
      'HelpTooltip',
    ]) {
      expect(generated, `missing ${name}`).toContain(name);
    }

    expect(generated).not.toMatch(/\bShellAppShellSidebar\b/);
    expect(generated).not.toMatch(/\bShellAppUnifiedPageHeader\b/);
    expect(generated).not.toMatch(/\bShellCommandPaletteModal\b/);
  });
});