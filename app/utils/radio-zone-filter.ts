import type { RadioZone } from '@springfield/ham-radio-api';

export type ZoneFilterValue = 'all' | 'unassigned' | `zone:${number}`;

export const ZONE_FILTER_ALL = 'all' as const;
export const ZONE_FILTER_UNASSIGNED = 'unassigned' as const;

export function zoneFilterValue(zoneNumber: number): ZoneFilterValue {
  return `zone:${zoneNumber}`;
}

function zonedChannelNumbers(zones: readonly RadioZone[]): Set<number> {
  return new Set(zones.flatMap((zone) => zone.channels));
}

export function zoneFilterSelectItems(
  zones: readonly RadioZone[],
  programmedNumbers: readonly number[],
): Array<{ label: string; value: ZoneFilterValue }> {
  const programmed = new Set(programmedNumbers);
  const zoned = zonedChannelNumbers(zones);
  const items: Array<{ label: string; value: ZoneFilterValue }> = [{ label: 'All channels', value: ZONE_FILTER_ALL }];

  for (const zone of zones) {
    const count = zone.channels.filter((channelNumber) => programmed.has(channelNumber)).length;
    items.push({ label: `${zone.name} (${count})`, value: zoneFilterValue(zone.zoneNumber) });
  }

  if (programmedNumbers.some((channelNumber) => !zoned.has(channelNumber))) {
    items.push({ label: 'Unassigned', value: ZONE_FILTER_UNASSIGNED });
  }

  return items;
}

export interface ZoneFilteredRow<T> {
  row: T;
  /** In-zone position shown in `#` while a zone is selected. */
  zonePosition?: number;
  zoneLabel: string;
}

/** All and Unassigned keep memory order; a zone uses the zone's order and skips empty slots. */
export function applyZoneFilterToRows<T extends { channelNumber: number }>(
  rows: readonly T[],
  filter: ZoneFilterValue,
  zones: readonly RadioZone[],
): ZoneFilteredRow<T>[] {
  if (filter === ZONE_FILTER_ALL || filter === ZONE_FILTER_UNASSIGNED) {
    const names = new Map<number, string[]>();

    for (const zone of zones) {
      for (const channelNumber of zone.channels) {
        names.set(channelNumber, [...(names.get(channelNumber) ?? []), zone.name]);
      }
    }

    return rows
      .filter((row) => filter === ZONE_FILTER_ALL || !names.has(row.channelNumber))
      .map((row) => ({ row, zoneLabel: names.get(row.channelNumber)?.join(', ') ?? '—' }));
  }

  const zone = zones.find((entry) => zoneFilterValue(entry.zoneNumber) === filter);
  const rowByNumber = new Map(rows.map((row) => [row.channelNumber, row]));
  const filtered: ZoneFilteredRow<T>[] = [];

  for (const channelNumber of zone?.channels ?? []) {
    const row = rowByNumber.get(channelNumber);

    if (row) {
      filtered.push({ row, zonePosition: filtered.length + 1, zoneLabel: zone!.name });
    }
  }

  return filtered;
}
