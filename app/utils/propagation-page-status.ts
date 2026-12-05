import type { SolarConditions } from '~/utils/propagation-solar';

export const PROPAGATION_PAGE_HELP =
  'Live NOAA solar indices and a WWV-style estimate of which HF bands look open.';

export function formatPropagationUpdatedTime(iso: string, locale = 'en-US'): string {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

export function propagationPageStatusLine(options: {
  loading: boolean;
  error?: string;
  conditions?: Pick<SolarConditions, 'solarFlux' | 'kIndex' | 'fetchedAt'>;
  locale?: string;
}): string {
  if (options.loading) {
    return 'Loading…';
  }

  if (options.error && !options.conditions) {
    return 'Could not load';
  }

  if (options.conditions) {
    const updated = formatPropagationUpdatedTime(options.conditions.fetchedAt, options.locale);
    return `SFI ${options.conditions.solarFlux} · K ${options.conditions.kIndex} · updated ${updated}`;
  }

  return 'Loading…';
}