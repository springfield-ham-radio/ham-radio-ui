// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const historyEntries = [
  {
    version: '3.34.0',
    date: '2026-12-10',
    items: ['Choose an SSH port for remote sniffer captures. (#284)'],
  },
  {
    version: '3.33.1',
    date: '2026-12-05',
    items: ['Running version marker.'],
  },
];

vi.mock('../../app/utils/app-version.ts', () => ({
  APP_VERSION: '3.33.1',
}));

vi.mock('../../app/utils/release-notes-history.ts', () => ({
  releaseNotesHistory: () => historyEntries,
  releaseNotesFor: (version: string) => historyEntries.find((entry) => entry.version === version),
}));

const lastSeen = ref('3.33.0');
const markSeen = vi.fn();

vi.stubGlobal('ref', ref);
vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
  if (key === 'whats-new-last-seen') {
    return lastSeen;
  }

  if (key === 'whats-new-settings-hydrated') {
    return ref(true);
  }

  return ref(typeof init === 'function' ? init() : undefined);
});
vi.stubGlobal('computed', computed);
vi.stubGlobal('useHead', vi.fn());
vi.stubGlobal('useTemplateRef', () => ref(null));
vi.stubGlobal('onMounted', (handler: () => void) => handler());
vi.stubGlobal('useWhatsNew', () => ({
  entries: computed(() => historyEntries),
  lastSeenVersion: lastSeen,
  markSeen,
}));

import WhatsNewPage from '../../app/pages/whats-new.vue';

describe("What's new page", () => {
  beforeEach(() => {
    markSeen.mockClear();
    lastSeen.value = '3.33.0';
  });

  it('should label newer versions as New and the running version as Installed', () => {
    const wrapper = mount(WhatsNewPage, {
      global: {
        stubs: {
          AppPageHeader: { template: '<div data-test="header" />' },
          UChangelogVersions: { template: '<div><slot /></div>' },
          UChangelogVersion: {
            props: ['title', 'date', 'badge'],
            template: '<div data-test="version" :data-badge="badge?.label">{{ title }}</div>',
          },
          UButton: true,
        },
      },
    });

    const versions = wrapper.findAll('[data-test="version"]');
    expect(versions).toHaveLength(2);
    expect(versions[0]?.attributes('data-badge')).toBe('New');
    expect(versions[1]?.attributes('data-badge')).toBe('Installed');
    expect(markSeen).toHaveBeenCalled();
  });
});