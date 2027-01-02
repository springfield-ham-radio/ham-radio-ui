// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioMemoryMap, RadioSettings } from '@springfield/ham-radio-api';
import { collectMemoryMapUiFields } from '@springfield/ham-radio-utils';
import SettingsFieldGrid from '../../app/components/SettingsFieldGrid.vue';
import { layoutMenuItems } from '../../app/utils/settings-menu-layout.ts';
import { settingsFieldHelp } from '../../app/utils/settings-field-help.ts';

const menuMap: RadioMemoryMap = {
  version: '1.0.0',
  groups: [
    {
      id: 'keys',
      label: 'Keys',
      layout: 'menu',
      menuItems: [
        { number: 1, label: 'Key Lock' },
        { number: 10, label: 'Long Press Time', placeholder: 'notDecoded' },
        { number: 2, label: 'GNSS Info', placeholder: 'noSetting' },
      ],
    },
  ],
  structs: [
    {
      id: 'settings',
      seek: 0,
      fields: [
        {
          id: 'lock',
          type: 'bits',
          width: 1,
          value: { kind: 'boolean' },
          ui: { group: 'keys', label: 'Key Lock', widget: 'switch', menu: { number: 1 }, order: 1 },
        },
        {
          id: 'delay',
          type: 'u8',
          value: { kind: 'integer', min: 0, max: 60 },
          ui: {
            group: 'keys',
            label: 'Delay Time',
            widget: 'integer',
            menu: { number: 1, code: 'LOCK' },
            order: 2,
            description: 'Seconds before auto lock.',
          },
        },
      ],
    },
  ],
};

function mountMenuGrid(showMenuNumbers: boolean) {
  const fields = collectMemoryMapUiFields(menuMap);
  const rows = layoutMenuItems(fields, menuMap.groups![0]!.menuItems!);
  const helpByPath = new Map<string, NonNullable<ReturnType<typeof settingsFieldHelp>>>();

  for (const field of fields) {
    const help = settingsFieldHelp(field, { omitMenuLabel: true });

    if (help) {
      helpByPath.set(field.path, help);
    }
  }

  vi.stubGlobal('useAppearanceSettings', () => ({
    settingsFieldsGridStyle: ref({ '--settings-columns': '3' }),
    showMenuNumbers: ref(showMenuNumbers),
  }));

  return mount(SettingsFieldGrid, {
    props: {
      cells: [],
      menuRows: rows,
      settings: { settings: { lock: true, delay: 5 } } as RadioSettings,
      changedPaths: [],
      helpByPath,
    },
    global: {
      stubs: {
        UFormField: {
          props: ['label', 'ui'],
          template:
            '<div class="form-field" :class="$attrs.class" :data-label="label"><slot name="label" /><slot name="hint" /><div :class="ui?.container"><slot /></div></div>',
        },
        UInputNumber: { template: '<input class="integer-control" />' },
        USelect: true,
        USwitch: { template: '<input type="checkbox" class="switch-control" />' },
        UInput: true,
        UBadge: true,
        UTooltip: true,
        HelpTooltip: {
          props: ['menu', 'text'],
          template: '<span class="help-tooltip" :data-menu="menu ?? \'\'" />',
        },
      },
    },
  });
}

describe('SettingsFieldGrid menu layout', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('forces one column even when the appearance preference is three', () => {
    const wrapper = mountMenuGrid(false);
    const style = wrapper.find('.settings-fields-grid').attributes('style') ?? '';

    expect(style).toContain('--settings-columns');
    expect(style).toContain('1');
    expect(style).not.toContain('3');
  });

  it('always shows menu numbers when show menu numbers is off', () => {
    const wrapper = mountMenuGrid(false);
    const numbers = wrapper.findAll('[class*="font-mono"]').map((node) => node.text());

    expect(numbers).toContain('1');
    expect(numbers).toContain('10');
  });

  it('caps the control column of menu fields, switch rows included', () => {
    const wrapper = mountMenuGrid(false);
    const [lock, delay] = wrapper.findAll('.form-field');

    expect(lock?.attributes('data-label')).toBe('Key Lock');
    expect(lock?.classes()).toContain('settings-menu-switch');
    expect(delay?.attributes('data-label')).toBe('Delay Time');
    expect(delay?.find('.settings-menu-control').exists()).toBe(true);
  });

  it('does not show numbers on indented children', () => {
    const wrapper = mountMenuGrid(true);
    const child = wrapper.find('.settings-menu-child');

    expect(child.exists()).toBe(true);
    expect(child.attributes('data-label')).toBe('Delay Time');
    expect(child.classes()).toContain('ps-6');
    expect(child.find('[class*="font-mono"]').exists()).toBe(false);
  });

  it('renders placeholder rows as number and label, with Not decoded yet only for notDecoded', () => {
    const wrapper = mountMenuGrid(false);
    const items = wrapper.findAll('[data-test="settings-menu-item"]').map((node) => ({
      text: node.findAll('span').map((span) => span.text()),
      classes: node.classes(),
    }));

    expect(items.map((item) => item.text)).toEqual([
      ['2', 'GNSS Info'],
      ['10', 'Long Press Time', 'Not decoded yet'],
    ]);
    expect(items.every((item) => !item.classes.some((name) => name.startsWith('opacity')))).toBe(true);
  });
});
