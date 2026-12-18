// @vitest-environment happy-dom
import { nextTick, onMounted, ref, useTemplateRef } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const historyFixture = vi.hoisted(() => ({
  entries: [
    {
      version: '3.34.0',
      date: '2026-12-10',
      items: ['Choose an SSH port for remote sniffer captures. (#284)'],
    },
    {
      version: '3.33.1',
      date: '2026-12-05',
      items: ['Earlier release note.'],
    },
    {
      version: '3.33.0',
      date: '2026-12-04',
      items: ['Oldest listed note.'],
    },
  ] as Array<{ version: string; date: string; items: string[] }>,
}));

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

const versionFixture = vi.hoisted(() => ({
  APP_VERSION: '3.34.0',
  IS_RELEASE_BUILD: true,
}));

vi.mock('../../app/utils/app-version.ts', () => versionFixture);

vi.mock('../../app/utils/release-notes-history.ts', () => ({
  releaseNotesHistory: () => historyFixture.entries,
  releaseNotesFor: (version: string) => historyFixture.entries.find((entry) => entry.version === version),
  releaseNotesHaveUserFacingNotes: () => historyFixture.entries.length > 0,
}));

const stateStore = new Map<string, ReturnType<typeof ref>>();

vi.stubGlobal('ref', ref);
vi.stubGlobal('onMounted', onMounted);
vi.stubGlobal('useTemplateRef', useTemplateRef);
vi.stubGlobal('useHead', vi.fn());
vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
vi.stubGlobal('useRouter', () => ({ push: vi.fn() }));
vi.stubGlobal('useOnboarding', () => ({
  persisted: ref({ status: 'completed' }),
  shellOpen: ref(false),
}));
vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
  if (!stateStore.has(key)) {
    stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
  }

  return stateStore.get(key)!;
});

describe("What's new page", () => {
  beforeEach(() => {
    stateStore.clear();
    versionFixture.IS_RELEASE_BUILD = true;
    settingsStore.raw = JSON.stringify({ lastSeenVersion: '3.33.0' });
    historyFixture.entries = [
      {
        version: '3.34.0',
        date: '2026-12-10',
        items: ['Choose an SSH port for remote sniffer captures. (#284)'],
      },
      {
        version: '3.33.1',
        date: '2026-12-05',
        items: ['Earlier release note.'],
      },
      {
        version: '3.33.0',
        date: '2026-12-04',
        items: ['Oldest listed note.'],
      },
    ];
  });

  afterEach(() => {
    vi.resetModules();
  });

  it('should keep New badges after marking the current version seen and wire the scroll indicator', async () => {
    const { useWhatsNew } = await import('../../app/composables/useWhatsNew.ts');
    vi.stubGlobal('useWhatsNew', useWhatsNew);

    const indicator = ref<boolean | { container: unknown }>(false);

    const ChangelogVersionsStub = {
      props: ['indicator'],
      setup(
        props: { indicator: boolean | { container: unknown } },
        { slots }: { slots: { default?: () => unknown } },
      ) {
        indicator.value = props.indicator;
        return () => slots.default?.();
      },
    };

    const { default: WhatsNewPage } = await import('../../app/pages/whats-new.vue');

    const wrapper = mount(WhatsNewPage, {
      global: {
        stubs: {
          UChangelogVersions: ChangelogVersionsStub,
          UChangelogVersion: {
            props: ['title', 'date', 'badge', 'ui'],
            template:
              '<div data-test="version" :data-badge="badge?.label" :data-container="ui?.container"><slot name="body" /></div>',
          },
        },
      },
    });

    await nextTick();

    expect(wrapper.text()).toContain('Choose an SSH port');

    const versions = wrapper.findAll('[data-test="version"]');
    expect(versions).toHaveLength(3);
    expect(versions[0]?.attributes('data-badge')).toBe('Installed');
    expect(versions[1]?.attributes('data-badge')).toBe('New');
    expect(versions[2]?.attributes('data-badge')).toBeUndefined();
    expect(versions[0]?.attributes('data-container')).toBe('max-w-xl');
    expect(settingsStore.raw).toBe(JSON.stringify({ lastSeenVersion: '3.34.0' }));

    const indicatorValue = indicator.value;
    expect(typeof indicatorValue).toBe('object');
    expect(indicatorValue && typeof indicatorValue === 'object' && 'container' in indicatorValue).toBe(true);
  });

  it('should show Local for the running version in local builds and skip markSeen', async () => {
    versionFixture.IS_RELEASE_BUILD = false;
    settingsStore.raw = JSON.stringify({ lastSeenVersion: '3.33.0' });

    const { useWhatsNew } = await import('../../app/composables/useWhatsNew.ts');
    vi.stubGlobal('useWhatsNew', useWhatsNew);

    const { default: WhatsNewPage } = await import('../../app/pages/whats-new.vue');

    const ChangelogVersionsStub = {
      props: ['indicator'],
      setup(_props: unknown, { slots }: { slots: { default?: () => unknown } }) {
        return () => slots.default?.();
      },
    };

    const wrapper = mount(WhatsNewPage, {
      global: {
        stubs: {
          UChangelogVersions: ChangelogVersionsStub,
          UChangelogVersion: {
            props: ['badge'],
            template: '<div data-test="version" :data-badge="badge?.label" />',
          },
        },
      },
    });

    await nextTick();

    expect(wrapper.findAll('[data-test="version"]')[0]?.attributes('data-badge')).toBe('Local');
    expect(settingsStore.raw).toBe(JSON.stringify({ lastSeenVersion: '3.33.0' }));
  });

  it('should show the empty-state copy when no entries exist', async () => {
    historyFixture.entries = [];

    const { useWhatsNew } = await import('../../app/composables/useWhatsNew.ts');
    vi.stubGlobal('useWhatsNew', useWhatsNew);

    const { default: EmptyWhatsNewPage } = await import('../../app/pages/whats-new.vue');

    const wrapper = mount(EmptyWhatsNewPage, {
      global: {
        stubs: {
          UChangelogVersions: true,
          UChangelogVersion: true,
        },
      },
    });

    expect(wrapper.text()).toContain('Release notes start with the next HamBench release.');
  });
});
