import type { RadioMemoryMapMenuItem } from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import { settingsFieldMenuNumber } from './settings-field-help';

/** One item in a `layout: "menu"` settings group, with its sub-settings. */
export interface SettingsMenuLayoutRow {
  number?: number;
  /** Empty for an item of several fields that has no `menuItems` label. */
  label: string;
  /** Control drawn on the item row itself. */
  field?: RadioMemoryMapUiField;
  /** Sub-settings drawn indented and unnumbered under the item. */
  children: RadioMemoryMapUiField[];
  placeholder?: RadioMemoryMapMenuItem['placeholder'];
}

function sortByUiOrder(fields: readonly RadioMemoryMapUiField[]): RadioMemoryMapUiField[] {
  const order = (field: RadioMemoryMapUiField) =>
    typeof field.ui.order === 'number' && Number.isFinite(field.ui.order) ? field.ui.order : Number.POSITIVE_INFINITY;

  return fields
    .map((field, index) => ({ field, index }))
    .sort((left, right) => order(left.field) - order(right.field) || left.index - right.index)
    .map((entry) => entry.field);
}

function itemRow(number: number, itemLabel: string | undefined, members: readonly RadioMemoryMapUiField[]): SettingsMenuLayoutRow {
  const fields = sortByUiOrder(members);

  if (itemLabel === undefined) {
    const [only] = fields;
    return fields.length === 1 && only
      ? { number, label: only.ui.label, field: only, children: [] }
      : { number, label: '', children: fields };
  }

  const onRow = fields.find((field) => field.ui.label === itemLabel);

  return {
    number,
    label: itemLabel,
    ...(onRow ? { field: onRow } : {}),
    children: fields.filter((field) => field !== onRow),
  };
}

/**
 * Rows for a settings group with `layout: "menu"`, one per menu item in number order.
 *
 * Fields that share `ui.menu.number` form one item. Without a `menuItems` entry, a lone
 * field sits on the item row and several fields are indented under a number-only row.
 * With an entry, the row takes its label; a field whose `ui.label` equals it stays on the
 * row and every other field is indented, including a lone field with a different label.
 * Sub-settings follow `ui.order`. An entry with `placeholder` adds a row only when no field
 * has that number. Fields without `ui.menu` come last, unnumbered, in `ui.order`.
 */
export function layoutMenuItems(
  fields: readonly RadioMemoryMapUiField[],
  menuItems: readonly RadioMemoryMapMenuItem[] = [],
): SettingsMenuLayoutRow[] {
  const entries = new Map(menuItems.map((item) => [item.number, item]));
  const byNumber = new Map<number, RadioMemoryMapUiField[]>();
  const unnumbered: RadioMemoryMapUiField[] = [];

  for (const field of fields) {
    const number = settingsFieldMenuNumber(field);

    if (number === undefined) {
      unnumbered.push(field);
    } else {
      byNumber.set(number, [...(byNumber.get(number) ?? []), field]);
    }
  }

  const numbers = [...new Set([...byNumber.keys(), ...entries.keys()])].sort((left, right) => left - right);
  const rows: SettingsMenuLayoutRow[] = [];

  for (const number of numbers) {
    const members = byNumber.get(number);
    const entry = entries.get(number);

    if (members) {
      rows.push(itemRow(number, entry?.label, members));
    } else if (entry?.placeholder) {
      rows.push({ number, label: entry.label, children: [], placeholder: entry.placeholder });
    }
  }

  for (const field of sortByUiOrder(unnumbered)) {
    rows.push({ label: field.ui.label, field, children: [] });
  }

  return rows;
}
