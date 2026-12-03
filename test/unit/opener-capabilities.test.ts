import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

type OpenerCommand = 'openPath' | 'openUrl' | 'revealItemInDir';

const OPENER_MODULE = '@tauri-apps/plugin-opener';
const SOURCE_EXTENSIONS = new Set(['.ts', '.vue']);

const COMMAND_PERMISSION: Record<OpenerCommand, { required: string[]; satisfiedByDefault: boolean }> = {
  openUrl: { required: ['opener:allow-open-url', 'opener:default'], satisfiedByDefault: true },
  revealItemInDir: { required: ['opener:allow-reveal-item-in-dir', 'opener:default'], satisfiedByDefault: true },
  openPath: { required: ['opener:allow-open-path'], satisfiedByDefault: false },
};

const repoRoot = resolve(import.meta.dirname, '../..');

function listAppSourceFiles(directory: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...listAppSourceFiles(fullPath));
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const dot = entry.name.lastIndexOf('.');
    const extension = dot >= 0 ? entry.name.slice(dot) : '';

    if (SOURCE_EXTENSIONS.has(extension)) {
      files.push(fullPath);
    }
  }

  return files;
}

function appFilesUsingOpener(): string[] {
  const appRoot = join(repoRoot, 'app');

  return listAppSourceFiles(appRoot).filter((filePath) =>
    readFileSync(filePath, 'utf8').includes(OPENER_MODULE),
  );
}

function countCommandUsage(command: OpenerCommand): number {
  let count = 0;
  const pattern = new RegExp(`\\b${command}\\b`);

  for (const filePath of appFilesUsingOpener()) {
    if (pattern.test(readFileSync(filePath, 'utf8'))) {
      count += 1;
    }
  }

  return count;
}

describe('opener plugin capabilities', () => {
  it('grants opener:default for URL and reveal commands', () => {
    const capabilities = JSON.parse(
      readFileSync(join(repoRoot, 'src-tauri/capabilities/default.json'), 'utf8'),
    ) as { permissions: string[] };

    expect(capabilities.permissions).toContain('opener:default');
  });

  it('does not call openPath without an explicit allow-open-path grant', () => {
    const capabilities = JSON.parse(
      readFileSync(join(repoRoot, 'src-tauri/capabilities/default.json'), 'utf8'),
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
      readFileSync(join(repoRoot, 'src-tauri/capabilities/default.json'), 'utf8'),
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