// @vitest-environment happy-dom
import { computed, isRef, ref, toValue, type Ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useStateStore = vi.hoisted(() => new Map<string, Ref<unknown>>());

describe('useCallsignNames', () => {
  beforeEach(() => {
    useStateStore.clear();
    localStorage.clear();
    vi.resetModules();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      if (!useStateStore.has(key)) {
        useStateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
      }

      return useStateStore.get(key)!;
    });
  });

  it('unwraps useState engine ref and exposes requestVisible, entryFor, and cache helpers', async () => {
    const { useCallsignNames } = await import('../../app/composables/useCallsignNames.ts');
    const api = useCallsignNames();

    expect(typeof api.requestVisible).toBe('function');
    expect(typeof api.entryFor).toBe('function');
    expect(typeof api.refresh).toBe('function');
    expect(typeof api.clearCache).toBe('function');
    expect(typeof api.cacheCount).toBe('function');

    expect(() => api.requestVisible(['W5ABC-7'])).not.toThrow();
    expect(api.entryFor('W5ABC-7')).toBeUndefined();
    expect(isRef(api.hamqthUnauthorized)).toBe(true);
    expect(toValue(api.hamqthUnauthorized)).toBe(false);

    await expect(api.clearCache()).resolves.toBeUndefined();
    await expect(api.cacheCount()).resolves.toBe(0);
  });
});