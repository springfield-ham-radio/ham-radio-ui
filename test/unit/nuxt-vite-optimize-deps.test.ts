import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const rootDirectory = fileURLToPath(new URL('../..', import.meta.url));

export const DRIVER_SEMVER_OPTIMIZE_DEPS = [
  '@springfield/ham-radio-driver > semver/functions/satisfies.js',
  '@springfield/ham-radio-driver > semver/functions/valid.js',
] as const;

function readOptimizeDepsInclude(): string[] {
  const config = readFileSync(join(rootDirectory, 'nuxt.config.ts'), 'utf8');
  const optimizeBlock = config.match(/optimizeDeps:\s*\{[\s\S]*?\n    \},/)?.[0] ?? '';
  const includeMatch = optimizeBlock.match(/include:\s*\[([\s\S]*?)\]/);

  if (!includeMatch) {
    return [];
  }

  return [...includeMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((match) => match[1]!);
}

describe('nuxt vite optimizeDeps', () => {
  it('pre-bundles semver entrypoints used by ham-radio-driver firmware gate', () => {
    const include = readOptimizeDepsInclude();

    for (const entry of DRIVER_SEMVER_OPTIMIZE_DEPS) {
      expect(include).toContain(entry);
    }
  });
});
