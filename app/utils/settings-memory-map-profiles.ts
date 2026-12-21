import type { RadioMemoryMap, RadioMemoryMapProfile, RadioSettingValue } from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import type { SettingsUiGroup } from '~/utils/settings-groups';
import { getSettingAtPath } from '~/utils/settings-path';

export function memoryMapProfiles(memoryMap: RadioMemoryMap): RadioMemoryMapProfile[] {
  const profiles = memoryMap.profiles;

  return profiles && profiles.length > 0 ? profiles : [];
}

export function fieldProfileId(field: RadioMemoryMapUiField): string | undefined {
  return field.profileId ?? (field.ui as { profileId?: string }).profileId;
}

export function resolveProfileSlotIndex(
  profile: RadioMemoryMapProfile,
  settings: Record<string, RadioSettingValue>,
): number {
  const path = profile.activeField;

  if (!path) {
    return 0;
  }

  const raw = getSettingAtPath(settings, path);

  return coerceProfileSlotIndex(raw, profile.slots);
}

export function coerceProfileSlotIndex(
  raw: RadioSettingValue | undefined,
  slots: readonly string[],
): number {
  const slotCount = slots.length;

  if (slotCount === 0) {
    return 0;
  }

  if (raw === undefined || raw === null) {
    return 0;
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const index = Math.trunc(raw);

    return index >= 0 && index < slotCount ? index : 0;
  }

  const text = String(raw).trim();

  if (text.length === 0) {
    return 0;
  }

  const numeric = Number.parseInt(text, 10);

  if (!Number.isNaN(numeric) && String(numeric) === text) {
    return numeric >= 0 && numeric < slotCount ? numeric : 0;
  }

  const normalized = text.toUpperCase();

  for (let index = 0; index < slots.length; index += 1) {
    const label = slots[index]?.trim().toUpperCase() ?? '';

    if (label === normalized) {
      return index;
    }

    const prefix = label.split(/\s/)[0];

    if (prefix && prefix === normalized) {
      return index;
    }
  }

  return 0;
}

export function profileSlotNameSuffix(
  profile: RadioMemoryMapProfile,
  slotIndex: number,
  settings: Record<string, RadioSettingValue>,
): string | undefined {
  const source = profile.nameSource;

  if (!source || slotIndex < source.startIndex) {
    return undefined;
  }

  const nameIndex = slotIndex - source.startIndex;
  const path = `${source.struct}.${nameIndex}.${source.field}`;
  const raw = getSettingAtPath(settings, path);

  if (raw === undefined || raw === null) {
    return undefined;
  }

  const trimmed = String(raw).trim();

  return trimmed.length > 0 ? trimmed : undefined;
}

export function formatProfileSlotPillLabel(baseLabel: string, suffix?: string): string {
  return suffix ? `${baseLabel} · ${suffix}` : baseLabel;
}

export function profileSlotPillLabel(
  profile: RadioMemoryMapProfile,
  slotIndex: number,
  settings: Record<string, RadioSettingValue>,
): string {
  const base = profile.slots[slotIndex] ?? `Slot ${slotIndex}`;
  const suffix = profileSlotNameSuffix(profile, slotIndex, settings);

  return formatProfileSlotPillLabel(base, suffix);
}

export function isSettingsFieldVisibleForProfileSlot(
  field: RadioMemoryMapUiField,
  selectedSlotsByProfileId: Record<string, number>,
): boolean {
  const profileId = fieldProfileId(field);

  if (!profileId) {
    return true;
  }

  const selected = selectedSlotsByProfileId[profileId] ?? 0;

  return field.arrayIndex === selected;
}

export function filterMemoryMapUiGroupsByProfileSlots(
  groups: readonly SettingsUiGroup[],
  selectedSlotsByProfileId: Record<string, number>,
): SettingsUiGroup[] {
  const filterFields = (fields: readonly RadioMemoryMapUiField[]) =>
    fields.filter((field) => isSettingsFieldVisibleForProfileSlot(field, selectedSlotsByProfileId));

  return groups.map((group) => ({
    ...group,
    fields: filterFields(group.fields),
    groups: group.groups.map((subgroup) => ({
      ...subgroup,
      fields: filterFields(subgroup.fields),
    })),
  }));
}

export function initialSelectedSlotsByProfile(
  profiles: readonly RadioMemoryMapProfile[],
  settings: Record<string, RadioSettingValue>,
): Record<string, number> {
  const selected: Record<string, number> = {};

  for (const profile of profiles) {
    selected[profile.id] = resolveProfileSlotIndex(profile, settings);
  }

  return selected;
}
