import type { RadioMemoryMapMenuItem } from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import { settingsFieldMenuNumber } from './settings-field-help';

export interface SettingsMenuLayoutRow {
  number?: number;
  label: string;
  field?: RadioMemoryMapUiField;
  children: RadioMemoryMapUiField[];
  placeholder?: 'notDecoded' | 'noSetting';
}

function fieldUiOrder(field: RadioMemoryMapUiField): number | undefined {
  const order = field.ui.order;

  if (typeof order !== 'number' || !Number.isFinite(order)) {
    return undefined;
  }

  return order;
}

function sortByUiOrder(fields: readonly RadioMemoryMapUiField[]): RadioMemoryMapUiField[] {
  return fields
    .map((field, index) => ({ field, index }))
    .sort((left, right) => {
      const leftOrder = fieldUiOrder(left.field) ?? Number.POSITIVE_INFINITY;
      const rightOrder = fieldUiOrder(right.field) ?? Number.POSITIVE_INFINITY;

      if (leftOrder !== rightOrder) {
        return leftOrder - rightOrder;
      }

      return left.index - right.index;
    })
    .map((entry) => entry.field);
}

function pushItemRow(
  rows: SettingsMenuLayoutRow[],
  number: number,
  itemLabel: string | undefined,
  members: readonly RadioMemoryMapUiField[],
): void {
  const ordered = sortByUiOrder(members);

  if (ordered.length === 0) {
    return;
  }

  if (ordered.length === 1 && !itemLabel) {
    const [field] = ordered;
    rows.push({ number, label: field.ui.label, field, children: [] });
    return;
  }

  if (ordered.length === 1 && itemLabel) {
    const [field] = ordered;

    if (field.ui.label === itemLabel) {
      rows.push({ number, label: itemLabel, field, children: [] });
      return;
    }

    rows.push({ number, label: itemLabel, children: [field] });
    return;
  }

  if (!itemLabel) {
    rows.push({ number, label: '', children: ordered });
    return;
  }

  const onRow = ordered.find((field) => field.ui.label === itemLabel);

  if (onRow) {
    rows.push({
      number,
      label: itemLabel,
      field: onRow,
      children: ordered.filter((field) => field !== onRow),
    });
    return;
  }

  rows.push({ number, label: itemLabel, children: ordered });
}

/**
 * Build ordered menu rows for a group with `layout: "menu"`.
 * See specs/settings-menu-layout.md §2–3.
 */
export function layoutMenuItems(
  fields: readonly RadioMemoryMapUiField[],
  menuItems: readonly RadioMemoryMapMenuItem[] = [],
): SettingsMenuLayoutRow[] {
  const menuItemsByNumber = new Map(menuItems.map((item) => [item.number, item]));
  const byNumber = new Map<number, RadioMemoryMapUiField[]>();
  const unnumbered: RadioMemoryMapUiField[] = [];

  for (const field of fields) {
    const menuNumber = settingsFieldMenuNumber(field);

    if (menuNumber === undefined) {
      unnumbered.push(field);
      continue;
    }

    const bucket = byNumber.get(menuNumber);

    if (bucket) {
      bucket.push(field);
    } else {
      byNumber.set(menuNumber, [field]);
    }
  }

  const numbers = new Set<number>();

  for (const number of byNumber.keys()) {
    numbers.add(number);
  }

  for (const item of menuItems) {
    numbers.add(item.number);
  }

  const rows: SettingsMenuLayoutRow[] = [];

  for (const number of [...numbers].sort((left, right) => left - right)) {
    const meta = menuItemsByNumber.get(number);
    const members = byNumber.get(number) ?? [];

    if (meta?.placeholder) {
      rows.push({
        number,
        label: meta.label,
        children: [],
        placeholder: meta.placeholder,
      });
      continue;
    }

    pushItemRow(rows, number, meta?.label, members);
  }

  for (const field of sortByUiOrder(unnumbered)) {
    rows.push({ label: field.ui.label, field, children: [] });
  }

  return rows;
}

export function menuLayoutRowKey(row: SettingsMenuLayoutRow, index: number): string {
  if (row.placeholder) {
    return `placeholder:${row.number}:${row.placeholder}`;
  }

  if (row.field && row.children.length === 0) {
    return row.field.path;
  }

  return `item:${row.number ?? 'none'}:${index}`;
}