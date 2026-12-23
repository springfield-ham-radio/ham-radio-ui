import type {
  RadioMemoryConfig,
  RadioMemoryMap,
  RadioMemoryMapField,
  RadioMemoryMapGroup,
  RadioMemoryMapProfile,
  RadioMemoryMapStruct,
  RadioProgrammedChannel,
  RadioSettings,
} from '@springfield/ham-radio-api';
import {
  bindingsToChannels,
  formatMemoryMapFieldValue,
  memoryMapSpecialChannelLabel,
  radioAddressToBufferOffset,
} from '@springfield/ham-radio-utils';
import type { CodecFieldSlot, CodecMemoryMapView, CodecStructView } from '~/utils/codec-display';
import {
  CODEC_ROLE_LABELS,
  codecDecodedRecord,
  codecStructInstanceAddress,
  describeMemoryMap,
  formatCodecAddress,
  formatCodecFieldHex,
  formatCodecSettingValue,
} from '~/utils/codec-display';
import {
  initialSelectedSlotsByProfile,
  memoryMapProfiles,
  profileSlotPillLabel,
  resolveProfileSlotIndex,
} from '~/utils/settings-memory-map-profiles';
import { formatRadioToneDisplay } from '~/utils/tone-display';

export type DriverCodecGroupBy = 'offset' | 'menu';

export interface DriverStructRailRow {
  id: string;
  seek: number;
  seekLabel: string;
  summary: string;
  roleLabel?: string;
}

export interface DriverCopySegment {
  index: number;
  label: string;
  inUse: boolean;
}

/** Where the Label column text comes from: the map's `ui.label`, the field id, or a reserved slot. */
export type DriverFieldLabelSource = 'ui' | 'id' | 'reserved';

export interface DriverFieldRow {
  slot: CodecFieldSlot;
  field?: RadioMemoryMapField;
  structId: string;
  offsetLabel: string;
  address: number;
  bytesLabel: string;
  label: string;
  labelSource: DriverFieldLabelSource;
  menuNumber?: number;
  menuCode?: string;
  groupLabel: string;
  typeLabel: string;
  decoded: string;
  rawHex: string;
  reserved: boolean;
  section: string;
}

export interface DriverFieldCounts {
  fields: number;
  withMenu: number;
  reserved: number;
}

export interface DriverCodecSearchHit {
  kind: 'struct' | 'field' | 'address';
  structId: string;
  copyIndex?: number;
  fieldId?: string;
  label: string;
}

export interface DriverChannelRailRow {
  index: number;
  numberLabel: string;
  name: string;
  frequencyLabel: string;
  used: boolean;
  specialLabel?: string;
}

export interface DriverGoToItem {
  index: number;
  label: string;
}

export interface DriverByteCell {
  offset: number;
  hex: string;
  fieldId?: string;
  fieldIds: string[];
  reserved: boolean;
  padding: boolean;
  selected: boolean;
  linked: boolean;
}

export interface DriverBitViewModel {
  offset: number;
  address: number;
  byteHex: string;
  byteValue: number;
  slots: CodecFieldSlot[];
}

export interface DriverSummaryCard {
  label: string;
  value: string;
  menu?: string;
}

const LENGTH_VALUE_KINDS = new Set(['ascii', 'digits', 'dtmf', 'bbcd', 'lbcd']);

export function sortStructViews(structs: readonly CodecStructView[]): CodecStructView[] {
  return [...structs].sort((left, right) => left.seek - right.seek);
}

function structMenuFieldCount(memoryMap: RadioMemoryMap, structId: string): number {
  const struct = memoryMap.structs.find((entry) => entry.id === structId);

  if (!struct) {
    return 0;
  }

  return struct.fields.filter((field) => field.ui?.menu).length;
}

export function defaultSettingsStructId(
  view: CodecMemoryMapView,
  memoryMap: RadioMemoryMap,
  remembered?: string,
): string | undefined {
  const structs = sortStructViews(view.structs);

  if (structs.length === 0) {
    return undefined;
  }

  if (remembered && structs.some((struct) => struct.id === remembered)) {
    return remembered;
  }

  const settingsNamed = structs.find((struct) => struct.id === 'settings');

  if (settingsNamed) {
    return settingsNamed.id;
  }

  let best = structs[0]!;
  let bestMenus = structMenuFieldCount(memoryMap, best.id);

  for (const struct of structs.slice(1)) {
    const menus = structMenuFieldCount(memoryMap, struct.id);

    if (menus > bestMenus) {
      best = struct;
      bestMenus = menus;
    }
  }

  return bestMenus > 0 ? best.id : structs[0]!.id;
}

export function structRailSummary(struct: CodecStructView): string {
  const size = struct.layout.recordSize;

  if (struct.count > 1) {
    return `${struct.count}×${size} B`;
  }

  return `${size} B`;
}

export function buildStructRailRows(view: CodecMemoryMapView): DriverStructRailRow[] {
  return sortStructViews(view.structs).map((struct) => ({
    id: struct.id,
    seek: struct.seek,
    seekLabel: formatCodecAddress(struct.seek),
    summary: structRailSummary(struct),
    roleLabel: struct.role ? CODEC_ROLE_LABELS[struct.role] : undefined,
  }));
}

/** Structs bound to channel records, names, and extras, in address order. */
export function channelBoundStructs(view: CodecMemoryMapView): CodecStructView[] {
  return sortStructViews(view.structs.filter((struct) => struct.role !== undefined));
}

export function profileForStruct(memoryMap: RadioMemoryMap, structId: string): RadioMemoryMapProfile | undefined {
  return memoryMapProfiles(memoryMap).find((profile) => profile.structs.includes(structId));
}

export function buildCopySegments(
  memoryMap: RadioMemoryMap,
  struct: CodecStructView,
  settings: RadioSettings | undefined,
): DriverCopySegment[] {
  if (struct.count <= 1) {
    return [{ index: 0, label: 'Copy 0', inUse: true }];
  }

  const profile = profileForStruct(memoryMap, struct.id);
  const activeIndex = profile && settings ? resolveProfileSlotIndex(profile, settings) : 0;

  return Array.from({ length: struct.count }, (_, index) => {
    if (profile) {
      return {
        index,
        label: profileSlotPillLabel(profile, index, settings ?? {}),
        inUse: index === activeIndex,
      };
    }

    return { index, label: `Copy ${index}`, inUse: false };
  });
}

function formatStride(stride: number): string {
  return `0x${stride.toString(16).toUpperCase()}`;
}

export function structCopyHeaderSpan(
  struct: CodecStructView,
  copyIndex: number,
  profile?: RadioMemoryMapProfile,
): string {
  const recordSize = struct.layout.recordSize;
  const start = codecStructInstanceAddress(struct, copyIndex);
  const end = start + Math.max(recordSize, 1) - 1;
  const parts = [`${formatCodecAddress(start)}–${formatCodecAddress(end)}`, `${recordSize} bytes`];

  if (struct.count > 1) {
    const stride = struct.stride ?? recordSize;
    const lastStart = codecStructInstanceAddress(struct, struct.count - 1);
    const slotRange =
      profile && profile.slots.length >= struct.count ? ` ${profile.slots[0]}–${profile.slots[struct.count - 1]}` : '';

    parts.push(`${struct.count} copies${slotRange}`);
    parts.push(`stride ${formatStride(stride)} (${stride})`);
    parts.push(`spans ${formatCodecAddress(codecStructInstanceAddress(struct, 0))}–${formatCodecAddress(lastStart + Math.max(recordSize, 1) - 1)}`);
  }

  return parts.join(' · ');
}

export function formatSlotOffsetLabel(slot: CodecFieldSlot): string {
  if (slot.bitWidth !== undefined && slot.bitOffset !== undefined) {
    const least = slot.bitOffset - (slot.bitWidth - 1);
    return slot.bitWidth === 1 ? `+${slot.offset}.${slot.bitOffset}` : `+${slot.offset}.${slot.bitOffset}–${least}`;
  }

  return `+${slot.offset}`;
}

function slotBytesLabel(slot: CodecFieldSlot): string {
  if (slot.bitWidth !== undefined) {
    return slot.bitWidth === 1 ? '1 bit' : `${slot.bitWidth} bits`;
  }

  return `${Math.max(slot.size, 1)} B`;
}

/** Type column text: storage type plus value kind, e.g. `u8 · enum`, `u32 LE`, `bits:4 · enum`, `ascii × 8`. */
export function driverFieldTypeLabel(field: RadioMemoryMapField | undefined, slot: CodecFieldSlot): string {
  if (!field) {
    return slot.typeLabel;
  }

  const value = field.value;

  if (value && LENGTH_VALUE_KINDS.has(value.kind) && 'length' in value) {
    return `${value.kind} × ${value.length}`;
  }

  const base =
    field.type === 'bits'
      ? `bits:${field.width ?? 1}`
      : field.type === 'u16' || field.type === 'u32'
        ? `${field.type} LE`
        : field.type;

  return value?.kind && value.kind !== 'integer' ? `${base} · ${value.kind}` : base;
}

function findGroupLabel(groups: readonly RadioMemoryMapGroup[] | undefined, groupId: string): string | undefined {
  for (const group of groups ?? []) {
    if (group.id === groupId) {
      return group.label;
    }

    const nested = findGroupLabel(group.groups, groupId);

    if (nested) {
      return nested;
    }
  }

  return undefined;
}

function groupLabelForField(groups: readonly RadioMemoryMapGroup[] | undefined, groupId: string | undefined): string {
  if (!groupId) {
    return '—';
  }

  return findGroupLabel(groups, groupId) ?? groupId;
}

function mapStructField(struct: RadioMemoryMapStruct | undefined, fieldId: string): RadioMemoryMapField | undefined {
  return struct?.fields.find((field) => field.id === fieldId);
}

function frequencyFieldIds(memoryMap: RadioMemoryMap): Set<string> {
  const bindings = memoryMap.channelBindings;
  return new Set(bindings ? [bindings.receiveFrequency, bindings.transmitFrequency] : []);
}

export function formatDriverMHz(hz: number): string {
  return `${(hz / 1_000_000).toFixed(3)} MHz`;
}

function formatDriverFieldValue(input: {
  value: RadioSettingValueLike;
  field?: RadioMemoryMapField;
  slot: CodecFieldSlot;
  frequencyIds: Set<string>;
}): string {
  if (input.slot.reserved) {
    return '';
  }

  if (typeof input.value === 'number' && input.frequencyIds.has(input.slot.id)) {
    return formatDriverMHz(input.value);
  }

  const formatted = input.field
    ? formatMemoryMapFieldValue(input.value, { fieldId: input.field.id, value: input.field.value })
    : '';

  return formatted || formatCodecSettingValue(input.value, input.slot);
}

type RadioSettingValueLike = Parameters<typeof formatCodecSettingValue>[0];

function buildStructFieldRows(input: {
  memoryMap: RadioMemoryMap;
  struct: CodecStructView;
  index: number;
  decoded?: RadioSettings;
  contents?: Uint8Array;
  memoryConfig?: RadioMemoryConfig;
  emptyLabel: string;
}): DriverFieldRow[] {
  const structDef = input.memoryMap.structs.find((entry) => entry.id === input.struct.id);
  const record = codecDecodedRecord(input.decoded, input.struct, input.index);
  const base = codecStructInstanceAddress(input.struct, input.index);
  const frequencyIds = frequencyFieldIds(input.memoryMap);

  return input.struct.layout.slots.map((slot) => {
    const field = mapStructField(structDef, slot.id);
    const reserved = slot.reserved || field?.reserved === true;
    const uiLabel = field?.ui?.label;
    const labelSource: DriverFieldLabelSource = uiLabel ? 'ui' : reserved ? 'reserved' : 'id';
    const value = record === null || record === undefined ? undefined : record[slot.id];

    return {
      slot,
      field,
      structId: input.struct.id,
      offsetLabel: formatSlotOffsetLabel(slot),
      address: base + slot.offset,
      bytesLabel: slotBytesLabel(slot),
      label: uiLabel ?? (reserved ? 'reserved · unlabeled' : slot.id),
      labelSource,
      menuNumber: field?.ui?.menu?.number,
      menuCode: field?.ui?.menu?.code,
      groupLabel: groupLabelForField(input.memoryMap.groups, field?.ui?.group ?? field?.ui?.section),
      typeLabel: driverFieldTypeLabel(field, slot),
      decoded:
        record === null ? input.emptyLabel : formatDriverFieldValue({ value, field, slot, frequencyIds }),
      rawHex: input.contents
        ? formatCodecFieldHex(input.contents, input.struct, input.index, slot, input.memoryConfig)
        : '',
      reserved,
      section: input.struct.id,
    };
  });
}

export function buildSettingsFieldRows(input: {
  memoryMap: RadioMemoryMap;
  struct: CodecStructView;
  copyIndex: number;
  decoded?: RadioSettings;
  contents?: Uint8Array;
  memoryConfig?: RadioMemoryConfig;
  groupBy: DriverCodecGroupBy;
}): DriverFieldRow[] {
  const rows = buildStructFieldRows({
    memoryMap: input.memoryMap,
    struct: input.struct,
    index: input.copyIndex,
    decoded: input.decoded,
    contents: input.contents,
    memoryConfig: input.memoryConfig,
    emptyLabel: '—',
  });

  if (input.groupBy !== 'menu') {
    return rows;
  }

  const grouped = rows.map((row) => ({ ...row, section: row.groupLabel === '—' ? 'Ungrouped' : row.groupLabel }));
  const firstSeen = new Map<string, number>();

  grouped.forEach((row, index) => {
    if (!firstSeen.has(row.section)) {
      firstSeen.set(row.section, index);
    }
  });

  return grouped.sort((left, right) => {
    const sectionOrder = (firstSeen.get(left.section) ?? 0) - (firstSeen.get(right.section) ?? 0);

    if (sectionOrder !== 0) {
      return sectionOrder;
    }

    return (left.menuNumber ?? Number.MAX_SAFE_INTEGER) - (right.menuNumber ?? Number.MAX_SAFE_INTEGER);
  });
}

export function fieldRowCounts(rows: readonly DriverFieldRow[]): DriverFieldCounts {
  return {
    fields: rows.length,
    withMenu: rows.filter((row) => row.menuNumber !== undefined).length,
    reserved: rows.filter((row) => row.reserved).length,
  };
}

export function formatFieldRowCounts(counts: DriverFieldCounts): string {
  return `${counts.fields} fields · ${counts.withMenu} with menu numbers · ${counts.reserved} reserved`;
}

export function searchDriverCodec(input: {
  memoryMap: RadioMemoryMap;
  view: CodecMemoryMapView;
  query: string;
}): DriverCodecSearchHit[] {
  const needle = input.query.trim().toLowerCase();

  if (!needle) {
    return [];
  }

  const hits: DriverCodecSearchHit[] = [];

  for (const struct of input.view.structs) {
    const structDef = input.memoryMap.structs.find((entry) => entry.id === struct.id);
    const structHaystack = `${struct.id} ${formatCodecAddress(struct.seek)}`.toLowerCase();

    if (structHaystack.includes(needle)) {
      hits.push({ kind: 'struct', structId: struct.id, label: `${struct.id} ${formatCodecAddress(struct.seek)}` });
    }

    for (let copyIndex = 0; copyIndex < struct.count; copyIndex += 1) {
      const base = codecStructInstanceAddress(struct, copyIndex);

      for (const slot of struct.layout.slots) {
        const field = mapStructField(structDef, slot.id);
        const address = base + slot.offset;
        const addressText = formatCodecAddress(address).toLowerCase();
        const fieldHaystack = [
          slot.id,
          field?.ui?.label,
          field?.ui?.menu?.code,
          field?.ui?.menu?.number,
          addressText,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (fieldHaystack.includes(needle) || needle.replace(/^0x/, '') === addressText.replace(/^0x/, '')) {
          hits.push({
            kind: needle.includes('0x') ? 'address' : 'field',
            structId: struct.id,
            copyIndex,
            fieldId: slot.id,
            label: `${struct.id}${struct.count > 1 ? `[${copyIndex}]` : ''} ${field?.ui?.label ?? slot.id}`,
          });
        }
      }
    }
  }

  return hits;
}

function slotsCoveringOffset(struct: CodecStructView, offset: number): CodecFieldSlot[] {
  return struct.layout.slots.filter((slot) =>
    slot.bitWidth !== undefined ? slot.offset === offset : offset >= slot.offset && offset < slot.offset + slot.size,
  );
}

export function recordByteCells(input: {
  struct: CodecStructView;
  copyIndex: number;
  contents?: Uint8Array;
  memoryConfig?: RadioMemoryConfig;
  selectedFieldId?: string;
  linkedFieldId?: string;
}): DriverByteCell[] {
  const base = codecStructInstanceAddress(input.struct, input.copyIndex);
  const cells: DriverByteCell[] = [];

  for (let offset = 0; offset < input.struct.layout.recordSize; offset += 1) {
    const covering = slotsCoveringOffset(input.struct, offset);
    const fieldIds = covering.map((slot) => slot.id);
    const bufferOffset = input.contents
      ? codecBufferOffset(base + offset, input.contents.length, input.memoryConfig)
      : undefined;
    const byte = bufferOffset === undefined ? undefined : input.contents?.[bufferOffset];
    const hex = byte === undefined ? '??' : byte.toString(16).padStart(2, '0').toUpperCase();
    const reserved = covering.length === 0 || covering.every((slot) => slot.reserved);
    const padding = byte === 0xff && covering.some((slot) => slot.valueKind === 'ascii');

    cells.push({
      offset,
      hex,
      fieldId: covering.find((slot) => !slot.reserved)?.id ?? covering[0]?.id,
      fieldIds,
      reserved,
      padding,
      selected: input.selectedFieldId !== undefined && fieldIds.includes(input.selectedFieldId),
      linked: input.linkedFieldId !== undefined && fieldIds.includes(input.linkedFieldId),
    });
  }

  return cells;
}

/** Bit view for the byte holding `fieldId`, when that field is a packed bitfield. */
export function driverBitView(input: {
  struct: CodecStructView;
  copyIndex: number;
  fieldId?: string;
  cells: readonly DriverByteCell[];
}): DriverBitViewModel | undefined {
  const slot = input.fieldId ? input.struct.layout.slots.find((entry) => entry.id === input.fieldId) : undefined;

  if (!slot || slot.bitWidth === undefined) {
    return undefined;
  }

  const cell = input.cells.find((entry) => entry.offset === slot.offset);

  if (!cell || cell.hex === '??') {
    return undefined;
  }

  return {
    offset: slot.offset,
    address: codecStructInstanceAddress(input.struct, input.copyIndex) + slot.offset,
    byteHex: cell.hex,
    byteValue: Number.parseInt(cell.hex, 16),
    slots: input.struct.layout.slots.filter((entry) => entry.offset === slot.offset && entry.bitWidth !== undefined),
  };
}

function codecBufferOffset(
  radioAddress: number,
  bufferLength: number,
  memoryConfig?: RadioMemoryConfig,
): number | undefined {
  if (!memoryConfig) {
    return radioAddress >= 0 && radioAddress < bufferLength ? radioAddress : undefined;
  }

  try {
    const offset = radioAddressToBufferOffset(radioAddress, memoryConfig, bufferLength);

    return offset >= 0 && offset < bufferLength ? offset : undefined;
  } catch {
    return undefined;
  }
}

export function channelBindingsDecoded(
  memoryMap: RadioMemoryMap,
  decoded?: RadioSettings,
): RadioProgrammedChannel[] {
  if (!decoded) {
    return [];
  }

  return bindingsToChannels(memoryMap, decoded);
}

export function channelRecordCount(memoryMap: RadioMemoryMap): number {
  const recordsId = memoryMap.channelBindings?.records;
  const struct = recordsId ? memoryMap.structs.find((entry) => entry.id === recordsId) : undefined;

  return struct?.count ?? 0;
}

export function channelRecordUsed(memoryMap: RadioMemoryMap, decoded: RadioSettings | undefined, index: number): boolean {
  const recordsId = memoryMap.channelBindings?.records;
  const records = recordsId ? decoded?.[recordsId] : undefined;
  const item = Array.isArray(records) ? records[index] : undefined;

  return item !== null && item !== undefined && typeof item === 'object';
}

/** One rail row per record index; `usedOnly` keeps records that decode to a value. */
export function buildChannelRailRows(
  memoryMap: RadioMemoryMap,
  channels: readonly RadioProgrammedChannel[],
  usedOnly: boolean,
  decoded?: RadioSettings,
): DriverChannelRailRow[] {
  const byIndex = new Map(channels.map((entry) => [entry.channelNumber, entry]));
  const count = Math.max(channelRecordCount(memoryMap), ...channels.map((entry) => entry.channelNumber + 1), 0);
  const rows: DriverChannelRailRow[] = [];

  for (let index = 0; index < count; index += 1) {
    const used = channelRecordUsed(memoryMap, decoded, index);

    if (usedOnly && !used) {
      continue;
    }

    const entry = byIndex.get(index);
    const channel = entry && typeof entry.radioChannel !== 'string' ? entry.radioChannel : undefined;
    const receive = Number(channel?.receiveFrequency ?? 0);
    const name = channel?.name?.trim() ?? '';

    rows.push({
      index,
      numberLabel: String(index).padStart(3, '0'),
      name: name || (used ? 'no name' : '—'),
      frequencyLabel: receive > 0 ? formatDriverMHz(receive) : '—',
      used,
      specialLabel: memoryMapSpecialChannelLabel(memoryMap, index),
    });
  }

  return rows;
}

export function filterChannelRailRows(rows: readonly DriverChannelRailRow[], query: string): DriverChannelRailRow[] {
  const needle = query.trim().toLowerCase();

  if (!needle) {
    return [...rows];
  }

  return rows.filter((row) =>
    [row.numberLabel, String(row.index), row.name, row.frequencyLabel, row.specialLabel]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
}

export function buildGoToItems(memoryMap: RadioMemoryMap): DriverGoToItem[] {
  const specials = memoryMap.channelBindings?.specials;

  if (!specials) {
    return [];
  }

  return specials.labels.map((label, offset) => ({
    index: specials.start + offset,
    label,
  }));
}

export function channelRecordFieldRows(input: {
  memoryMap: RadioMemoryMap;
  index: number;
  decoded?: RadioSettings;
  contents?: Uint8Array;
  memoryConfig?: RadioMemoryConfig;
}): DriverFieldRow[] {
  const view = describeMemoryMap(input.memoryMap);

  return channelBoundStructs(view).flatMap((struct) =>
    buildStructFieldRows({
      memoryMap: input.memoryMap,
      struct,
      index: input.index,
      decoded: input.decoded,
      contents: input.contents,
      memoryConfig: input.memoryConfig,
      emptyLabel: 'Empty',
    }),
  );
}

function formatToneCard(channel: { transmitTone?: Parameters<typeof formatRadioToneDisplay>[0]; receiveTone?: Parameters<typeof formatRadioToneDisplay>[0] }): string {
  const encode = channel.transmitTone?.tone ? formatRadioToneDisplay(channel.transmitTone, 'review') : '';
  const decode = channel.receiveTone?.tone ? formatRadioToneDisplay(channel.receiveTone, 'review') : '';

  if (!encode && !decode) {
    return formatRadioToneDisplay(undefined, 'review');
  }

  if (encode && decode && encode === decode) {
    return `${encode} encode/decode`;
  }

  return [encode && `${encode} encode`, decode && `${decode} decode`].filter(Boolean).join(' · ');
}

/**
 * Summary cards for one record: the projected receive, transmit, and tone, then every
 * channel-bound field the map labels with a radio menu entry.
 */
export function channelSummaryCards(
  memoryMap: RadioMemoryMap,
  channels: readonly RadioProgrammedChannel[],
  index: number,
): DriverSummaryCard[] {
  const entry = channels.find((channel) => channel.channelNumber === index);
  const channel = entry && typeof entry.radioChannel !== 'string' ? entry.radioChannel : undefined;

  if (!entry || !channel) {
    return [];
  }

  const receive = Number(channel.receiveFrequency);
  const transmit = Number(channel.transmitFrequency);
  const offset = (transmit - receive) / 1_000_000;
  const sign = offset > 0 ? '+' : offset < 0 ? '−' : '±';
  const cards: DriverSummaryCard[] = [
    { label: 'Receive', value: formatDriverMHz(receive) },
    { label: 'Transmit', value: `${formatDriverMHz(transmit)} (${sign}${Math.abs(offset).toFixed(3)})` },
    { label: 'Tone', value: formatToneCard(channel) },
  ];
  const bindings = memoryMap.channelBindings;
  const structIds = [bindings?.records, bindings?.extras].filter((id): id is string => Boolean(id));
  const seen = new Set<string>();
  const settings = entry.settings ?? {};

  for (const structId of structIds) {
    const struct = memoryMap.structs.find((candidate) => candidate.id === structId);

    for (const field of struct?.fields ?? []) {
      const label = field.ui?.label;
      const menu = field.ui?.menu;

      if (!label || !menu || seen.has(label) || !(field.id in settings)) {
        continue;
      }

      seen.add(label);
      cards.push({
        label,
        value: formatMemoryMapFieldValue(settings[field.id], { fieldId: field.id, value: field.value }) || String(settings[field.id]),
        menu: `Menu ${menu.number}${menu.code ? ` ${menu.code}` : ''}`,
      });
    }
  }

  return cards;
}

export function settingsWithoutChannelStructs(memoryMap: RadioMemoryMap): boolean {
  const view = describeMemoryMap(memoryMap);
  return view.structs.length === 0;
}

export function initialProfileSlots(memoryMap: RadioMemoryMap, settings: RadioSettings | undefined) {
  return initialSelectedSlotsByProfile(memoryMapProfiles(memoryMap), settings ?? {});
}
