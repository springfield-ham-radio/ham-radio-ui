// @vitest-environment happy-dom
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vueuse/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vueuse/core')>();
  const { ref } = await import('vue');

  return {
    ...actual,
    useElementSize: () => ({
      width: ref(280),
      height: ref(0),
    }),
  };
});

import RadioCardSessionControl from '../../app/components/RadioCardSessionControl.vue';
import { CONNECTION_BADGE_COMPACT_BELOW_PX } from '../../app/utils/connection-status.ts';

describe('Radio card header compact badge', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useState', (key: string, init?: () => unknown) =>
      ref(typeof init === 'function' ? init() : undefined),
    );
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      menuCaptureActive: () => true,
      cancelTransfer: vi.fn(),
      progressOpen: ref(false),
      progressKind: ref(undefined),
      transferInFlight: ref(false),
      savedRadio: ref({ id: 'radio-1' }),
    }));
    vi.stubGlobal('useRadioBoard', () => ({
      cardById: () => undefined,
      setCatPort: vi.fn(),
    }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: () => ({
        id: 'radio-1',
        name: 'Home',
        model: 'tm-d710a',
        serialPort: '/dev/ttyUSB0',
        baudRate: 19200,
      }),
      rememberSavedRadioPort: vi.fn(),
    }));
    vi.stubGlobal('useRadioWorkspaceTabRegistry', () => ({
      activeTabFor: () => 'cat',
      requestActiveTab: vi.fn(),
      setActiveTab: vi.fn(),
    }));
    vi.stubGlobal('useCat', () => ({
      liveRadios: ref([]),
      connecting: ref(false),
      error: ref(null),
      failedConnectPort: ref(undefined),
      connect: vi.fn(),
      disconnect: vi.fn(),
      lockedPorts: ref([]),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should pass compactBadge at 280px on the card header threshold', async () => {
    expect(CONNECTION_BADGE_COMPACT_BELOW_PX).toBe(352);

    const wrapper = mount(RadioCardSessionControl, {
      props: {
        radioId: 'radio-1',
        serialPort: '/dev/ttyUSB0',
        compactBadge: true,
        compactAction: true,
      },
      global: {
        stubs: {
          ConnectionStatusBadge: {
            props: ['variant'],
            template: '<span data-test="variant">{{ variant }}</span>',
          },
          HelpTooltip: true,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
          RadioPortDialog: true,
        },
      },
    });

    await nextTick();

    expect(wrapper.find('[data-test="variant"]').text()).toBe('compact');
  });
});