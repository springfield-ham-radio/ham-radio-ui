// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_USER_VISIBLE_CHANGES } from '../../app/utils/release-notes.ts';
import { WHATS_NEW_STORAGE_KEY } from '../../app/utils/whats-new-settings.ts';

const historyEntries = [
  {
    version: '3.34.0',
    date: '2026-12-10',
    items: ['Choose an SSH port for remote sniffer captures. (#284)'],
  },
  {
    version: '3.33.1',
    date: '2026-12-05',
    items: [NO_USER_VISIBLE_CHANGES],
  },
];

vi.mock('../../app/utils/app-version.ts', () => ({
  APP_VERSION: '3.34.0',
}));

vi.mock('../../app/utils/release-notes-history.ts', () => ({
  releaseNotesHistory: () => historyEntries,
  releaseNotesFor: (version: string) => historyEntries.find((entry) => entry.version === version),
  releaseNotesHaveUserFacingNotes: (version: string) => {
    const entry = historyEntries.find((item) => item.version === version);
    if (!entry || entry.items.length === 0) {
      return false;
    }

    return !(entry.items.length === 1 && entry.items[0] === NO_USER_VISIBLE_CHANGES);
  },
}));

const toastAdd = vi.fn();
const persisted = ref<{ status: 'active' | 'completed' } | undefined>(undefined);
const shellOpen = ref(false);

const stateStore = new Map<string, ReturnType<typeof ref>>();

vi.stubGlobal('computed', computed);
vi.stubGlobal('ref', ref);
vi.stubGlobal('useToast', () => ({ add: toastAdd }));
vi.stubGlobal('useRouter', () => ({ push: vi.fn() }));
vi.stubGlobal('useOnboarding', () => ({
  persisted,
  shellOpen,
}));
vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
  if (!stateStore.has(key)) {
    stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
  }

  return stateStore.get(key)!;
});

describe('useWhatsNew', () => {
  beforeEach(() => {
    localStorage.clear();
    toastAdd.mockClear();
    persisted.value = undefined;
    shellOpen.value = false;
    stateStore.clear();
  });

  afterEach(() => {
    vi.resetModules();
  });

  it('should announce once on startup and record the running version', async () => {
    localStorage.setItem(WHATS_NEW_STORAGE_KEY, JSON.stringify({ lastSeenVersion: '3.33.0' }));
    persisted.value = { status: 'completed' };

    const { useWhatsNew } = await import('../../app/composables/useWhatsNew.ts');
    const { announceIfNeeded } = useWhatsNew();

    announceIfNeeded();
    announceIfNeeded();

    expect(toastAdd).toHaveBeenCalledTimes(1);
    expect(toastAdd.mock.calls[0]?.[0]).toMatchObject({ id: 'whats-new' });
    expect(localStorage.getItem(WHATS_NEW_STORAGE_KEY)).toBe(JSON.stringify({ lastSeenVersion: '3.34.0' }));
  });

  it('should record but not toast after a fresh install finishes onboarding', async () => {
    persisted.value = { status: 'active' };
    shellOpen.value = true;

    const { useWhatsNew } = await import('../../app/composables/useWhatsNew.ts');
    const { announceIfNeeded } = useWhatsNew();

    announceIfNeeded();

    shellOpen.value = false;
    persisted.value = { status: 'completed' };
    announceIfNeeded();

    expect(toastAdd).not.toHaveBeenCalled();
    expect(localStorage.getItem(WHATS_NEW_STORAGE_KEY)).toBe(JSON.stringify({ lastSeenVersion: '3.34.0' }));
  });
});
