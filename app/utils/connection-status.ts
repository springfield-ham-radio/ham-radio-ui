export type ConnectionState = 'connected' | 'connecting' | 'degraded' | 'error' | 'disconnected';

export interface ConnectionStatus {
  state: ConnectionState;
  label?: string;
  detail?: string;
  tooltip?: string;
}

export const CONNECTION_BADGE_COMPACT_BELOW_PX = 352;

/** Icon-only secondary header actions below this width (32rem). */
export const HEADER_ACTION_COMPACT_BELOW_PX = 512;

export const connectionStateTable: Record<
  ConnectionState,
  {
    color: 'success' | 'info' | 'warning' | 'error' | 'neutral';
    icon: string;
    label: string;
    spin?: boolean;
  }
> = {
  connected: {
    color: 'success',
    icon: 'i-lucide-circle-check',
    label: 'Connected',
  },
  connecting: {
    color: 'info',
    icon: 'i-lucide-loader-circle',
    label: 'Connecting',
    spin: true,
  },
  degraded: {
    color: 'warning',
    icon: 'i-lucide-triangle-alert',
    label: 'Attention',
  },
  error: {
    color: 'error',
    icon: 'i-lucide-circle-x',
    label: 'Error',
  },
  disconnected: {
    color: 'neutral',
    icon: 'i-lucide-circle-minus',
    label: 'Disconnected',
  },
};

function connectionBadgeText(status: ConnectionStatus): string {
  const base = status.label ?? connectionStateTable[status.state].label;
  return status.detail ? `${base} · ${status.detail}` : base;
}

export function connectionBadgeView(
  status: ConnectionStatus,
  variant: 'default' | 'compact',
): {
  color: 'success' | 'info' | 'warning' | 'error' | 'neutral';
  icon: string;
  spin: boolean;
  text: string;
  ariaLabel: string;
  tooltip: string;
} {
  const row = connectionStateTable[status.state];
  const text = connectionBadgeText(status);
  const ariaLabel = status.tooltip ? `${text}. ${status.tooltip}` : text;
  const tooltip = variant === 'compact' ? ariaLabel : (status.tooltip ?? '');

  return {
    color: row.color,
    icon: row.icon,
    spin: row.spin ?? false,
    text,
    ariaLabel,
    tooltip,
  };
}

export function connectionCount(count: number): ConnectionStatus {
  if (count <= 0) {
    return { state: 'disconnected' };
  }

  return { state: 'connected', label: `${count} connected` };
}

const connectionStateRank: Record<ConnectionState, number> = {
  error: 0,
  degraded: 1,
  connecting: 2,
  connected: 3,
  disconnected: 4,
};

export function aggregateConnection(
  entries: { source: string; status: ConnectionStatus }[],
): ConnectionStatus {
  if (entries.length === 0) {
    return { state: 'disconnected' };
  }

  let winner = entries[0]!;

  for (const entry of entries.slice(1)) {
    if (connectionStateRank[entry.status.state] < connectionStateRank[winner.status.state]) {
      winner = entry;
    }
  }

  const active = entries.filter((entry) => entry.status.state !== 'disconnected');
  const tooltip =
    active.length > 1
      ? active.map((entry) => `${entry.source}: ${connectionBadgeText(entry.status)}`).join('. ')
      : winner.status.tooltip;

  return {
    ...winner.status,
    tooltip: tooltip ?? winner.status.tooltip,
  };
}
