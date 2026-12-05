import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('RadioModulesPreference driver flows', () => {
  const preference = () => readFileSync('app/components/RadioModulesPreference.vue', 'utf8');

  it('should confirm a beta or stable switch without the unsaved-edits guard', () => {
    const source = preference();
    const confirmBeta = source.match(/async function confirmSwitchBeta\(\)[\s\S]*?^}/m)?.[0] ?? '';
    const confirmStable = source.match(/async function confirmSwitchStable\(\)[\s\S]*?^}/m)?.[0] ?? '';

    expect(confirmBeta).not.toContain('runWithUnsavedGuard');
    expect(confirmStable).not.toContain('runWithUnsavedGuard');
    expect(confirmBeta).toContain('runDriverSwitch');
    expect(confirmStable).toContain('runDriverSwitch');
  });

  it('should guard a local JSON install with the unsaved-edits confirm when the model is known', () => {
    const source = preference();
    const confirmLocal = source.match(/async function confirmLocalInstall\(\)[\s\S]*?^}/m)?.[0] ?? '';

    expect(confirmLocal).toContain('modelIdForPickedLocalFile');
    expect(confirmLocal).toContain('runWithUnsavedGuard');
  });

  it('should use stable catalog copy in Available drivers', () => {
    const source = preference();
    expect(source).toContain('Stable catalog modules grouped by manufacturer');
    expect(source).toContain('Loading stable catalog…');
    expect(source).not.toContain('Official modules grouped by manufacturer');
  });
});

describe('RadioModulesInstallDialog copy', () => {
  it('should refer to the stable catalog', () => {
    const dialog = readFileSync('app/components/RadioModulesInstallDialog.vue', 'utf8');
    expect(dialog).toContain('Choose stable catalog modules');
    expect(dialog).toContain('Loading stable catalog…');
  });
});
