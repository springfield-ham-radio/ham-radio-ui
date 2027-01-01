import { describe, expect, it } from 'vitest';
import type { RadioMemoryMap, RadioMemoryMapField } from '@springfield/ham-radio-api';
import { collectMemoryMapUiFields } from '@springfield/ham-radio-utils';
import { layoutMenuItems } from '../../app/utils/settings-menu-layout.ts';

function field(
  id: string,
  label: string,
  options: {
    menu?: number;
    order?: number;
    widget?: 'switch' | 'select' | 'integer';
  } = {},
): RadioMemoryMapField {
  const widget = options.widget ?? 'switch';

  return {
    id,
    type: widget === 'switch' ? 'bits' : 'u8',
    width: widget === 'switch' ? 1 : undefined,
    value: widget === 'switch' ? { kind: 'boolean' } : { kind: 'integer', min: 0, max: 9 },
    ui: {
      group: 'keys',
      label,
      widget,
      ...(options.menu === undefined ? {} : { menu: { number: options.menu } }),
      ...(options.order === undefined ? {} : { order: options.order }),
    },
  } as RadioMemoryMapField;
}

function menuFields(map: RadioMemoryMap) {
  return collectMemoryMapUiFields(map);
}

describe('layoutMenuItems', () => {
  it('sorts numbered items once each in ascending menu order', () => {
    const rows = layoutMenuItems(
      menuFields({
        version: '1.0.0',
        groups: [{ id: 'keys', label: 'Keys', layout: 'menu', menuItems: [] }],
        structs: [{ id: 's', seek: 0, fields: [field('c', 'C', { menu: 3 }), field('a', 'A', { menu: 1 }), field('b', 'B', { menu: 2 })] }],
      }),
      [
        { number: 2, label: 'B' },
        { number: 4, label: 'Info', placeholder: 'noSetting' },
      ],
    );

    expect(rows.map((row) => row.number)).toEqual([1, 2, 3, 4]);
    expect(rows.map((row) => row.field?.fieldId)).toEqual(['a', 'b', 'c', undefined]);
  });

  it('keeps a label-matching field on the Key 1 row and indents its sibling', () => {
    const rows = layoutMenuItems(
      menuFields({
        version: '1.0.0',
        groups: [
          {
            id: 'keys',
            label: 'Keys',
            layout: 'menu',
            menuItems: [{ number: 1, label: 'Key Lock' }],
          },
        ],
        structs: [
          {
            id: 's',
            seek: 0,
            fields: [
              field('lock', 'Key Lock', { menu: 1, order: 1 }),
              field('delay', 'Delay Time', { menu: 1, order: 2 }),
            ],
          },
        ],
      }),
      [{ number: 1, label: 'Key Lock' }],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.field?.fieldId).toBe('lock');
    expect(rows[0]?.children.map((child) => child.fieldId)).toEqual(['delay']);
  });

  it('indents every field under a Display 10 label-only row', () => {
    const rows = layoutMenuItems(
      menuFields({
        version: '1.0.0',
        groups: [
          {
            id: 'display',
            label: 'Display',
            layout: 'menu',
            menuItems: [{ number: 10, label: 'CH Mode Display' }],
          },
        ],
        structs: [
          {
            id: 's',
            seek: 0,
            fields: [
              field('modeA', 'CH Mode Display A', { menu: 10, order: 1, widget: 'select' }),
              field('modeB', 'CH Mode Display B', { menu: 10, order: 2, widget: 'select' }),
            ],
          },
        ],
      }),
      [{ number: 10, label: 'CH Mode Display' }],
    );

    expect(rows[0]?.field).toBeUndefined();
    expect(rows[0]?.label).toBe('CH Mode Display');
    expect(rows[0]?.children.map((child) => child.ui.label)).toEqual(['CH Mode Display A', 'CH Mode Display B']);
  });

  it('shows a number-only row when several fields share a menu with no menuItems entry', () => {
    const rows = layoutMenuItems(
      menuFields({
        version: '1.0.0',
        groups: [{ id: 'g', label: 'G', layout: 'menu' }],
        structs: [
          {
            id: 's',
            seek: 0,
            fields: [field('a', 'Alpha', { menu: 5 }), field('b', 'Beta', { menu: 5 })],
          },
        ],
      }),
    );

    expect(rows[0]?.label).toBe('');
    expect(rows[0]?.number).toBe(5);
    expect(rows[0]?.children.map((child) => child.fieldId)).toEqual(['a', 'b']);
  });

  it('renders notDecoded and noSetting placeholder rows', () => {
    const rows = layoutMenuItems(
      [],
      [
        { number: 11, label: 'Ana Roger', placeholder: 'notDecoded' },
        { number: 2, label: 'GNSS Info', placeholder: 'noSetting' },
      ],
    );

    expect(rows).toEqual([
      { number: 2, label: 'GNSS Info', children: [], placeholder: 'noSetting' },
      { number: 11, label: 'Ana Roger', children: [], placeholder: 'notDecoded' },
    ]);
  });

  it('indents a single field when its label differs from the menuItems label', () => {
    const rows = layoutMenuItems(
      menuFields({
        version: '1.0.0',
        groups: [
          {
            id: 'voice',
            label: 'Voice',
            layout: 'menu',
            menuItems: [{ number: 3, label: 'Roger Beep' }],
          },
        ],
        structs: [{ id: 's', seek: 0, fields: [field('beep', 'Beep Style', { menu: 3 })] }],
      }),
      [{ number: 3, label: 'Roger Beep' }],
    );

    expect(rows[0]?.field).toBeUndefined();
    expect(rows[0]?.children[0]?.ui.label).toBe('Beep Style');
  });

  it('lists fields without ui.menu after numbered items in ui.order', () => {
    const rows = layoutMenuItems(
      menuFields({
        version: '1.0.0',
        groups: [{ id: 'g', label: 'G', layout: 'menu' }],
        structs: [
          {
            id: 's',
            seek: 0,
            fields: [
              field('menuField', 'Menu', { menu: 1, order: 1 }),
              field('extra', 'Extra', { order: 2 }),
              field('note', 'Note', { order: 3 }),
            ],
          },
        ],
      }),
    );

    expect(rows.map((row) => row.number)).toEqual([1, undefined, undefined]);
    expect(rows[2]?.field?.fieldId).toBe('note');
  });

  it('keeps a lone field on the row when its label equals the menuItems label', () => {
    const rows = layoutMenuItems(
      menuFields({
        version: '1.0.0',
        groups: [{ id: 'g', label: 'G', layout: 'menu' }],
        structs: [{ id: 's', seek: 0, fields: [field('beep', 'Roger Beep', { menu: 3 })] }],
      }),
      [{ number: 3, label: 'Roger Beep' }],
    );

    expect(rows).toEqual([expect.objectContaining({ number: 3, label: 'Roger Beep', children: [] })]);
    expect(rows[0]?.field?.fieldId).toBe('beep');
  });

  it('ignores a placeholder on a number that has fields', () => {
    const rows = layoutMenuItems(
      menuFields({
        version: '1.0.0',
        groups: [{ id: 'g', label: 'G', layout: 'menu' }],
        structs: [{ id: 's', seek: 0, fields: [field('lang', 'Language', { menu: 12 })] }],
      }),
      [{ number: 12, label: 'Language', placeholder: 'notDecoded' }],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.placeholder).toBeUndefined();
    expect(rows[0]?.field?.fieldId).toBe('lang');
  });

  it('orders sub-settings by ui.order', () => {
    const rows = layoutMenuItems(
      menuFields({
        version: '1.0.0',
        groups: [{ id: 'g', label: 'G', layout: 'menu', menuItems: [{ number: 16, label: 'Time Set' }] }],
        structs: [
          {
            id: 's',
            seek: 0,
            fields: [
              field('date', 'Date Format', { menu: 16, order: 2 }),
              field('clock', 'Standby Clock', { menu: 16, order: 1 }),
            ],
          },
        ],
      }),
      [{ number: 16, label: 'Time Set' }],
    );

    expect(rows[0]?.children.map((child) => child.fieldId)).toEqual(['clock', 'date']);
  });
});
