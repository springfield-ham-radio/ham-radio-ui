export type RadioStatusPillKind =
  | 'cat-active'
  | 'ctrl'
  | 'rx-only'
  | 'direct'
  | 'hops'
  | 'stale'
  | 'warning'
  | 'beacon'
  | 'tx'
  | 'rx'
  | 'offline'
  | 'neutral';

export type RadioStatusPillTone = 'primary' | 'success' | 'teal' | 'violet' | 'warning' | 'error' | 'neutral';

const GLYPHS: Record<RadioStatusPillKind, string> = {
  'cat-active': '●',
  ctrl: '▲',
  'rx-only': '○',
  direct: '◎',
  hops: '↪',
  stale: '◷',
  warning: '⚠',
  beacon: '◉',
  tx: '↑',
  rx: '↓',
  offline: '○',
  neutral: '•',
};

export function radioStatusPillGlyph(kind: RadioStatusPillKind): string {
  return GLYPHS[kind];
}

export function radioStatusPillTone(kind: RadioStatusPillKind): RadioStatusPillTone {
  switch (kind) {
    case 'cat-active':
    case 'ctrl':
    case 'beacon':
      return 'primary';
    case 'direct':
    case 'rx':
      return 'success';
    case 'hops':
      return 'teal';
    case 'stale':
    case 'rx-only':
    case 'neutral':
    case 'offline':
      return 'neutral';
    case 'warning':
      return 'warning';
    case 'tx':
      return 'error';
    default:
      return 'neutral';
  }
}

export function aprsHopTone(hops: number): RadioStatusPillTone {
  if (hops <= 0) {
    return 'success';
  }

  if (hops === 1) {
    return 'teal';
  }

  return 'violet';
}

export function aprsHopsLabel(hops: number): string {
  if (hops <= 0) {
    return 'Direct';
  }

  return `${hops} hop${hops === 1 ? '' : 's'}`;
}