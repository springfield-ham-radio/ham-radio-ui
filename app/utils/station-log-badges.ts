import type { StationLogQso } from '~/utils/station-log-db';
import { qslMarkerStatus } from '~/utils/station-log-map';
import { stationLogQrzStatus } from '~/utils/station-log-summary';

export interface StationLogStatusBadge {
  icon: string;
  label: string;
  tone: 'success' | 'warning' | 'neutral' | 'info';
}

export function stationLogQrzBadge(qso: StationLogQso): StationLogStatusBadge {
  const status = stationLogQrzStatus(qso);

  if (status === 'Y') {
    return { icon: 'i-lucide-check', label: 'Synced', tone: 'success' };
  }

  if (status === 'M') {
    return { icon: 'i-lucide-refresh-cw', label: 'Mod', tone: 'warning' };
  }

  return { icon: 'i-lucide-minus', label: '—', tone: 'neutral' };
}

export function stationLogQslBadge(qso: StationLogQso): StationLogStatusBadge {
  const status = qslMarkerStatus(qso);

  if (status === 'both') {
    return { icon: 'i-lucide-check', label: 'Both', tone: 'success' };
  }

  if (status === 'sent') {
    return { icon: 'i-lucide-arrow-up', label: 'Sent', tone: 'info' };
  }

  if (status === 'received') {
    return { icon: 'i-lucide-arrow-down', label: 'Rcvd', tone: 'info' };
  }

  return { icon: 'i-lucide-minus', label: '—', tone: 'neutral' };
}
