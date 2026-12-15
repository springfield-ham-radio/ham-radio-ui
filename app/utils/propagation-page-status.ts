import type { TimeDisplaySettings } from '~/utils/time-display';
import { formatTime, type TimeFormatCallOptions } from '~/utils/time-format';
import type { SolarConditions } from '~/utils/propagation-solar';

export function propagationPageStatusLine(options: {
  loading: boolean;
  error?: string;
  conditions?: Pick<SolarConditions, 'solarFlux' | 'kIndex' | 'fetchedAt'>;
  timeDisplay?: TimeDisplaySettings;
  timeFormatOptions?: TimeFormatCallOptions;
}): string {
  if (options.error && !options.conditions && !options.loading) {
    return 'Could not load';
  }

  if (!options.loading && options.conditions) {
    const settings = options.timeDisplay ?? { zone: 'local' as const, clock: '24h' as const };
    const updated = formatTime(options.conditions.fetchedAt, settings, options.timeFormatOptions);
    return `SFI ${options.conditions.solarFlux} · K ${options.conditions.kIndex} · updated ${updated}`;
  }

  return 'Loading…';
}
