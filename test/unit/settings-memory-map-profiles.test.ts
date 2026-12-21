import { describe, expect, it } from 'vitest';
import type { RadioMemoryMap, RadioSettingValue } from '@springfield/ham-radio-api';
import { collectMemoryMapUiFields } from '@springfield/ham-radio-utils';
import {
  coerceProfileSlotIndex,
  filterMemoryMapUiGroupsByProfileSlots,
  formatProfileSlotPillLabel,
  initialSelectedSlotsByProfile,
  isSettingsFieldVisibleForProfileSlot,
  memoryMapProfiles,
  profileSlotPillLabel,
  resolveProfileSlotIndex,
} from '../../app/utils/settings-memory-map-profiles.ts';
import { collectMemoryMapUiGroups } from '../../app/utils/settings-groups.ts';

const profileFixture: RadioMemoryMap = {
  groups: [{ id: 'radio', label: 'Radio' }],
  profiles: [
    {
      id: 'pm',
      label: 'Programmable Memory',
      structs: ['pmData', 'pmNames'],
      slots: ['PM0 (OFF)', 'PM1', 'PM2', 'PM3', 'PM4', 'PM5'],
      activeField: 'block1.pmrecall',
      nameSource: { struct: 'pmNames', field: 'pmname', startIndex: 1 },
    },
  ],
  structs: [
    {
      id: 'block1',
      seek: 0,
      fields: [
        {
          id: 'pmrecall',
          type: 'u8',
          ui: { group: 'radio', label: 'PM Recall', widget: 'select' },
        },
        {
          id: 'squelch',
          type: 'u8',
          ui: { group: 'radio', label: 'Squelch', widget: 'integer' },
        },
      ],
    },
    {
      id: 'pmNames',
      seek: 1,
      count: 5,
      stride: 8,
      fields: [
        {
          id: 'pmname',
          type: 'char',
          ui: { group: 'radio', label: 'PM name', widget: 'text' },
        },
      ],
    },
    {
      id: 'pmData',
      seek: 2,
      count: 6,
      stride: 16,
      fields: [
        {
          id: 'tone',
          type: 'u8',
          ui: { group: 'radio', label: 'Tone', widget: 'integer' },
        },
      ],
    },
  ],
};

const settingsWithPm: Record<string, RadioSettingValue> = {
  block1: { pmrecall: 2, squelch: 5 },
  pmNames: [{ pmname: '  APRS  ' }, { pmname: '' }, { pmname: '' }, { pmname: '' }, { pmname: '' }],
  pmData: [{ tone: 1 }, { tone: 2 }, { tone: 3 }, { tone: 4 }, { tone: 5 }, { tone: 6 }],
};

describe('settings-memory-map-profiles', () => {
  it('resolves active slot from numeric and enum-like values', () => {
    const profile = profileFixture.profiles![0]!;

    expect(resolveProfileSlotIndex(profile, settingsWithPm)).toBe(2);
    expect(coerceProfileSlotIndex('PM2', profile.slots)).toBe(2);
    expect(coerceProfileSlotIndex('2', profile.slots)).toBe(2);
    expect(coerceProfileSlotIndex(99, profile.slots)).toBe(0);
  });

  it('formats nameSource suffixes only from startIndex upward', () => {
    const profile = profileFixture.profiles![0]!;

    expect(profileSlotPillLabel(profile, 0, settingsWithPm)).toBe('PM0 (OFF)');
    expect(profileSlotPillLabel(profile, 1, settingsWithPm)).toBe('PM1 · APRS');
    expect(formatProfileSlotPillLabel('PM2', '')).toBe('PM2');
  });

  it('filters profiled fields to the selected slot while keeping global fields', () => {
    const groups = collectMemoryMapUiGroups(profileFixture);
    const fields = collectMemoryMapUiFields(profileFixture);
    const pmTone = fields.find((field) => field.path === 'pmData.2.tone');

    expect(pmTone?.profileId).toBe('pm');

    const selected = { pm: 2 };
    const filtered = filterMemoryMapUiGroupsByProfileSlots(groups, selected)[0]!;
    const paths = filtered.fields.map((field) => field.path);

    expect(paths).toContain('block1.pmrecall');
    expect(paths).toContain('block1.squelch');
    expect(paths).not.toContain('pmData.0.tone');
    expect(paths).not.toContain('pmData.1.tone');
    expect(filtered.fields.some((field) => field.path === 'pmData.2.tone')).toBe(true);

    expect(isSettingsFieldVisibleForProfileSlot(pmTone!, { pm: 2 })).toBe(true);
    expect(isSettingsFieldVisibleForProfileSlot(pmTone!, { pm: 1 })).toBe(false);
  });

  it('seeds selected slots from activeField', () => {
    expect(memoryMapProfiles(profileFixture)).toHaveLength(1);
    expect(initialSelectedSlotsByProfile(profileFixture.profiles!, settingsWithPm)).toEqual({ pm: 2 });
  });
});
