import type { SolarConditions } from '~/utils/propagation-solar';

function formatPropagationUpdatedTime(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

export function propagationPageStatusLine(options: {
  loading: boolean;
  error?: string;
  conditions?: Pick<SolarConditions, 'solarFlux' | 'kIndex' | 'fetchedAt'>;
}): string {
  if (options.error && !options.conditions && !options.loading) {
    return 'Could not load';
  }

  if (!options.loading && options.conditions) {
    const updated = formatPropagationUpdatedTime(options.conditions.fetchedAt);
    return `SFI ${options.conditions.solarFlux} · K ${options.conditions.kIndex} · updated ${updated}`;
  }

  return 'Loading…';
}
