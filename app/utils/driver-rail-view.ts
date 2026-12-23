import type { RadioMemoryMap, RadioMemoryMapStruct, RadioProgrammedChannel, RadioSettings } from '@springfield/ham-radio-api';
import {
  memoryMapRegularChannelCapacity,
  memoryMapSpecialChannelLabel,
} from '@springfield/ham-radio-utils';
import type { CodecMemoryMapView, CodecStructView } from '~/utils/codec-display';
import { codecStructInstanceAddress, formatCodecAddress } from '~/utils/codec-display';
import { hasMemoryMapSpecialChannels } from '~/utils/channel-specials';
import { channelRecordUsed, formatDriverMHz, profileForStruct, sortStructViews } from '~/utils/codec-driver-view';

function structRailSummary(struct: CodecStructView): string {
  const size = struct.layout.recordSize;

  return struct.count > 1 ? `${struct.count}×${size} B` : `${size} B`;
}

export type DriverRecordFilter = 'used' | 'all' | 'special';

export interface DriverChannelRailRow {
  index: number;
  indexLabel: string;
  name: string;
  nameVariant: 'named' | 'unnamed' | 'empty';
  frequencyLabel: string;
  frequencyMuted: boolean;
  used: boolean;
  locked: boolean;
  kind: 'regular' | 'special';
  addressTooltip: string;
  specialGroup?: string;
}

export interface DriverRecordRailSection {
  id: string;
  title: string;
  countLabel?: string;
  subgroup?: string;
  rows: DriverChannelRailRow[];
}

export interface DriverSettingsRailRow {
  id: string;
  label: string;
  metaLine: string;
  copyChip?: number;
}

export interface DriverSettingsRailGroup {
  id: string;
  label: string;
  rows: DriverSettingsRailRow[];
}

type StructWithUi = RadioMemoryMapStruct & { ui?: { label?: string; group?: string } };

const SETTINGS_GROUP_RULES: { id: string; label: string; match: (structId: string) => boolean }[] = [
  { id: 'radio', label: 'Radio', match: (id) => id === 'block1' },
  { id: 'dtmf', label: 'DTMF', match: (id) => id.startsWith('dtmf') },
  { id: 'repeater', label: 'Repeater', match: (id) => id === 'repeaterId' },
  {
    id: 'pm',
    label: 'PM memories',
    match: (id) =>
      /^pm/i.test(id) || id === 'vfos' || id === 'progvfo' || id === 'powerOn' || id === 'pmNames' || id === 'pmListNames',
  },
  { id: 'aprs', label: 'APRS', match: (id) => id.startsWith('aprs') },
  { id: 'sky', label: 'Sky Command', match: (id) => id.toLowerCase().includes('sky') },
  { id: 'other', label: 'Other', match: () => true },
];

export function driverRegularChannelCapacity(memoryMap: RadioMemoryMap): number {
  const regular = memoryMapRegularChannelCapacity(memoryMap);

  if (regular !== undefined) {
    return regular;
  }

  const recordsId = memoryMap.channelBindings?.records;
  const struct = recordsId ? memoryMap.structs.find((entry) => entry.id === recordsId) : undefined;

  return struct?.count ?? 0;
}

export function driverRecordSpecialCount(memoryMap: RadioMemoryMap): number {
  return memoryMap.channelBindings?.specials?.labels.length ?? 0;
}

export function driverShowSpecialFilter(memoryMap: RadioMemoryMap): boolean {
  return hasMemoryMapSpecialChannels(memoryMap);
}

export function formatDriverRailCount(used: number, total: number): string {
  const fmt = (value: number) => value.toLocaleString('en-US');

  return `${fmt(used)} of ${fmt(total)} used`;
}

function railFrequencyMHz(hz: number): string {
  return hz > 0 ? formatDriverMHz(hz).replace(/ MHz$/, '') : '—';
}

function specialDisplayId(label: string): string {
  const parts = label.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? label;

  return last;
}

function recordAddressTooltip(memoryMap: RadioMemoryMap, structView: CodecStructView | undefined, index: number): string {
  if (!structView) {
    return '';
  }

  const address = codecStructInstanceAddress(structView, index);
  const stride = structView.stride ?? structView.layout.recordSize;

  return `${formatCodecAddress(address)} · ${stride} B`;
}

export function channelRecordLocked(memoryMap: RadioMemoryMap, decoded: RadioSettings | undefined, index: number): boolean {
  const extrasId = memoryMap.channelBindings?.extras;

  if (!extrasId || !decoded) {
    return false;
  }

  const bag = decoded[extrasId];
  const item = Array.isArray(bag) ? bag[index] : undefined;

  if (!item || typeof item !== 'object') {
    return false;
  }

  const lockout = (item as Record<string, unknown>).lockout;

  return lockout === true || lockout === 1;
}

function rowName(channelName: string | undefined, used: boolean): { name: string; nameVariant: DriverChannelRailRow['nameVariant'] } {
  const trimmed = channelName?.trim() ?? '';

  if (!used) {
    return { name: 'Empty', nameVariant: 'empty' };
  }

  if (!trimmed) {
    return { name: 'Unnamed', nameVariant: 'unnamed' };
  }

  return { name: trimmed, nameVariant: 'named' };
}

export function buildDriverChannelRailRow(
  memoryMap: RadioMemoryMap,
  index: number,
  channels: readonly RadioProgrammedChannel[],
  decoded: RadioSettings | undefined,
  recordsStruct?: CodecStructView,
): DriverChannelRailRow {
  const entry = channels.find((channel) => channel.channelNumber === index);
  const channel = entry && typeof entry.radioChannel !== 'string' ? entry.radioChannel : undefined;
  const used = channelRecordUsed(memoryMap, decoded, index);
  const receive = Number(channel?.receiveFrequency ?? 0);
  const specialLabel = memoryMapSpecialChannelLabel(memoryMap, index);
  const kind: DriverChannelRailRow['kind'] = specialLabel ? 'special' : 'regular';
  const { name, nameVariant } = rowName(channel?.name, used);

  return {
    index,
    indexLabel: specialLabel ? specialDisplayId(specialLabel) : String(index).padStart(3, '0'),
    name,
    nameVariant,
    frequencyLabel: railFrequencyMHz(receive),
    frequencyMuted: !used || receive <= 0,
    used,
    locked: channelRecordLocked(memoryMap, decoded, index),
    kind,
    addressTooltip: recordAddressTooltip(memoryMap, recordsStruct, index),
    specialGroup: specialLabel ? specialSubgroupLabel(specialLabel) : undefined,
  };
}

/** Groups a specials label like "Program scan L0" under "Program scan L0–U9" by shared prefix words. */
export function specialSubgroupLabel(label: string): string {
  const parts = label.trim().split(/\s+/);

  if (parts.length < 2) {
    return label;
  }

  return parts.slice(0, -1).join(' ');
}

export function buildDriverChannelRailRows(
  memoryMap: RadioMemoryMap,
  channels: readonly RadioProgrammedChannel[],
  decoded?: RadioSettings,
  recordsStruct?: CodecStructView,
): DriverChannelRailRow[] {
  const specials = memoryMap.channelBindings?.specials;
  const regularEnd = driverRegularChannelCapacity(memoryMap);
  const indices = new Set<number>();

  for (let index = 0; index < regularEnd; index += 1) {
    indices.add(index);
  }

  if (specials) {
    for (let offset = 0; offset < specials.labels.length; offset += 1) {
      indices.add(specials.start + offset);
    }
  }

  for (const channel of channels) {
    indices.add(channel.channelNumber);
  }

  return [...indices]
    .sort((left, right) => left - right)
    .map((index) => buildDriverChannelRailRow(memoryMap, index, channels, decoded, recordsStruct));
}

export function filterDriverChannelRailRows(
  rows: readonly DriverChannelRailRow[],
  query: string,
): DriverChannelRailRow[] {
  const needle = query.trim().toLowerCase();

  if (!needle) {
    return [...rows];
  }

  return rows.filter((row) =>
    [row.indexLabel, String(row.index), row.name, row.frequencyLabel, row.addressTooltip]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
}

export function applyDriverRecordFilter(
  rows: readonly DriverChannelRailRow[],
  filter: DriverRecordFilter,
): DriverChannelRailRow[] {
  if (filter === 'used') {
    return rows.filter((row) => row.used);
  }

  if (filter === 'special') {
    return rows.filter((row) => row.kind === 'special');
  }

  return [...rows];
}

export function buildDriverRecordRailSections(
  memoryMap: RadioMemoryMap,
  rows: readonly DriverChannelRailRow[],
  filter: DriverRecordFilter,
): DriverRecordRailSection[] {
  if (filter === 'used' || filter === 'special') {
    if (filter === 'special') {
      return groupSpecialSections(rows);
    }

    return rows.length > 0 ? [{ id: 'used', title: '', rows: [...rows] }] : [];
  }

  const regularCapacity = driverRegularChannelCapacity(memoryMap);
  const regularRows = rows.filter((row) => row.kind === 'regular');
  const specialRows = rows.filter((row) => row.kind === 'special');
  const usedInRegular = regularRows.filter((row) => row.used).length;
  const last = Math.max(regularCapacity - 1, 0);
  const sections: DriverRecordRailSection[] = [
    {
      id: 'channels',
      title: `Channels ${String(0).padStart(3, '0')}–${String(last).padStart(3, '0')}`,
      countLabel: `${usedInRegular} used`,
      rows: regularRows,
    },
  ];

  if (specialRows.length > 0) {
    sections.push(...groupSpecialSections(specialRows, `Special · ${specialRows.length}`));
  }

  return sections;
}

function groupSpecialSections(rows: readonly DriverChannelRailRow[], header?: string): DriverRecordRailSection[] {
  const groups = new Map<string, DriverChannelRailRow[]>();

  for (const row of rows) {
    const key = row.specialGroup ?? 'Special';
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }

  const sections: DriverRecordRailSection[] = [];
  let first = true;

  for (const [subgroup, groupRows] of groups) {
    const rangeTitle = specialSubgroupRangeTitle(subgroup, groupRows);

    sections.push({
      id: `special-${subgroup}`,
      title: first && header ? header : '',
      subgroup: rangeTitle,
      rows: groupRows,
    });
    first = false;
  }

  return sections;
}

function specialSubgroupRangeTitle(prefix: string, rows: readonly DriverChannelRailRow[]): string {
  if (rows.length === 0) {
    return prefix;
  }

  const ids = rows.map((row) => row.indexLabel);
  const first = ids[0]!;
  const last = ids[ids.length - 1]!;

  return ids.length > 1 ? `${prefix} ${first}–${last}` : `${prefix} ${first}`;
}

function structFriendlyLabel(struct: StructWithUi): string {
  return struct.ui?.label?.trim() || struct.id;
}

function settingsStructMetaLine(struct: CodecStructView): string {
  return `${struct.id} · ${formatCodecAddress(struct.seek)} · ${structRailSummary(struct)}`;
}

/**
 * ×N chip for PM-style copy strides only: map profiles, or stride wider than one record.
 * Dense arrays (stride === record size, e.g. dtmfCodes 10×16 B) return undefined.
 */
export function settingsStructCopyChip(memoryMap: RadioMemoryMap, struct: CodecStructView): number | undefined {
  if (struct.count <= 1) {
    return undefined;
  }

  if (profileForStruct(memoryMap, struct.id)) {
    return struct.count;
  }

  const stride = struct.stride ?? struct.layout.recordSize;

  return stride > struct.layout.recordSize ? struct.count : undefined;
}

function settingsStructGroupId(struct: StructWithUi): string {
  const fromUi = struct.ui?.group?.trim();

  if (fromUi) {
    return fromUi;
  }

  const rule = SETTINGS_GROUP_RULES.find((entry) => entry.id !== 'other' && entry.match(struct.id));

  return rule?.id ?? 'other';
}

function settingsStructGroupLabel(groupId: string): string {
  return SETTINGS_GROUP_RULES.find((entry) => entry.id === groupId)?.label ?? 'Other';
}

export function buildDriverSettingsRailGroups(view: CodecMemoryMapView, memoryMap: RadioMemoryMap): DriverSettingsRailGroup[] {
  const structs = sortStructViews(view.structs);
  const buckets = new Map<string, DriverSettingsRailRow[]>();

  for (const struct of structs) {
    const source = memoryMap.structs.find((entry) => entry.id === struct.id) as StructWithUi | undefined;

    if (!source) {
      continue;
    }

    const groupId = settingsStructGroupId(source);
    const rows = buckets.get(groupId) ?? [];

    rows.push({
      id: struct.id,
      label: structFriendlyLabel(source),
      metaLine: settingsStructMetaLine(struct),
      copyChip: settingsStructCopyChip(memoryMap, struct),
    });
    buckets.set(groupId, rows);
  }

  const order = SETTINGS_GROUP_RULES.map((rule) => rule.id).filter((id) => buckets.has(id));

  return order.map((id) => ({
    id,
    label: settingsStructGroupLabel(id),
    rows: buckets.get(id) ?? [],
  }));
}

export function filterDriverSettingsRailGroups(
  groups: readonly DriverSettingsRailGroup[],
  query: string,
): DriverSettingsRailGroup[] {
  const needle = query.trim().toLowerCase();

  if (!needle) {
    return groups.map((group) => ({ ...group, rows: [...group.rows] }));
  }

  return groups
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) =>
        [row.label, row.id, row.metaLine].join(' ').toLowerCase().includes(needle),
      ),
    }))
    .filter((group) => group.rows.length > 0);
}

export function flattenDriverSettingsRailRows(groups: readonly DriverSettingsRailGroup[]): DriverSettingsRailRow[] {
  return groups.flatMap((group) => group.rows);
}

export function flattenDriverRecordRailRows(sections: readonly DriverRecordRailSection[]): DriverChannelRailRow[] {
  return sections.flatMap((section) => section.rows);
}

/** Keyboard list navigation over visible row ids. */
export function driverRailAdjacentRow<T extends { id: string }>(
  rows: readonly T[],
  currentId: string | undefined,
  direction: 'up' | 'down' | 'home' | 'end',
): string | undefined {
  if (rows.length === 0) {
    return undefined;
  }

  const index = currentId ? rows.findIndex((row) => row.id === currentId) : -1;

  if (direction === 'home') {
    return rows[0]?.id;
  }

  if (direction === 'end') {
    return rows[rows.length - 1]?.id;
  }

  const from = index >= 0 ? index : direction === 'down' ? -1 : rows.length;
  const next = direction === 'down' ? from + 1 : from - 1;

  if (next < 0 || next >= rows.length) {
    return currentId ?? rows[0]?.id;
  }

  return rows[next]?.id;
}

export function driverRailAdjacentRecordIndex(
  rows: readonly DriverChannelRailRow[],
  current: number | undefined,
  direction: 'up' | 'down' | 'home' | 'end',
): number | undefined {
  const ids = rows.map((row) => String(row.index));
  const picked = driverRailAdjacentRow(
    rows.map((row) => ({ id: String(row.index) })),
    current === undefined ? undefined : String(current),
    direction,
  );

  return picked === undefined ? undefined : Number.parseInt(picked, 10);
}