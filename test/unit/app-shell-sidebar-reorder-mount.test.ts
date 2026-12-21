// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../app/composables/useCardConnectionLookup.ts', () => ({
  useCardConnectionLookup: () => ref(new Map()),
  buildCardConnectionStatus: () => ({ state: 'disconnected' }),
}));

import AppShellSidebar from '../../app/components/shell/AppShellSidebar.vue';
import { reorderCardIds } from '../../app/utils/radio-board-reorder.ts';

const route = { path: '/', params: {} };
const cards = ref([
  { id: 'radio-a', savedRadioId: 'saved-a' },
  { id: 'radio-b', savedRadioId: 'saved-b' },
]);
const radios = ref([
  {
    id: 'saved-a',
    name: "Bryan's HT",
    manufacturer: 'BaoFeng',
    model: 'uv-5r',
    serialPort: '/dev/a',
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'saved-b',
    name: 'Mobile',
    manufacturer: 'Kenwood',
    model: 'tm-d710a',
    serialPort: '/dev/b',
    createdAt: 0,
    updatedAt: 0,
  },
]);

describe('AppShellSidebar grip reorder', () => {
  const reorderCards = vi.fn((draggedId: string, targetId: string) => {
    const next = reorderCardIds(
      cards.value.map((card) => card.id),
      draggedId,
      targetId,
      true,
    );

    if (!next) {
      return;
    }

    const byId = new Map(cards.value.map((card) => [card.id, card]));
    cards.value = next.map((id) => byId.get(id)!);
  });

  beforeEach(() => {
    reorderCards.mockClear();
    cards.value = [
      { id: 'radio-a', savedRadioId: 'saved-a' },
      { id: 'radio-b', savedRadioId: 'saved-b' },
    ];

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
      focusedCardId: ref('radio-a'),
      isVisible: () => true,
      reorderCards,
      moveCardInSidebarOrder: vi.fn(),
    }));
    vi.stubGlobal('useSavedRadios', () => ({ radios }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      cardMemoryUnsavedCount: () => 0,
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

  it('reorders open radios when dragging the grip over another row', async () => {
    const wrapper = mount(AppShellSidebar, {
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

    const rows = wrapper.element.querySelectorAll('[data-sidebar-radio-id]');
    expect(rows.length).toBe(2);

    const grip = wrapper.find('.v4-sidebar-radio-grip').element as HTMLElement;
    const rowA = rows[0] as HTMLElement;
    const rowB = rows[1] as HTMLElement;

    rowA.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 200,
      bottom: 40,
      width: 200,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    rowB.getBoundingClientRect = () => ({
      left: 0,
      top: 48,
      right: 200,
      bottom: 88,
      width: 200,
      height: 40,
      x: 0,
      y: 48,
      toJSON: () => ({}),
    });
    grip.getBoundingClientRect = () => ({
      left: 0,
      top: 4,
      right: 16,
      bottom: 20,
      width: 16,
      height: 16,
      x: 0,
      y: 4,
      toJSON: () => ({}),
    });

    grip.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId: 42,
        clientX: 8,
        clientY: 8,
        buttons: 1,
      }),
    );

    window.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        pointerId: 42,
        clientX: 40,
        clientY: 68,
      }),
    );

    window.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        pointerId: 42,
        clientX: 40,
        clientY: 68,
      }),
    );

    expect(reorderCards).toHaveBeenCalledWith('radio-a', 'radio-b', true);
    expect(cards.value.map((card) => card.id)).toEqual(['radio-b', 'radio-a']);

    wrapper.unmount();
  });
});
