import type { SolarConditions } from '~/utils/propagation-solar';

export function propagationPageStatusLine(options: {
  loading: boolean;
  error?: string;
  conditions?: Pick<SolarConditions, 'solarFlux' | 'kIndex' | 'fetchedAt'>;
}): string {
  if (options.error && !options.conditions && !options.loading) {
    return 'Could not load';
  }

  if (!options.loading && options.conditions) {
    return `SFI ${options.conditions.solarFlux} · K ${options.conditions.kIndex}`;
  }

  return 'Loading…';
}
