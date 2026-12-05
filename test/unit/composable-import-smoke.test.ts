import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

describe('composable modules and useState', () => {
  it('should not call useState when the module is imported', async () => {
    const useStateCalls: string[] = [];
    vi.stubGlobal('useState', (key: string) => {
      useStateCalls.push(key);
      return ref(undefined);
    });

    vi.resetModules();
    await import('../../app/composables/useRadioWorkspaceTab');
    await import('../../app/utils/menu-capture-shared-state');
    expect(useStateCalls).toEqual([]);

    vi.unstubAllGlobals();
  });

  it('should call useState when the composable runs in setup', async () => {
    const useStateCalls: string[] = [];
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      useStateCalls.push(key);
      return ref(typeof init === 'function' ? init() : undefined);
    });
    vi.stubGlobal('computed', (await import('vue')).computed);

    vi.resetModules();
    const { useRadioWorkspaceTab } = await import('../../app/composables/useRadioWorkspaceTab');
    useRadioWorkspaceTab();
    expect(useStateCalls).toContain('radio-workspace-active-tab-by-card');

    vi.unstubAllGlobals();
  });
});
