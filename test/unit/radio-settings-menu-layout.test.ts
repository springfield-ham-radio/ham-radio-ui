// @vitest-environment happy-dom
import { computed, ref, useTemplateRef, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioMemoryMap, RadioMemoryMapField, RadioMemoryMapGroup } from '@springfield/ham-radio-api';
import RadioSettingsForm from '../../app/components/RadioSettingsForm.vue';
import SettingsFieldGrid from '../../app/components/SettingsFieldGrid.vue';
import { useScrolledShadow } from '../../app/composables/useScrolledShadow.ts';

function field(
  id: string,
  label: string,
  menu: number,
  extra: { subgroup?: string; widget?: 'switch' | 'select'; description?: string } = {},
): RadioMemoryMapField {
  const widget = extra.widget ?? 'switch';

  return {
    id,
    type: widget === 'switch' ? 'bits' : 'u8',
    ...(widget === 'switch' ? { width: 1, value: { kind: 'boolean' } } : { value: { kind: 'enum', values: ['A', 'B'] } }),
    ui: {
      group: 'keys',
      label,
      widget,
      menu: { number: menu, code: 'CODE' },
      ...(extra.subgroup ? { subgroup: extra.subgroup } : {}),
      ...(extra.description ? { description: extra.description } : {}),
    },
  } as RadioMemoryMapField;
}

function memoryMap(group: Partial<RadioMemoryMapGroup>): RadioMemoryMap {
  return {
    version: '1.0.0',
    groups: [{ id: 'keys', label: 'Keys', groups: [{ id: 'extra', label: 'Extra heading' }], ...group }],
    structs: [
      {
        id: 'settings',
        seek: 0,
        fields: [
          field('lockA', 'Lock A', 1),
          field('lockB', 'Lock B', 1),
          field('beep', 'Beep', 2, { subgroup: 'extra', widget: 'select', description: 'Key beep.' }),
        ],
      },
    ],
  };
}

function mountForm(map: RadioMemoryMap) {
  return mount(RadioSettingsForm, {
    props: { memoryMap: map, settings: { settings: { lockA: true, lockB: false, beep: 'A' } } },
    global: {
      components: { SettingsFieldGrid },
      stubs: {
        UIcon: true,
        USelect: { template: '<select class="select-control" />' },
        UAlert: true,
        UBadge: true,
        UTooltip: true,
        UInputNumber: true,
        UInput: true,
        USwitch: { template: '<input type="checkbox" class="switch-control" />' },
        UFormField: {
          props: ['label'],
          template: '<div class="form-field" :data-label="label"><slot name="label" /><slot name="hint" /><slot /></div>',
        },
        HelpTooltip: {
          props: ['menu', 'text'],
          template: '<span class="help-tooltip" :data-menu="menu ?? \'\'" :data-text="text ?? \'\'" />',
        },
      },
    },
  });
}

describe('RadioSettingsForm menu layout', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useScrolledShadow', useScrolledShadow);
    vi.stubGlobal('useAppearanceSettings', () => ({
      settingsFieldsGridStyle: ref({ '--settings-columns': '3' }),
      showMenuNumbers: ref(false),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('draws a menu group as one section with every field once, plain controls and no subgroup heading', () => {
    const wrapper = mountForm(memoryMap({ layout: 'menu' }));
    const labels = wrapper.findAll('.form-field').map((node) => node.attributes('data-label'));

    expect(wrapper.findAll('section')).toHaveLength(1);
    expect(wrapper.text()).not.toContain('Extra heading');
    expect(labels).toEqual(['Lock A', 'Lock B', 'Beep']);
    expect(wrapper.findAll('.switch-control')).toHaveLength(2);
    expect(wrapper.find('.settings-fields-grid').attributes('style')).toContain('--settings-columns: 1');
  });

  it('drops the Menu line from help in a menu group and keeps the description', () => {
    const help = mountForm(memoryMap({ layout: 'menu' })).find('.help-tooltip');

    expect(help.attributes('data-menu')).toBe('');
    expect(help.attributes('data-text')).toBe('Key beep.');
  });

  it('keeps the normal grid for a group without layout', () => {
    const wrapper = mountForm(memoryMap({}));
    const sections = wrapper.findAll('section');

    expect(sections).toHaveLength(2);
    expect(wrapper.text()).toContain('Extra heading');
    expect(wrapper.findAll('.form-field').map((node) => node.attributes('data-label'))).toEqual(['1 CODE', 'Beep']);
    expect(wrapper.find('.settings-fields-grid').attributes('style')).toContain('--settings-columns: 3');
    expect(wrapper.findAll('.help-tooltip').at(-1)?.attributes('data-menu')).toBe('Menu 2 · CODE');
  });
});
