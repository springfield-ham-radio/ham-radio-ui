import type {
  RadioMemoryConfig,
  RadioMemoryMap,
  RadioMemoryMapField,
  RadioMemoryMapGroup,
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

export interface DriverFieldRow {
  slot: CodecFieldSlot;
  field?: RadioMemoryMapField;
  offsetLabel: string;
  address: number;
  bytesLabel: string;
  label: string;
  menuNumber?: number;
  menuCode?: string;
  groupLabel: string;
  typeLabel: string;
  decoded: string;
  rawHex: string;
  reservedUnlabeled: boolean;
  section: 'channels' | 'flags' | 'names' | 'settings';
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

export function defaultChannelsStructId(
  view: CodecMemoryMapView,
  remembered?: string,
): string | undefined {
  const structs = sortStructViews(view.structs);

  if (structs.length === 0) {
    return undefined;
  }

  if (remembered && structs.some((struct) => struct.id === remembered)) {
    return remembered;
  }

  return structs.find((struct) => struct.role === 'records')?.id ?? structs[0]!.id;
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
    roleLabel: struct.role,
  }));
}

function profileForStruct(memoryMap: RadioMemoryMap, structId: string) {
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

export function structCopyHeaderSpan(struct: CodecStructView, copyIndex: number): string {
  const recordSize = struct.layout.recordSize;
  const start = codecStructInstanceAddress(struct, copyIndex);
  const end = start + Math.max(recordSize, 1) - 1;
  const copies = struct.count > 1 ? `${struct.count} copies` : '1 copy';
  const stride = struct.stride ?? recordSize;
  const totalEnd =
    struct.count > 1 ? codecStructInstanceAddress(struct, struct.count - 1) + Math.max(recordSize, 1) - 1 : end;

  return `${formatCodecAddress(start)}–${formatCodecAddress(end)} · ${recordSize} bytes · ${copies} · stride ${formatCodecAddress(stride)} (${stride}) · spans ${formatCodecAddress(start)}–${formatCodecAddress(totalEnd)}`;
}

export function formatSlotOffsetLabel(slot: CodecFieldSlot): string {
  if (slot.bitWidth !== undefined && slot.bitOffset !== undefined) {
    const least = slot.bitOffset - (slot.bitWidth - 1);
    return `+${slot.offset}.${slot.bitOffset}–${least}`;
  }

  return `+${slot.offset}`;
}

function groupLabelForField(groups: readonly RadioMemoryMapGroup[] | undefined, groupId: string | undefined): string {
  if (!groupId || !groups) {
    return '—';
  }

  return groups.find((group) => group.id === groupId)?.label ?? groupId;
}

function mapStructField(struct: RadioMemoryMapStruct | undefined, fieldId: string): RadioMemoryMapField | undefined {
  return struct?.fields.find((field) => field.id === fieldId);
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
  const structDef = input.memoryMap.structs.find((entry) => entry.id === input.struct.id);
  const record = codecDecodedRecord(input.decoded, input.struct, input.copyIndex);
  const base = codecStructInstanceAddress(input.struct, input.copyIndex);
  const rows: DriverFieldRow[] = [];

  for (const slot of input.struct.layout.slots) {
    const field = mapStructField(structDef, slot.id);
    const value = record === null || record === undefined ? undefined : record[slot.id];
    const decoded =
      record === null
        ? '—'
        : field
          ? formatMemoryMapFieldValue(value, { fieldId: field.id, value: field.value }) ||
            formatCodecSettingValue(value, slot)
          : formatCodecSettingValue(value, slot);

    rows.push({
      slot,
      field,
      offsetLabel: formatSlotOffsetLabel(slot),
      address: base + slot.offset,
      bytesLabel: `${Math.max(slot.size, slot.bitWidth ? 1 : slot.size)} B`,
      label: field?.ui?.label ?? (slot.reserved ? 'reserved · unlabeled' : slot.id),
      menuNumber: field?.ui?.menu?.number,
      menuCode: field?.ui?.menu?.code,
      groupLabel: groupLabelForField(input.memoryMap.groups, field?.ui?.group ?? field?.ui?.section),
      typeLabel: slot.typeLabel,
      decoded,
      rawHex: input.contents
        ? formatCodecFieldHex(input.contents, input.struct, input.copyIndex, slot, input.memoryConfig)
        : '',
      reservedUnlabeled: slot.reserved || !field?.ui?.label,
      section: 'settings',
    });
  }

  if (input.groupBy === 'menu') {
    return [...rows].sort((left, right) => {
      const leftOrder = left.field?.ui?.sectionOrder ?? left.field?.ui?.order ?? 999;
      const rightOrder = right.field?.ui?.sectionOrder ?? right.field?.ui?.order ?? 999;

      if (leftOrder !== rightOrder) {
        return leftOrder - rightOrder;
      }

      return left.groupLabel.localeCompare(right.groupLabel) || left.offsetLabel.localeCompare(right.offsetLabel);
    });
  }

  return rows;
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

export function bitSlotsAtRecordOffset(struct: CodecStructView, byteOffset: number): CodecFieldSlot[] {
  return struct.layout.slots.filter((slot) => slot.offset === byteOffset && slot.bitWidth !== undefined);
}

export function recordByteCells(input: {
  struct: CodecStructView;
  copyIndex: number;
  contents?: Uint8Array;
  memoryConfig?: RadioMemoryConfig;
  selectedFieldId?: string;
}): Array<{ offset: number; hex: string; fieldId?: string; reserved: boolean; selected: boolean }> {
  const base = codecStructInstanceAddress(input.struct, input.copyIndex);
  const cells: Array<{ offset: number; hex: string; fieldId?: string; reserved: boolean; selected: boolean }> = [];

  for (let offset = 0; offset < input.struct.layout.recordSize; offset += 1) {
    const slot =
      input.struct.layout.slots.find((entry) => {
        if (entry.bitWidth !== undefined) {
          return entry.offset === offset;
        }

        return offset >= entry.offset && offset < entry.offset + entry.size;
      }) ?? undefined;
    const bufferOffset = input.contents
      ? codecBufferOffset(base + offset, input.contents.length, input.memoryConfig)
      : undefined;
    const byte = bufferOffset === undefined ? undefined : input.contents?.[bufferOffset];
    const hex = byte === undefined ? '??' : byte.toString(16).padStart(2, '0').toUpperCase();

    cells.push({
      offset,
      hex,
      fieldId: slot?.id,
      reserved: slot?.reserved === true,
      selected: slot?.id === input.selectedFieldId,
    });
  }

  return cells;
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

export function buildChannelRailRows(
  memoryMap: RadioMemoryMap,
  channels: readonly RadioProgrammedChannel[],
  usedOnly: boolean,
  decoded?: RadioSettings,
): DriverChannelRailRow[] {
  const bindings = memoryMap.channelBindings;
  const recordItems = bindings && Array.isArray(decoded?.[bindings.records]) ? decoded[bindings.records] : [];

  const rows = channels.map((entry) => {
    const channel = typeof entry.radioChannel === 'string' ? undefined : entry.radioChannel;
    const receive = channel?.receiveFrequency ?? 0;
    const name = channel?.name?.trim() ?? '';
    const used = recordItems[entry.channelNumber] !== null && recordItems[entry.channelNumber] !== undefined;
    const specialLabel = memoryMapSpecialChannelLabel(memoryMap, entry.channelNumber);

    return {
      index: entry.channelNumber,
      numberLabel: String(entry.channelNumber).padStart(3, '0'),
      name: name || (used ? 'no name' : '—'),
      frequencyLabel: receive > 0 ? `${(Number(receive) / 1_000_000).toFixed(3)} MHz` : '—',
      used,
      specialLabel,
    };
  });

  return usedOnly ? rows.filter((row) => row.used) : rows;
}

export function buildGoToItems(memoryMap: RadioMemoryMap, _channels: readonly RadioProgrammedChannel[]): DriverGoToItem[] {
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
  selectedFieldId?: string;
}): DriverFieldRow[] {
  const bindings = input.memoryMap.channelBindings;

  if (!bindings) {
    return [];
  }

  const view = describeMemoryMap(input.memoryMap);
  const sections: Array<{ structId: string; section: DriverFieldRow['section'] }> = [
    { structId: bindings.records, section: 'channels' },
    ...(bindings.extras ? [{ structId: bindings.extras, section: 'flags' as const }] : []),
    ...(bindings.names ? [{ structId: bindings.names, section: 'names' as const }] : []),
  ];
  const rows: DriverFieldRow[] = [];

  for (const section of sections) {
    const struct = view.structs.find((entry) => entry.id === section.structId);

    if (!struct) {
      continue;
    }

    const structDef = input.memoryMap.structs.find((entry) => entry.id === section.structId);
    const record = codecDecodedRecord(input.decoded, struct, input.index);
    const base = codecStructInstanceAddress(struct, input.index);

    for (const slot of struct.layout.slots) {
      const field = mapStructField(structDef, slot.id);
      const value = record === null || record === undefined ? undefined : record[slot.id];
      const decoded =
        record === null
          ? 'Empty'
          : field
            ? formatMemoryMapFieldValue(value, { fieldId: field.id, value: field.value }) ||
              formatCodecSettingValue(value, slot)
            : formatCodecSettingValue(value, slot);

      rows.push({
        slot,
        field,
        offsetLabel: formatSlotOffsetLabel(slot),
        address: base + slot.offset,
        bytesLabel: `${Math.max(slot.size, 1)} B`,
        label: field?.ui?.label ?? slot.id,
        menuNumber: field?.ui?.menu?.number,
        menuCode: field?.ui?.menu?.code,
        groupLabel: '—',
        typeLabel: slot.typeLabel,
        decoded,
        rawHex: input.contents
          ? formatCodecFieldHex(input.contents, struct, input.index, slot, input.memoryConfig)
          : '',
        reservedUnlabeled: slot.reserved === true,
        section: section.section,
      });
    }
  }

  return rows;
}

export function channelSummaryFromProgram(
  memoryMap: RadioMemoryMap,
  channels: readonly RadioProgrammedChannel[],
  index: number,
): Record<string, string> {
  const entry = channels.find((channel) => channel.channelNumber === index);
  const channel = entry && typeof entry.radioChannel !== 'string' ? entry.radioChannel : undefined;

  if (!channel) {
    return {};
  }

  const receive = Number(channel.receiveFrequency) / 1_000_000;
  const transmit = Number(channel.transmitFrequency) / 1_000_000;
  const offset = transmit - receive;
  const settings = entry?.settings ?? {};
  const lockout = settings.lockout === true ? 'On' : settings.lockout === false ? 'Off' : '—';

  return {
    Receive: `${receive.toFixed(3)} MHz`,
    Transmit: `${transmit.toFixed(3)} MHz (${offset >= 0 ? '+' : ''}${offset.toFixed(3)})`,
    Tone: String(channel.receiveTone?.type ?? '—'),
    Mode: String(settings.mode ?? settings.tuning_step ?? '—'),
    Step: String(settings.tuning_step ?? settings.split_tuning_step ?? '—'),
    'Scan skip': `${lockout}${settings.lockout !== undefined ? ' Menu 202' : ''}`,
  };
}

export function settingsWithoutChannelStructs(memoryMap: RadioMemoryMap): boolean {
  const view = describeMemoryMap(memoryMap);
  return view.structs.length === 0;
}

export function initialProfileSlots(memoryMap: RadioMemoryMap, settings: RadioSettings | undefined) {
  return initialSelectedSlotsByProfile(memoryMapProfiles(memoryMap), settings ?? {});
}