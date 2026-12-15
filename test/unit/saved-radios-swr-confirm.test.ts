// @vitest-environment happy-dom
import { computed, ref, shallowRef, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SavedRadiosPreference from '../../app/components/SavedRadiosPreference.vue';

vi.stubGlobal('computed', computed);
vi.stubGlobal('shallowRef', shallowRef);
vi.stubGlobal('watch', watch);

vi.stubGlobal('useSavedRadios', () => ({
  radios: ref([
    {
      id: 'radio-a',
      name: 'HT',
      manufacturer: 'Test',
      model: 'ht',
      serialPort: '/dev/ttyUSB0',
      createdAt: 0,
      updatedAt: 0,
    },
  ]),
  saveRadio: vi.fn(),
  deleteRadio: vi.fn(),
}));

vi.stubGlobal('useAddSavedRadio', () => ({ addSavedRadio: vi.fn() }));

vi.stubGlobal('useStationAntennas', () => ({
  removeRadioAntennas: vi.fn(),
  stations: ref([]),
  store: ref({
    antennas: [{ id: 'whip-1', radioId: 'radio-a', nickname: 'Whip' }],
  }),
  syncRadioStationAntennas: vi.fn(),
}));

vi.stubGlobal('useAntennaSwr', () => ({
  store: ref({
    version: 1,
    sweeps: [
      { id: 's1', antennaId: 'whip-1', date: '2026-12-01', readings: [], createdAt: 0, updatedAt: 0 },
      { id: 's2', antennaId: 'whip-1', date: '2026-12-02', readings: [], createdAt: 0, updatedAt: 0 },
    ],
  }),
}));

vi.stubGlobal('useRadio', () => ({
  cardMemoryUnsaved: () => false,
  clearCardSession: vi.fn(),
  configurations: ref([]),
}));

vi.stubGlobal('useRadioBoard', () => ({ cardById: () => undefined, closeCard: vi.fn() }));
vi.stubGlobal('useCat', () => ({ disconnect: vi.fn() }));
vi.stubGlobal('useAprs', () => ({ disconnect: vi.fn() }));
vi.stubGlobal('useCatPortLock', () => ({ lockedPorts: ref([]) }));

const UModal = {
  name: 'UModal',
  props: ['description'],
  template: '<div class="modal-desc">{{ description }}</div>',
};

describe('SavedRadiosPreference SWR confirm', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('should mention sweeps in the first sentence', async () => {
    const wrapper = mount(SavedRadiosPreference, {
      global: {
        stubs: {
          SavedRadioEditor: true,
          AntennaStationPreference: true,
          UButton: true,
          UIcon: true,
          UModal,
        },
      },
    });

    await wrapper.get('[aria-label="Remove radio"]').trigger('click');

    expect(wrapper.find('.modal-desc').text()).toContain('Remove HT and the antennas mounted on it and its 2 SWR sweeps?');
    expect(wrapper.find('.modal-desc').text()).not.toMatch(/installed\. and its/);
  });
});
