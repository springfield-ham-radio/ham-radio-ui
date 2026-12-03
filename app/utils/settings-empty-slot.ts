import type {
  RadioMemoryMap,
  RadioMemoryMapField,
  RadioMemoryMapStruct,
  RadioSettings,
  RadioSettingValue,
} from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import { cloneSettingValue } from '~/utils/settings-path';

/** u32 occupancy pattern whose first byte matches typical `emptyWhen.equals` 255. */
export const MEMORY_MAP_EMPTY_U32 = 0xffff_ffff;

export function isMemoryMapEmptySlotSentinel(stored: RadioSettingValue | undefined): boolean {
  return typeof stored === 'number' && stored === MEMORY_MAP_EMPTY_U32;
}

export function memoryMapStruct(memoryMap: RadioMemoryMap, structId: string): RadioMemoryMapStruct | undefined {
  return memoryMap.structs.find((entry) => entry.id === structId);
}

export function structUsesEmptyWhenWithoutClearEmpty(struct: RadioMemoryMapStruct): boolean {
  return struct.emptyWhen !== undefined && struct.clearEmpty !== true;
}

/** First non-reserved field: EEPROM `emptyWhen` uses its first byte. */
export function structOccupancyField(struct: RadioMemoryMapStruct): RadioMemoryMapField | undefined {
  return struct.fields.find((field) => !field.reserved);
}

export function fieldClearsEmptyWhenSlot(
  memoryMap: RadioMemoryMap | undefined,
  field: RadioMemoryMapUiField,
): boolean {
  if (!memoryMap || field.arrayIndex === undefined) {
    return false;
  }

  const struct = memoryMapStruct(memoryMap, field.structId);

  if (!struct || !structUsesEmptyWhenWithoutClearEmpty(struct)) {
    return false;
  }

  const occupancy = structOccupancyField(struct);

  return occupancy?.id === field.fieldId;
}

/**
 * Decoded settings object for a factory-empty struct instance (Kenwood FM list pattern).
 * Reserved fields are omitted so encode leaves pads unchanged.
 */
export function buildEmptyWhenStructRecord(struct: RadioMemoryMapStruct): Record<string, RadioSettingValue> {
  const equals = struct.emptyWhen!.equals;
  const occupancy = structOccupancyField(struct);
  const record: Record<string, RadioSettingValue> = {};

  for (const field of struct.fields) {
    if (field.reserved) {
      continue;
    }

    const kind = field.value?.kind;

    if (field.id === occupancy?.id) {
      if (field.type === 'u32') {
        record[field.id] = MEMORY_MAP_EMPTY_U32;
      } else if (field.type === 'u16' && equals === 255) {
        record[field.id] = 0xffff;
      } else if (kind === 'integer') {
        record[field.id] = equals;
      } else if (kind === 'ascii' || kind === 'dtmf') {
        record[field.id] = '';
      }

      continue;
    }

    if (kind === 'integer') {
      record[field.id] = equals;
    } else if (kind === 'ascii' || kind === 'dtmf') {
      record[field.id] = '';
    }
  }

  return record;
}

export function setSettingArraySlot(
  root: RadioSettings,
  structId: string,
  index: number,
  record: Record<string, RadioSettingValue>,
): RadioSettings {
  const clone = cloneSettingValue(root) as Record<string, RadioSettingValue>;
  const existing = clone[structId];
  const items = Array.isArray(existing) ? [...existing] : [];

  while (items.length <= index) {
    items.push(null);
  }

  items[index] = record;
  clone[structId] = items;

  return clone;
}