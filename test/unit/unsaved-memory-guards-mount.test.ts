// @vitest-environment happy-dom
import { computed, defineComponent, ref, shallowRef, watch } from 'vue';

vi.stubGlobal('computed', computed);
vi.stubGlobal('shallowRef', shallowRef);
vi.stubGlobal('watch', watch);
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RadioReadDialog from '../../app/components/RadioReadDialog.vue';
import SavedRadiosPreference from '../../app/components/SavedRadiosPreference.vue';

const confirmReplaceUnsaved = vi.fn();
const confirmCloseDiscard = vi.fn();
const cardMemoryUnsaved = vi.fn();
const readFromRadio = vi.fn();
const closeCard = vi.fn();
const disconnect = vi.fn();
const clearCardSession = vi.fn();

vi.stubGlobal('useUnsavedMemoryConfirm', () => ({
  confirmReplaceUnsaved,
  confirmCloseDiscard,
  confirmQuitUnsaved: vi.fn(),
  pending: ref(undefined),
  cancel: vi.fn(),
  discard: vi.fn(),
}));

vi.stubGlobal('useRadio', () => ({
  readFromRadio,
  readOpen: ref(true),
  configurations: ref([{ id: { model: 'ht', manufacturer: 'Test', name: 'HT' }, serialConfig: {} }]),
  transferInFlight: ref(false),
  transferBusyPorts: ref([]),
  cardMemoryUnsaved,
  clearCardSession,
}));

vi.stubGlobal('useRadioBoard', () => ({
  transferCardId: ref('card-a'),
  clearTransfer: vi.fn(),
  cardById: () => ({ savedRadioId: 'card-a' }),
  closeCard,
}));

const savedRadios = ref([
  {
    id: 'card-a',
    name: 'Base',
    manufacturer: 'Test',
    model: 'ht',
    serialPort: '/dev/ttyUSB0',
    createdAt: 0,
    updatedAt: 0,
  },
]);

vi.stubGlobal('useSavedRadios', () => ({
  radios: savedRadios,
  saveRadio: vi.fn(),
  deleteRadio: vi.fn(),
  rememberSavedRadioPort: vi.fn(),
  radioById: (id: string) => savedRadios.value.find((radio) => radio.id === id),
}));

vi.stubGlobal('useStationAntennas', () => ({
  removeRadioAntennas: vi.fn(),
  stations: ref([]),
  store: ref({ antennas: [] }),
  syncRadioStationAntennas: vi.fn(),
}));

vi.stubGlobal('useAntennaSwr', () => ({
  store: ref({ version: 1, sweeps: [] }),
  removeSweepsForAntennas: vi.fn(),
}));

vi.stubGlobal('useAddSavedRadio', () => ({ addSavedRadio: vi.fn() }));
vi.stubGlobal('useCat', () => ({ disconnect }));
vi.stubGlobal('useAprs', () => ({ disconnect: vi.fn() }));
vi.stubGlobal('useCatPortLock', () => ({ lockedPorts: ref([]) }));
vi.stubGlobal('useToast', () => ({ add: vi.fn() }));

const UModal = defineComponent({
  name: 'UModal',
  props: {
    open: { type: Boolean, default: false },
    title: { type: String, default: '' },
    description: { type: String, default: '' },
  },
  emits: ['update:open'],
  template: '<div><slot name="footer" /></div>',
});

describe('unsaved memory UI guards', () => {
  beforeEach(() => {
    confirmReplaceUnsaved.mockReset();
    confirmCloseDiscard.mockReset();
    cardMemoryUnsaved.mockReset();
    readFromRadio.mockReset();
    closeCard.mockReset();
    disconnect.mockReset();
    clearCardSession.mockReset();
  });

  it('RadioReadDialog prompts before read when the card is dirty', async () => {
    cardMemoryUnsaved.mockReturnValue(true);
    confirmReplaceUnsaved.mockResolvedValue(false);

    const portDialog = defineComponent({
      name: 'RadioPortDialog',
      emits: ['confirm'],
      template: '<button data-testid="read" @click="$emit(\'confirm\', \'/dev/ttyUSB0\')" />',
    });

    const wrapper = mount(RadioReadDialog, {
      global: {
        stubs: {
          RadioPortDialog: portDialog,
        },
      },
    });

    await wrapper.get('[data-testid="read"]').trigger('click');
    await vi.waitFor(() => {
      expect(confirmReplaceUnsaved).toHaveBeenCalledOnce();
    });
    expect(readFromRadio).not.toHaveBeenCalled();
  });

  it('RadioReadDialog reads after discard is confirmed', async () => {
    cardMemoryUnsaved.mockReturnValue(true);
    confirmReplaceUnsaved.mockResolvedValue(true);

    const portDialog = defineComponent({
      name: 'RadioPortDialog',
      emits: ['confirm'],
      template: '<button data-testid="read" @click="$emit(\'confirm\', \'/dev/ttyUSB0\')" />',
    });

    const wrapper = mount(RadioReadDialog, {
      global: {
        stubs: {
          RadioPortDialog: portDialog,
        },
      },
    });

    await wrapper.get('[data-testid="read"]').trigger('click');
    await vi.waitFor(() => {
      expect(readFromRadio).toHaveBeenCalledOnce();
    });
  });

  it('RadioReadDialog skips the replace prompt when memory is clean', async () => {
    cardMemoryUnsaved.mockReturnValue(false);

    const portDialog = defineComponent({
      name: 'RadioPortDialog',
      emits: ['confirm'],
      template: '<button data-testid="read" @click="$emit(\'confirm\', \'/dev/ttyUSB0\')" />',
    });

    const wrapper = mount(RadioReadDialog, {
      global: {
        stubs: {
          RadioPortDialog: portDialog,
        },
      },
    });

    await wrapper.get('[data-testid="read"]').trigger('click');
    await vi.waitFor(() => {
      expect(readFromRadio).toHaveBeenCalledOnce();
    });
    expect(confirmReplaceUnsaved).not.toHaveBeenCalled();
  });

  it('SavedRadiosPreference omits the extra sentence when memory is clean', async () => {
    cardMemoryUnsaved.mockReturnValue(false);

    const wrapper = mount(SavedRadiosPreference, {
      global: {
        stubs: {
          UModal,
          UButton: true,
          SavedRadioEditor: true,
          AntennaStationPreference: true,
        },
      },
    });

    await wrapper.get('[aria-label="Remove radio"]').trigger('click');

    const modal = wrapper.findComponent(UModal);
    expect(modal.props('description')).not.toContain('unsaved memory edits');
  });

  it('SavedRadiosPreference mentions unsaved edits in the remove confirm text', async () => {
    cardMemoryUnsaved.mockReturnValue(true);

    const wrapper = mount(SavedRadiosPreference, {
      global: {
        stubs: {
          UModal,
          UButton: true,
          SavedRadioEditor: true,
          AntennaStationPreference: true,
        },
      },
    });

    await wrapper.get('[aria-label="Remove radio"]').trigger('click');

    const modal = wrapper.findComponent(UModal);
    expect(modal.props('description')).toContain('unsaved memory edits');
  });

});
