// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../app/composables/useCardConnectionLookup.ts', () => ({
  useCardConnectionLookup: () => ref(new Map()),
  buildCardConnectionStatus: () => ({ state: 'disconnected' }),
}));

import AppShellSidebar from '../../app/components/shell/AppShellSidebar.vue';

const route = { path: '/', params: {} };
const cards = ref([{ id: 'radio-home', savedRadioId: 'saved-home' }]);
const radios = ref([
  {
    id: 'saved-home',
    name: 'Home',
    manufacturer: 'Kenwood',
    model: 'tm-d710a',
    serialPort: '/dev/home',
    createdAt: 0,
    updatedAt: 0,
  },
]);

describe('AppShellSidebar pending-change badge', () => {
  let unsavedByCardId: Record<string, number>;

  beforeEach(() => {
    unsavedByCardId = { 'radio-home': 2 };

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('useRouter', () => ({ push: vi.fn() }));
    vi.stubGlobal('useRoute', () => route);
    vi.stubGlobal('useShellSidebar', () => ({ collapsed: ref(false), toggle: vi.fn() }));
    vi.stubGlobal('useCommandPalette', () => ({ show: vi.fn() }));
    vi.stubGlobal('useDeveloperPanels', () => ({ panels: ref({ driverDevelopment: false, snifferTab: false }) }));
    vi.stubGlobal('useSnifferLocalCaptureState', () => ({ capturing: ref(false) }));
    const stateByKey = new Map<string, ReturnType<typeof ref>>();
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      const existing = stateByKey.get(key);

      if (existing) {
        return existing;
      }

      const created = ref(typeof init === 'function' ? init() : undefined);
      stateByKey.set(key, created);
      return created;
    });
    vi.stubGlobal('useRadioBoard', () => ({
      cards,
      hiddenIds: ref([]),
      soloRestoreIds: ref(null),
      selectCardFromSidebar: vi.fn(),
      toggleCardVisibility: vi.fn(),
      soloCard: vi.fn(),
      focusedCardId: ref('radio-home'),
      isVisible: () => true,
      reorderCards: vi.fn(),
      moveCardInSidebarOrder: vi.fn(),
    }));
    vi.stubGlobal('useSavedRadios', () => ({ radios }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      cardMemoryUnsavedCount: (cardId: string) => unsavedByCardId[cardId] ?? 0,
    }));
    vi.stubGlobal('runtimePlatform', () => 'macos');
    vi.stubGlobal('isTauriRuntime', () => true);
    vi.stubGlobal('APP_NAME', 'Ham Radio UI');
    vi.stubGlobal('APP_VERSION', '0.0.0-test');
    vi.stubGlobal('APP_COMMIT', 'test');
    vi.stubGlobal('IS_RELEASE_BUILD', false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountSidebar() {
    return mount(AppShellSidebar, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          UIcon: true,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
        },
      },
      attachTo: document.body,
    });
  }

  it('places the unsaved pill on the name row without absolute positioning', () => {
    const wrapper = mountSidebar();
    const row = wrapper.find('[data-sidebar-radio-id="radio-home"]');
    const main = row.find('.v4-sidebar-open-radio-main');
    const nameLine = main.find('.flex.min-w-0.items-center.gap-1');
    const badge = nameLine.find('.v4-sidebar-open-radio-unsaved');

    expect(nameLine.text()).toContain('Home');
    expect(badge.exists()).toBe(true);
    expect(badge.text()).toContain('2');
    expect(getComputedStyle(badge.element).position).not.toBe('absolute');

    const actions = row.find('.v4-sidebar-open-radio-actions');
    const trailing = row.find('.v4-sidebar-open-radio-trailing');
    expect(actions.exists()).toBe(true);
    expect(trailing.exists()).toBe(true);
    expect(main.element.contains(badge.element)).toBe(true);
    expect(trailing.element.contains(badge.element)).toBe(false);

    wrapper.unmount();
  });

  it('hides the unsaved pill when there are no pending changes', () => {
    unsavedByCardId = { 'radio-home': 0 };
    const wrapper = mountSidebar();

    expect(wrapper.find('.v4-sidebar-open-radio-unsaved').exists()).toBe(false);

    wrapper.unmount();
  });
});
