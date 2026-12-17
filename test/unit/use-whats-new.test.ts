// @vitest-environment happy-dom
import { ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const RELEASE_NOTES_FIXTURE = `# Release notes

User-facing changes in each HamBench release. Newest first.

## 3.34.0 (2026-12-10)

- Choose an SSH port for remote sniffer captures. (#284)

## 3.33.1 (2026-12-05)

- No user-visible changes in this release.
`;

const settingsStore = vi.hoisted(() => ({ raw: null as string | null }));

vi.mock('../../app/utils/whats-new-settings.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/utils/whats-new-settings.ts')>();

  return {
    ...actual,
    readWhatsNewSettings: () => actual.parseWhatsNewSettings(settingsStore.raw),
    writeWhatsNewSettings: (settings: { lastSeenVersion?: string }) => {
      settingsStore.raw = actual.serializeWhatsNewSettings(settings);
    },
  };
});

vi.mock('../../RELEASE_NOTES.md?raw', () => ({ default: RELEASE_NOTES_FIXTURE }));

const versionFixture = vi.hoisted(() => ({
  APP_VERSION: '3.34.0',
  IS_RELEASE_BUILD: true,
}));

vi.mock('../../app/utils/app-version.ts', () => versionFixture);

const toastAdd = vi.fn();
const routerPush = vi.fn();
const persisted = ref<{ status: 'active' | 'completed' } | undefined>(undefined);
const shellOpen = ref(false);

const stateStore = new Map<string, ReturnType<typeof ref>>();

vi.stubGlobal('ref', ref);
vi.stubGlobal('useToast', () => ({ add: toastAdd }));
vi.stubGlobal('useRouter', () => ({ push: routerPush }));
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
    settingsStore.raw = null;
    toastAdd.mockClear();
    routerPush.mockClear();
    persisted.value = undefined;
    shellOpen.value = false;
    stateStore.clear();
    versionFixture.IS_RELEASE_BUILD = true;
  });

  afterEach(() => {
    vi.resetModules();
  });

  it('should announce once on startup and record the running version', async () => {
    settingsStore.raw = JSON.stringify({ lastSeenVersion: '3.33.0' });
    persisted.value = { status: 'completed' };

    const { useWhatsNew } = await import('../../app/composables/useWhatsNew.ts');
    const { announceIfNeeded } = useWhatsNew();

    announceIfNeeded();
    announceIfNeeded();

    expect(toastAdd).toHaveBeenCalledTimes(1);
    expect(toastAdd.mock.calls[0]?.[0]).toMatchObject({
      id: 'whats-new',
      title: 'HamBench 3.34.0 is installed',
      duration: 15_000,
      icon: 'i-lucide-sparkles',
    });

    const action = toastAdd.mock.calls[0]?.[0]?.actions?.[0];
    action?.onClick();
    expect(routerPush).toHaveBeenCalledWith('/whats-new');

    expect(settingsStore.raw).toBe(JSON.stringify({ lastSeenVersion: '3.34.0' }));
  });

  it('should not announce or record anything in local builds', async () => {
    versionFixture.IS_RELEASE_BUILD = false;
    settingsStore.raw = JSON.stringify({ lastSeenVersion: '3.33.0' });
    persisted.value = { status: 'completed' };

    const { useWhatsNew } = await import('../../app/composables/useWhatsNew.ts');
    const { announceIfNeeded } = useWhatsNew();

    announceIfNeeded();

    expect(toastAdd).not.toHaveBeenCalled();
    expect(settingsStore.raw).toBe(JSON.stringify({ lastSeenVersion: '3.33.0' }));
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
    expect(settingsStore.raw).toBe(JSON.stringify({ lastSeenVersion: '3.34.0' }));
  });
});
