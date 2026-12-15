import { computed, ref } from 'vue';
import { vi } from 'vitest';
import { DEFAULT_TIME_DISPLAY_SETTINGS } from '../../app/utils/time-display.ts';
import {
  formatDate as formatDateCore,
  formatDateTime as formatDateTimeCore,
  formatTime as formatTimeCore,
  tooltip as tooltipCore,
  zoneLabel as zoneLabelCore,
} from '../../app/utils/time-format.ts';

const timeDisplaySettings = ref({ ...DEFAULT_TIME_DISPLAY_SETTINGS });

vi.stubGlobal('useTimeDisplay', () => ({
  settings: timeDisplaySettings,
  setZone: vi.fn((value: unknown) => {
    if (value === 'utc' || value === 'local') {
      timeDisplaySettings.value = { ...timeDisplaySettings.value, zone: value };
    }
  }),
  setClock: vi.fn((value: unknown) => {
    if (value === '12h' || value === '24h') {
      timeDisplaySettings.value = { ...timeDisplaySettings.value, clock: value };
    }
  }),
  zone: computed(() => timeDisplaySettings.value.zone),
  clock: computed(() => timeDisplaySettings.value.clock),
}));

vi.stubGlobal('useTimeFormat', () => ({
  settings: timeDisplaySettings,
  formatDateTime: (input: Parameters<typeof formatDateTimeCore>[0], options?: Parameters<typeof formatDateTimeCore>[2]) =>
    formatDateTimeCore(input, timeDisplaySettings.value, options),
  formatTime: (input: Parameters<typeof formatTimeCore>[0], options?: Parameters<typeof formatTimeCore>[2]) =>
    formatTimeCore(input, timeDisplaySettings.value, options),
  formatDate: (input: Parameters<typeof formatDateCore>[0], options?: Parameters<typeof formatDateCore>[2]) =>
    formatDateCore(input, timeDisplaySettings.value, options),
  zoneLabel: (at?: Parameters<typeof zoneLabelCore>[2], options?: Parameters<typeof zoneLabelCore>[1]) =>
    zoneLabelCore(timeDisplaySettings.value, options, at),
  tooltip: (input: Parameters<typeof tooltipCore>[0], options?: Parameters<typeof tooltipCore>[2]) =>
    tooltipCore(input, timeDisplaySettings.value, options),
}));

vi.stubGlobal('useUnsavedMemoryConfirm', () => ({
  confirmReplaceUnsaved: vi.fn(async () => true),
  confirmCloseDiscard: vi.fn(async () => true),
  confirmQuitUnsaved: vi.fn(async () => true),
  pending: ref(undefined),
  cancel: vi.fn(),
  discard: vi.fn(),
}));
