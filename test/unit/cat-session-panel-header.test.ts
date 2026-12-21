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
    vfos: [
      {
        band: 0,
        label: 'A',
        frequencyHz: 146_520_000,
        mode: 'FM',
        power: 'High',
        modes: ['FM'],
      },
    ],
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

  it('should render VFO cards without a panel-level disconnect control', () => {
    const wrapper = mount(CatSessionPanel, {
      props: {
        radio: liveRadio,
        bandControlSupported: true,
        stepHz: 12_500,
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
    expect(wrapper.findAllComponents({ name: 'CatVfoCard' })).toHaveLength(1);
  });
});
