import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = resolve(import.meta.dirname, '../..');
const radioPopoutCapabilityPath = join(repoRoot, 'src-tauri/capabilities/radio-popout.json');

/** Window permissions used from webviews labeled radio-popout-* (see close-guard.client.ts). */
const REQUIRED_RADIO_POPOUT_WINDOW_PERMISSIONS = [
  'core:window:allow-close',
  'core:window:allow-destroy',
  'core:window:allow-set-focus',
] as const;

function radioPopoutCapability(): { windows: string[]; permissions: string[] } {
  return JSON.parse(readFileSync(radioPopoutCapabilityPath, 'utf8')) as {
    windows: string[];
    permissions: string[];
  };
}

describe('radio popout Tauri capabilities', () => {
  it('applies the capability to radio-popout-* windows', () => {
    expect(radioPopoutCapability().windows).toContain('radio-popout-*');
  });

  it('grants window APIs used when a popout webview closes', () => {
    const closeGuardSource = readFileSync(
      join(repoRoot, 'app/plugins/close-guard.client.ts'),
      'utf8',
    );
    expect(closeGuardSource).toContain('getCurrentWindow()');
    expect(closeGuardSource).toContain('mainWindow.destroy()');

    const granted = new Set(radioPopoutCapability().permissions);

    for (const permission of REQUIRED_RADIO_POPOUT_WINDOW_PERMISSIONS) {
      expect(granted.has(permission), `missing ${permission} on radio-popout capability`).toBe(true);
    }
  });
});
