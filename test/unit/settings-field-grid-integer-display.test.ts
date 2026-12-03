// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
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
});