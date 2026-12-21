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

export function aprsHopsLabel(hops: number): string {
  return `${hops} hop${hops === 1 ? '' : 's'}`;
}
