import { emit } from '@tauri-apps/api/event';
import {
  parseTimeDisplayClock,
  parseTimeDisplayFlag,
  parseTimeDisplayZone,
  readTimeDisplaySettings,
  serializeTimeDisplaySettings,
  TIME_DISPLAY_CHANGED_EVENT,
  writeTimeDisplaySettings,
  type TimeDisplaySettings,
} from '~/utils/time-display';

export function useTimeDisplay() {
  const settings = useState<TimeDisplaySettings>('time-display', () => readTimeDisplaySettings());

  function commit(next: TimeDisplaySettings): void {
    settings.value = next;

    if (writeTimeDisplaySettings(next)) {
      void emit(TIME_DISPLAY_CHANGED_EVENT).catch(() => undefined);
    }
  }

  function setZone(value: unknown): void {
    const zone = parseTimeDisplayZone(value);
    commit({ ...settings.value, zone });
  }

  function setClock(value: unknown): void {
    const clock = parseTimeDisplayClock(value);
    commit({ ...settings.value, clock });
  }

  function setHeaderClock(value: unknown): void {
    const headerClock = parseTimeDisplayFlag(value);
    commit({ ...settings.value, headerClock });
  }

  function setHeaderClockSeconds(value: unknown): void {
    const headerClockSeconds = parseTimeDisplayFlag(value);
    commit({ ...settings.value, headerClockSeconds });
  }

  function applyStoredSettings(): void {
    const stored = readTimeDisplaySettings();

    if (serializeTimeDisplaySettings(stored) === serializeTimeDisplaySettings(settings.value)) {
      return;
    }

    settings.value = stored;
  }

  return {
    settings,
    setZone,
    setClock,
    setHeaderClock,
    setHeaderClockSeconds,
    applyStoredSettings,
    zone: computed(() => settings.value.zone),
    clock: computed(() => settings.value.clock),
    headerClock: computed(() => settings.value.headerClock),
    headerClockSeconds: computed(() => settings.value.headerClockSeconds),
  };
}