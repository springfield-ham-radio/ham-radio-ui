import {
  parseTimeDisplayClock,
  parseTimeDisplayZone,
  readTimeDisplaySettings,
  writeTimeDisplaySettings,
  type TimeDisplaySettings,
} from '~/utils/time-display';

export function useTimeDisplay() {
  const settings = useState<TimeDisplaySettings>('time-display', () => readTimeDisplaySettings());

  function setZone(value: unknown): void {
    const zone = parseTimeDisplayZone(value);
    const next = { ...settings.value, zone };
    settings.value = next;
    writeTimeDisplaySettings(next);
  }

  function setClock(value: unknown): void {
    const clock = parseTimeDisplayClock(value);
    const next = { ...settings.value, clock };
    settings.value = next;
    writeTimeDisplaySettings(next);
  }

  return {
    settings,
    setZone,
    setClock,
    zone: computed(() => settings.value.zone),
    clock: computed(() => settings.value.clock),
  };
}
