// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioMemoryMap } from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import type { RadioMemoryConfig } from '@springfield/ham-radio-api';
import { encodeMemoryMap } from '@springfield/ham-radio-utils';
import { MEMORY_MAP_EMPTY_U32 } from '../../app/utils/settings-empty-slot.ts';
import SettingsFieldGrid from '../../app/components/SettingsFieldGrid.vue';
import { layoutPlainSettingsFields } from '../../app/utils/settings-switch-groups.ts';

const freqField: RadioMemoryMapUiField = {
  path: 'fmRadioList.0.freq',
  structId: 'fmRadioList',
  fieldId: 'freq',
  arrayIndex: 0,
  ui: {
    group: 'fm-broadcasting',
    label: 'Frequency',
    widget: 'integer',
    scale: 1_000_000,
    unit: 'MHz',
    step: 0.1,
  },
  value: { kind: 'integer', min: 76_000_000, max: 108_000_000 },
};

const nameField: RadioMemoryMapUiField = {
  path: 'fmRadioList.0.name',
  structId: 'fmRadioList',
  fieldId: 'name',
  arrayIndex: 0,
  ui: { group: 'fm-broadcasting', label: 'Name', widget: 'text' },
  value: { kind: 'ascii', length: 16, pad: 0 },
};

const muteTimeField: RadioMemoryMapUiField = {
  path: 'fmAutoMuteReturnTime.seconds',
  structId: 'fmAutoMuteReturnTime',
  fieldId: 'seconds',
  ui: { group: 'fm', label: 'Auto Mute', widget: 'integer', scale: 1, step: 1 },
  value: { kind: 'integer', min: 1, max: 10 },
};

const fmMemoryConfig: RadioMemoryConfig = {
  chunkSize: 0,
  addressSize: 0,
  addressEndianness: 'big',
  segments: { settings: { startAddress: 0, endAddress: 0xffff } },
};

const fmMemoryMap: RadioMemoryMap = {
  version: '1.0.0',
  structs: [
    {
      id: 'fmRadioList',
      seek: 0,
      count: 10,
      stride: 24,
      emptyWhen: { equals: 255 },
      fields: [
        { id: 'freq', type: 'u32', value: freqField.value },
        { id: 'used', type: 'u8', value: { kind: 'integer', min: 0, max: 255 } },
        { id: 'name', type: 'u8', value: { kind: 'ascii', length: 16, pad: 0 } },
        { id: '_pad0', type: 'u8', reserved: true },
        { id: '_pad1', type: 'u8', reserved: true },
        { id: '_pad2', type: 'u8', reserved: true },
      ],
    },
  ],
};

describe('SettingsFieldGrid integer display scale', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('useAppearanceSettings', () => ({
      settingsFieldsGridStyle: ref({}),
      showMenuNumbers: ref(false),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should emit stored hertz when the user enters megahertz', async () => {
    const cells = layoutPlainSettingsFields([freqField]);
    let settings = { fmRadioList: [null] } as Record<string, unknown>;

    const wrapper = mount(SettingsFieldGrid, {
      props: {
        cells,
        settings,
        memoryMap: fmMemoryMap,
        changedPaths: [],
        helpByPath: new Map(),
        'onUpdate:settings': (next: typeof settings) => {
          settings = next;
        },
      },
      global: {
        stubs: {
          UFormField: {
            template: '<div><slot name="label" /><slot name="hint" /><slot /></div>',
          },
          UInputNumber: {
            props: ['modelValue'],
            template:
              '<button type="button" class="u-input-number" :data-value="modelValue" @click="$emit(\'update:modelValue\', 88.1)" />',
          },
          USelect: true,
          USwitch: true,
          UInput: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });

    expect(wrapper.text()).toContain('MHz');
    await wrapper.find('.u-input-number').trigger('click');
    expect(settings).toEqual({ fmRadioList: [{ freq: 88_100_000 }] });
  });

  it('should clear a used FM slot when the MHz input is emptied', async () => {
    const cells = layoutPlainSettingsFields([freqField]);
    let settings = {
      fmRadioList: [{ freq: 88_100_000, used: 0, name: 'TEST0' }],
    } as Record<string, unknown>;

    const wrapper = mount(SettingsFieldGrid, {
      props: {
        cells,
        settings,
        memoryMap: fmMemoryMap,
        changedPaths: [],
        helpByPath: new Map(),
        'onUpdate:settings': (next: typeof settings) => {
          settings = next;
        },
      },
      global: {
        stubs: {
          UFormField: {
            template: '<div><slot name="label" /><slot name="hint" /><slot /></div>',
          },
          UInputNumber: {
            props: ['modelValue'],
            template:
              '<button type="button" class="u-input-number clear" :data-value="modelValue" @click="$emit(\'update:modelValue\', null)" />',
          },
          USelect: true,
          USwitch: true,
          UInput: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });

    await wrapper.find('.u-input-number.clear').trigger('click');
    expect(settings).toEqual({
      fmRadioList: [{ freq: MEMORY_MAP_EMPTY_U32, used: 255, name: '' }],
    });
  });

  it('should program a sentinel slot to 88.1 MHz and set used to 0', async () => {
    const cells = layoutPlainSettingsFields([freqField]);
    let settings = {
      fmRadioList: [{ freq: MEMORY_MAP_EMPTY_U32, used: 255, name: '' }],
    } as Record<string, unknown>;

    const wrapper = mount(SettingsFieldGrid, {
      props: {
        cells,
        settings,
        memoryMap: fmMemoryMap,
        changedPaths: [],
        helpByPath: new Map(),
        'onUpdate:settings': (next: typeof settings) => {
          settings = next;
        },
      },
      global: {
        stubs: {
          UFormField: {
            template: '<div><slot name="label" /><slot name="hint" /><slot /></div>',
          },
          UInputNumber: {
            props: ['modelValue'],
            template:
              '<button type="button" class="u-input-number" :data-value="modelValue" @click="$emit(\'update:modelValue\', 88.1)" />',
          },
          USelect: true,
          USwitch: true,
          UInput: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });

    await wrapper.find('.u-input-number').trigger('click');
    expect(settings).toEqual({
      fmRadioList: [{ freq: 88_100_000, used: 0, name: '' }],
    });

    const image = new Uint8Array(48).fill(0xa5);
    const encoded = encodeMemoryMap(fmMemoryMap, settings as never, image, fmMemoryConfig);
    expect(encoded[0]).toBe(0xa0);
    expect(encoded[1]).toBe(0x4c);
    expect(encoded[2]).toBe(0x40);
    expect(encoded[3]).toBe(0x05);
    expect(encoded[4]).toBe(0x00);
  });

  it('should clear then program a used FM slot', async () => {
    const cells = layoutPlainSettingsFields([freqField]);
    let settings = {
      fmRadioList: [{ freq: 88_100_000, used: 0, name: 'TEST0' }],
    } as Record<string, unknown>;

    const wrapper = mount(SettingsFieldGrid, {
      props: {
        cells,
        settings,
        memoryMap: fmMemoryMap,
        changedPaths: [],
        helpByPath: new Map(),
        'onUpdate:settings': (next: typeof settings) => {
          settings = next;
        },
      },
      global: {
        stubs: {
          UFormField: {
            template: '<div><slot name="label" /><slot name="hint" /><slot /></div>',
          },
          UInputNumber: {
            props: ['modelValue'],
            template:
              '<button type="button" class="u-input-number clear" @click="$emit(\'update:modelValue\', null)" /><button type="button" class="u-input-number enter" @click="$emit(\'update:modelValue\', 88.1)" />',
          },
          USelect: true,
          USwitch: true,
          UInput: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });

    await wrapper.find('.u-input-number.clear').trigger('click');
    expect(settings).toEqual({
      fmRadioList: [{ freq: MEMORY_MAP_EMPTY_U32, used: 255, name: '' }],
    });

    await wrapper.setProps({ settings });
    await wrapper.find('.u-input-number.enter').trigger('click');
    expect(settings).toEqual({
      fmRadioList: [{ freq: 88_100_000, used: 0, name: '' }],
    });
  });

  it('should replace a null list slot with the sentinel when cleared again', async () => {
    const cells = layoutPlainSettingsFields([freqField]);
    let settings = { fmRadioList: [null] } as Record<string, unknown>;

    const wrapper = mount(SettingsFieldGrid, {
      props: {
        cells,
        settings,
        memoryMap: fmMemoryMap,
        changedPaths: [],
        helpByPath: new Map(),
        'onUpdate:settings': (next: typeof settings) => {
          settings = next;
        },
      },
      global: {
        stubs: {
          UFormField: {
            template: '<div><slot name="label" /><slot name="hint" /><slot /></div>',
          },
          UInputNumber: {
            props: ['modelValue'],
            template:
              '<button type="button" class="u-input-number clear" @click="$emit(\'update:modelValue\', null)" />',
          },
          USelect: true,
          USwitch: true,
          UInput: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });

    await wrapper.find('.u-input-number.clear').trigger('click');
    expect(settings).toEqual({
      fmRadioList: [{ freq: MEMORY_MAP_EMPTY_U32, used: 255, name: '' }],
    });

    await wrapper.setProps({ settings });
    await wrapper.find('.u-input-number.clear').trigger('click');
    expect(settings).toEqual({
      fmRadioList: [{ freq: MEMORY_MAP_EMPTY_U32, used: 255, name: '' }],
    });
  });

  it('should clear the name without emptying the FM slot', async () => {
    const cells = layoutPlainSettingsFields([freqField, nameField]);
    let settings = {
      fmRadioList: [{ freq: 88_100_000, used: 0, name: 'TEST0' }],
    } as Record<string, unknown>;

    const wrapper = mount(SettingsFieldGrid, {
      props: {
        cells,
        settings,
        memoryMap: fmMemoryMap,
        changedPaths: [],
        helpByPath: new Map(),
        'onUpdate:settings': (next: typeof settings) => {
          settings = next;
        },
      },
      global: {
        stubs: {
          UFormField: {
            template: '<div><slot name="label" /><slot name="hint" /><slot /></div>',
          },
          UInputNumber: {
            props: ['modelValue'],
            template: '<span class="freq" />',
          },
          UInput: {
            props: ['modelValue'],
            template:
              '<button type="button" class="name-input" @click="$emit(\'update:modelValue\', \'\')" />',
          },
          USelect: true,
          USwitch: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });

    await wrapper.find('.name-input').trigger('click');
    expect(settings).toEqual({
      fmRadioList: [{ freq: 88_100_000, used: 0, name: '' }],
    });
  });

  it('should ignore a scaled blank when the minimum is above zero', async () => {
    const muteMap: RadioMemoryMap = {
      version: '1.0.0',
      structs: [
        {
          id: 'fmAutoMuteReturnTime',
          seek: 0,
          fields: [{ id: 'seconds', type: 'u8', value: { kind: 'integer', min: 1, max: 10 } }],
        },
      ],
    };

    const cells = layoutPlainSettingsFields([muteTimeField]);
    let settings = { fmAutoMuteReturnTime: { seconds: 5 } } as Record<string, unknown>;

    const wrapper = mount(SettingsFieldGrid, {
      props: {
        cells,
        settings,
        memoryMap: muteMap,
        changedPaths: [],
        helpByPath: new Map(),
        'onUpdate:settings': (next: typeof settings) => {
          settings = next;
        },
      },
      global: {
        stubs: {
          UFormField: {
            template: '<div><slot name="label" /><slot name="hint" /><slot /></div>',
          },
          UInputNumber: {
            props: ['modelValue'],
            template:
              '<button type="button" class="u-input-number clear" @click="$emit(\'update:modelValue\', null)" />',
          },
          USelect: true,
          USwitch: true,
          UInput: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });

    await wrapper.find('.u-input-number.clear').trigger('click');
    expect(settings).toEqual({ fmAutoMuteReturnTime: { seconds: 5 } });
  });
});