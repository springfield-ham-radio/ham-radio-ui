// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CatSessionPanel from '../../app/components/CatSessionPanel.vue';
import type { CatLiveRadio } from '../../app/composables/useCat';
import { createCatSerialLog } from '../../app/utils/cat-serial-log.ts';

const liveRadio: CatLiveRadio = {
  port: '/dev/ttyUSB0',
  busy: false,
  error: null,
  radio: {
    name: 'TM-D710A',
    manufacturer: 'Kenwood',
    model: 'tm-d710a',
  },
  status: {
    radioIdentity: 'TM-D710',
    dualBand: true,
    modes: ['FM'],
    powers: ['HIGH'],
    vfos: [],
    controlBand: 0,
    transmitting: false,
  },
  serialLog: createCatSerialLog().snapshot(),
};

describe('CatSessionPanel header actions', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should hide Disconnect when showDisconnect is false (card with a radio id)', () => {
    const wrapper = mount(CatSessionPanel, {
      props: {
        radio: liveRadio,
        showDisconnect: false,
      },
      global: {
        stubs: {
          UAlert: true,
          UButton: true,
          CatVfoCard: true,
        },
      },
    });

    expect(wrapper.findComponent({ name: 'UButton' }).exists()).toBe(false);
  });

  it('should use the unplug icon on panel Disconnect', () => {
    const wrapper = mount(CatSessionPanel, {
      props: {
        radio: liveRadio,
        showDisconnect: true,
      },
      global: {
        stubs: {
          UAlert: true,
          UButton: {
            props: ['icon'],
            template: '<button data-test="disconnect" :data-icon="icon" />',
          },
          CatVfoCard: true,
        },
      },
    });

    expect(wrapper.find('[data-test="disconnect"]').attributes('data-icon')).toBe('i-lucide-unplug');
  });
});
