import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

type OpenerCommand = 'openPath' | 'openUrl' | 'revealItemInDir';

const COMMAND_PERMISSION: Record<OpenerCommand, { required: string[]; satisfiedByDefault: boolean }> = {
  openUrl: { required: ['opener:allow-open-url', 'opener:default'], satisfiedByDefault: true },
  revealItemInDir: { required: ['opener:allow-reveal-item-in-dir', 'opener:default'], satisfiedByDefault: true },
  openPath: { required: ['opener:allow-open-path'], satisfiedByDefault: false },
};

function appFilesUsingOpener(): string[] {
  return execSync('rg -l "@tauri-apps/plugin-opener" app --glob "*.{ts,vue}"', {
    cwd: resolve(import.meta.dirname, '../..'),
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .filter(Boolean);
}

function countCommandUsage(command: OpenerCommand): number {
  let count = 0;

  for (const relativePath of appFilesUsingOpener()) {
    const text = readFileSync(resolve(import.meta.dirname, '../..', relativePath), 'utf8');
    const pattern = new RegExp(`\\b${command}\\b`);
    if (pattern.test(text)) {
      count += 1;
    }
  }

  return count;
}

describe('opener plugin capabilities', () => {
  it('grants opener:default for URL and reveal commands', () => {
    const capabilities = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../../src-tauri/capabilities/default.json'), 'utf8'),
    ) as { permissions: string[] };

    expect(capabilities.permissions).toContain('opener:default');
  });

  it('does not call openPath without an explicit allow-open-path grant', () => {
    const capabilities = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../../src-tauri/capabilities/default.json'), 'utf8'),
    ) as { permissions: string[] };

    const openPathFiles = countCommandUsage('openPath');
    const hasOpenPathPermission = capabilities.permissions.some(
      (entry) => entry === 'opener:allow-open-path' || entry.startsWith('opener:allow-open-path:'),
    );

    if (openPathFiles > 0) {
      expect(hasOpenPathPermission).toBe(true);
    } else {
      expect(hasOpenPathPermission).toBe(false);
    }
  });

  it('every opener command used in app/ is allowed by default.json', () => {
    const capabilities = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../../src-tauri/capabilities/default.json'), 'utf8'),
    ) as { permissions: string[] };
    const permissionSet = new Set(capabilities.permissions);

    for (const command of Object.keys(COMMAND_PERMISSION) as OpenerCommand[]) {
      if (countCommandUsage(command) === 0) {
        continue;
      }

      const { required, satisfiedByDefault } = COMMAND_PERMISSION[command];
      const allowed =
        (satisfiedByDefault && permissionSet.has('opener:default')) ||
        required.some((permission) => permissionSet.has(permission));

      expect(allowed, `${command} is used but not covered by capabilities`).toBe(true);
    }
  });
});