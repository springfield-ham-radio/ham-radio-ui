import {
  OPENFREEMAP_STYLE_URLS,
  STATION_LOG_MAP_STYLE_IDS,
  type StationLogMapStylePreference,
} from '~/utils/station-log-map';

const STYLE_LABELS: Record<(typeof STATION_LOG_MAP_STYLE_IDS)[number], string> = {
  theme: 'Auto',
  liberty: 'Liberty',
  bright: 'Bright',
  positron: 'Positron',
  dark: 'Dark',
  fiord: 'Fiord',
};

const PAGE_STYLE_IDS = ['theme', 'liberty', 'positron', 'dark', 'fiord'] as const;

export type MapPageStyleMenuId = (typeof PAGE_STYLE_IDS)[number];

export function mapStyleMenuItems(hasCustomStyleUrl: boolean): Array<{ label: string; value: StationLogMapStylePreference }> {
  const ids = hasCustomStyleUrl
    ? [...PAGE_STYLE_IDS, 'bright' as const]
  : [...PAGE_STYLE_IDS];

  return ids.map((id) => ({
    label: STYLE_LABELS[id],
    value: id,
  }));
}

export function mapStyleButtonLabel(preference: StationLogMapStylePreference, colorMode: string): string {
  if (preference === 'theme') {
    const sub = colorMode === 'dark' ? 'Dark' : 'Liberty';

    return `Style: Auto (${sub})`;
  }

  if (preference === 'bright') {
    return 'Style: Bright';
  }

  const key = preference in OPENFREEMAP_STYLE_URLS ? preference : 'liberty';

  return `Style: ${STYLE_LABELS[key] ?? 'Liberty'}`;
}