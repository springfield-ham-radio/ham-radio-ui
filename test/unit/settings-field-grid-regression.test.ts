// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioMemoryMap, RadioMemoryMapField, RadioSettings } from '@springfield/ham-radio-api';
import { collectMemoryMapUiFields } from '@springfield/ham-radio-utils';
import SettingsFieldGrid from '../../app/components/SettingsFieldGrid.vue';
import { collectMemoryMapUiGroups, fieldSubgroup } from '../../app/utils/settings-groups.ts';
import { layoutSettingsSection } from '../../app/utils/settings-layout.ts';
import { layoutSettingsFields } from '../../app/utils/settings-switch-groups.ts';
import { settingsFieldHelp } from '../../app/utils/settings-field-help.ts';
import { digestSettingsLayoutCells } from './helpers/settings-grid-digest.ts';
import tmD710Map from '../fixtures/kenwood/tm-d710a-settings.json' with { type: 'json' };
import uv5rMap from '../fixtures/baofeng/uv5r-settings.json' with { type: 'json' };

function sectionFields(memoryMap: RadioMemoryMap, groupId: string) {
  const group = collectMemoryMapUiGroups(memoryMap).find((entry) => entry.id === groupId);

  expect(group).toBeDefined();

  if (!group) {
    return [];
  }

  const fields = [...group.fields];

  for (const subgroup of group.groups) {
    fields.push(...subgroup.fields);
  }

  return fields;
}

function digestMemoryMapGroups(memoryMap: RadioMemoryMap): Record<string, string[]> {
  const digests: Record<string, string[]> = {};

  for (const entry of collectMemoryMapUiGroups(memoryMap)) {
    const sections: { id: string; fields: ReturnType<typeof collectMemoryMapUiFields> }[] = [];

    if (entry.groups.length === 0) {
      sections.push({ id: entry.id, fields: entry.fields });
    } else {
      const ungrouped = entry.fields.filter((field) => !fieldSubgroup(field));

      if (ungrouped.length > 0) {
        sections.push({ id: `${entry.id}-ungrouped`, fields: ungrouped });
      }

      for (const subgroup of entry.groups) {
        sections.push({ id: `${entry.id}/${subgroup.id}`, fields: subgroup.fields });
      }
    }

    for (const section of sections) {
      digests[section.id] = digestSettingsLayoutCells(layoutSettingsSection(section.fields));
    }
  }

  return digests;
}

function switchField(
  id: string,
  label: string,
  menuNumber: number,
  options: { order?: number; widget?: 'switch' | 'select' | 'text' } = {},
): RadioMemoryMapField {
  const widget = options.widget ?? 'switch';

  return {
    id,
    type: widget === 'text' ? 'u8' : widget === 'select' ? 'u8' : 'bits',
    width: widget === 'switch' ? 1 : undefined,
    value:
      widget === 'text'
        ? { kind: 'ascii', length: 8 }
        : widget === 'select'
          ? { kind: 'enum', values: ['A', 'B'] }
          : { kind: 'boolean' },
    ui: {
      group: 'sample',
      label,
      widget,
      menu: { number: menuNumber, code: 'CODE' },
      ...(options.order === undefined ? {} : { order: options.order }),
    },
  } as RadioMemoryMapField;
}

describe('settings field grid regression', () => {
  it('matches the TM-D710A settings layout digest', () => {
    expect(digestMemoryMapGroups(tmD710Map as RadioMemoryMap)).toMatchSnapshot();
  });

  it('matches the UV-5R settings layout digest', () => {
    expect(digestMemoryMapGroups(uv5rMap as RadioMemoryMap)).toMatchSnapshot();
  });

  it('keeps TM-D710A-style menu 101 as separate mixed-widget cells', () => {
    const map: RadioMemoryMap = {
      version: '1.0.0',
      groups: [{ id: 'radio', label: 'Radio' }],
      structs: [
        {
          id: 'settings',
          seek: 0,
          fields: [
            switchField('enable', 'Password enabled', 998),
            switchField('password', 'Password', 998, { widget: 'text' }),
            switchField('stepA', 'Tuning step A', 101, { widget: 'select' }),
            switchField('stepB', 'Tuning step B', 101, { widget: 'select' }),
          ],
        },
      ],
    };
    const fields = collectMemoryMapUiFields(map).filter((field) => field.ui.menu?.number === 101);
    const cells = layoutSettingsFields(fields);

    expect(cells).toHaveLength(2);
    expect(cells.every((cell) => cell.kind === 'field')).toBe(true);
  });

  it('keeps TM-D710A-style menu 998 as separate mixed-widget cells', () => {
    const map: RadioMemoryMap = {
      version: '1.0.0',
      groups: [{ id: 'radio', label: 'Radio' }],
      structs: [
        {
          id: 'settings',
          seek: 0,
          fields: [switchField('enable', 'Password enabled', 998), switchField('password', 'Password', 998, { widget: 'text' })],
        },
      ],
    };
    const cells = layoutSettingsFields(collectMemoryMapUiFields(map));

    expect(cells).toHaveLength(2);
    expect(cells.every((cell) => cell.kind === 'field')).toBe(true);
  });

  it('folds TM-D710A-style menu 110 boolean switches', () => {
    const map: RadioMemoryMap = {
      version: '1.0.0',
      groups: [{ id: 'radio', label: 'Radio' }],
      structs: [
        {
          id: 'settings',
          seek: 0,
          fields: [
            switchField('wxA', 'WX alert A-band', 110, { order: 1 }),
            switchField('wxB', 'WX alert B-band', 110, { order: 2 }),
          ],
        },
      ],
    };
    const folded = layoutSettingsFields(collectMemoryMapUiFields(map))[0];

    expect(folded?.kind).toBe('switches');

    if (folded?.kind === 'switches') {
      expect(folded.group.menuNumber).toBe(110);
    }
  });

  it('keeps UV-5R-style repeated menu numbers as separate cells', () => {
    const map: RadioMemoryMap = {
      version: '1.0.0',
      groups: [{ id: 'radio', label: 'Radio' }],
      structs: [
        {
          id: 'settings',
          seek: 0,
          fields: [
            switchField('vfoAMhz', 'VFO A step', 4, { widget: 'select' }),
            switchField('vfoBMhz', 'VFO B step', 4, { widget: 'select' }),
          ],
        },
      ],
    };
    const cells = layoutSettingsFields(collectMemoryMapUiFields(map));

    expect(cells).toHaveLength(2);
    expect(cells.every((cell) => cell.kind === 'field')).toBe(true);
  });

  it('honors the three-column appearance preference outside menu groups', () => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('useAppearanceSettings', () => ({
      settingsFieldsGridStyle: ref({ '--settings-columns': '3' }),
      showMenuNumbers: ref(false),
    }));

    const field = collectMemoryMapUiFields({
    version: '1.0.0',
    groups: [{ id: 'radio', label: 'Radio' }],
    structs: [
      {
        id: 'block',
        seek: 0,
        fields: [switchField('a', 'Alpha', 1), switchField('b', 'Beta', 2, { widget: 'select' })],
      },
    ],
  } as RadioMemoryMap)[0]!;

    const wrapper = mount(SettingsFieldGrid, {
      props: {
        cells: layoutSettingsSection([field]),
        settings: { block: { a: false, b: 'A' } } as RadioSettings,
        changedPaths: [],
        helpByPath: new Map(),
      },
      global: gridMountStubs(),
    });

    const style = wrapper.find('.settings-fields-grid').attributes('style') ?? '';

    expect(style).toContain('--settings-columns');
    expect(style).toContain('3');
    vi.unstubAllGlobals();
  });
});

function gridMountStubs() {
  return {
    stubs: {
      UFormField: {
        props: ['label'],
        template:
          '<div class="form-field" :data-label="label"><slot name="label" /><slot name="hint" /><slot /></div>',
      },
      UInputNumber: { template: '<input />' },
      USelect: { template: '<select />' },
      USwitch: { template: '<input type="checkbox" />' },
      UInput: { template: '<input />' },
      UBadge: true,
      UTooltip: true,
      HelpTooltip: {
        props: ['menu', 'text'],
        template: '<span class="help-tooltip" :data-menu="menu ?? \'\'" :data-text="text ?? \'\'" />',
      },
    },
  };
}

describe('settings field grid rendered digest', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('useAppearanceSettings', () => ({
      settingsFieldsGridStyle: ref({ '--settings-columns': '2' }),
      showMenuNumbers: ref(false),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('matches rendered TM-D710A channel subgroup HTML digest', () => {
    const fields = sectionFields(tmD710Map as RadioMemoryMap, 'vfo').filter(
      (field) => fieldSubgroup(field) === 'channel',
    );
    expect(renderedGridDigest(fields)).toMatchSnapshot();
  });

  it('matches rendered UV-5R VFO subgroup HTML digest', () => {
    const fields = sectionFields(uv5rMap as RadioMemoryMap, 'advanced').filter(
      (field) => fieldSubgroup(field) === 'vfo',
    );
    expect(renderedGridDigest(fields)).toMatchSnapshot();
  });
});

function renderedGridDigest(fields: ReturnType<typeof collectMemoryMapUiFields>) {
  const help = new Map<string, ReturnType<typeof settingsFieldHelp>>();

  for (const field of fields) {
    const fieldHelp = settingsFieldHelp(field);

    if (fieldHelp) {
      help.set(field.path, fieldHelp);
    }
  }

  const wrapper = mount(SettingsFieldGrid, {
    props: {
      cells: layoutSettingsSection(fields),
      settings: {} as RadioSettings,
      changedPaths: [],
      helpByPath: help,
    },
    global: gridMountStubs(),
  });

  return wrapper
    .findAll('.form-field')
    .map((node) => {
      const mono = node.find('[class*="font-mono"]');
      const label = mono.exists() ? mono.text().trim() : '';
      const main = node.attributes('data-label') ?? node.text();
      const help = node.find('.help-tooltip');
      const menu = help.exists() ? (help.attributes('data-menu') ?? '') : '';

      return `${label}\t${main}\t${menu}`;
    })
    .join('\n');
}