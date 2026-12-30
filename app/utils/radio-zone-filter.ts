import type { RadioMemoryMap, RadioProgram, RadioZone } from '@springfield/ham-radio-api';
import { memoryMapChannelDisplayLabel } from '@springfield/ham-radio-utils';

export type ZoneFilterValue = 'all' | 'unassigned' | `zone:${number}`;

export const ZONE_FILTER_ALL = 'all' as const;
export const ZONE_FILTER_UNASSIGNED = 'unassigned' as const;

export function zoneFilterValue(zoneNumber: number): ZoneFilterValue {
  return `zone:${zoneNumber}`;
}

export function parseZoneFilterValue(value: string): ZoneFilterValue {
  if (value === ZONE_FILTER_ALL || value === ZONE_FILTER_UNASSIGNED) {
    return value;
  }

  const match = /^zone:(\d+)$/.exec(value);

  if (match?.[1]) {
    return zoneFilterValue(Number(match[1]));
  }

  return ZONE_FILTER_ALL;
}

/** Zone names per internal channel number (a channel may appear in multiple zones). */
export function zoneNamesByChannel(zones: readonly RadioZone[]): Map<number, string[]> {
  const names = new Map<number, string[]>();

  for (const zone of zones) {
    for (const channelNumber of zone.channels) {
      const list = names.get(channelNumber) ?? [];
      list.push(zone.name);
      names.set(channelNumber, list);
    }
  }

  return names;
}

export function channelInAnyZone(channelNumber: number, zones: readonly RadioZone[]): boolean {
  return zones.some((zone) => zone.channels.includes(channelNumber));
}

export function showUnassignedZoneFilter(zones: readonly RadioZone[], programmedNumbers: readonly number[]): boolean {
  if (zones.length === 0) {
    return false;
  }

  return programmedNumbers.some((channelNumber) => !channelInAnyZone(channelNumber, zones));
}

export function zoneFilterSelectItems(
  zones: readonly RadioZone[],
  programmedNumbers: readonly number[],
): Array<{ label: string; value: ZoneFilterValue }> {
  const programmed = new Set(programmedNumbers);
  const items: Array<{ label: string; value: ZoneFilterValue }> = [
    { label: 'All channels', value: ZONE_FILTER_ALL },
  ];

  for (const zone of zones) {
    const validCount = zone.channels.filter((channelNumber) => programmed.has(channelNumber)).length;
    items.push({ label: `${zone.name} (${validCount})`, value: zoneFilterValue(zone.zoneNumber) });
  }

  if (showUnassignedZoneFilter(zones, programmedNumbers)) {
    items.push({ label: 'Unassigned', value: ZONE_FILTER_UNASSIGNED });
  }

  return items;
}

export function zoneFilterNarrowsTable(filter: ZoneFilterValue): boolean {
  return filter !== ZONE_FILTER_ALL;
}

export interface ZoneFilteredChannelRow<T extends { channelNumber: number }> {
  row: T;
  /** `#` column while a zone is selected. */
  zonePosition?: number;
  zoneLabel: string;
  memorySlotLabel: string;
}

export function applyZoneFilterToRows<T extends { channelNumber: number }>(
  rows: readonly T[],
  filter: ZoneFilterValue,
  zones: readonly RadioZone[],
  memoryMap: RadioMemoryMap | undefined,
): ZoneFilteredChannelRow<T>[] {
  const rowByNumber = new Map(rows.map((row) => [row.channelNumber, row]));
  const names = zoneNamesByChannel(zones);
  const display = (index: number) => memoryMapChannelDisplayLabel(memoryMap, index);

  if (filter === ZONE_FILTER_ALL) {
    return rows.map((row) => ({
      row,
      zoneLabel: (names.get(row.channelNumber) ?? []).join(', ') || '—',
      memorySlotLabel: display(row.channelNumber),
    }));
  }

  if (filter === ZONE_FILTER_UNASSIGNED) {
    return rows
      .filter((row) => !channelInAnyZone(row.channelNumber, zones))
      .map((row) => ({
        row,
        zoneLabel: '—',
        memorySlotLabel: display(row.channelNumber),
      }));
  }

  const match = /^zone:(\d+)$/.exec(filter);
  const zoneNumber = match?.[1] !== undefined ? Number(match[1]) : undefined;
  const zone = zones.find((entry) => entry.zoneNumber === zoneNumber);

  if (!zone) {
    return [];
  }

  const filtered: ZoneFilteredChannelRow<T>[] = [];
  let position = 0;

  for (const channelNumber of zone.channels) {
    const row = rowByNumber.get(channelNumber);

    if (!row) {
      continue;
    }

    position += 1;
    filtered.push({
      row,
      zonePosition: position,
      zoneLabel: zone.name,
      memorySlotLabel: display(channelNumber),
    });
  }

  return filtered;
}

export function programmedChannelNumbers(program: RadioProgram | undefined): number[] {
  return (program?.channels ?? []).map((channel) => channel.channelNumber);
}