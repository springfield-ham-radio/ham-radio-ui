import type { AprsStation } from '~/utils/aprs-stations';

export interface AprsRawSegment {
  text: string;
  tone: 'src' | 'dst' | 'path' | 'info' | 'plain';
}

const FREQ_RE = /(?:\b|T)(\d{3}(?:\.\d{1,4})?)\s*(?:M(?:Hz)?|kHz)?\b/i;

export function aprsCommentFrequencyHz(comment: string | undefined): number | undefined {
  if (!comment) {
    return undefined;
  }

  const match = comment.match(FREQ_RE);

  if (!match?.[1]) {
    return undefined;
  }

  let mhz = Number.parseFloat(match[1]);

  if (!Number.isFinite(mhz)) {
    return undefined;
  }

  if (mhz < 30) {
    mhz *= 10;
  }

  return Math.round(mhz * 1_000_000);
}

export function aprsRawSegments(raw: string): AprsRawSegment[] {
  const colon = raw.indexOf(':');

  if (colon < 0) {
    return [{ text: raw, tone: 'plain' }];
  }

  const header = raw.slice(0, colon);
  const info = raw.slice(colon + 1);
  const gt = header.indexOf('>');

  if (gt < 0) {
    return [
      { text: header, tone: 'plain' },
      { text: ':', tone: 'plain' },
      { text: info, tone: 'info' },
    ];
  }

  const src = header.slice(0, gt);
  const rest = header.slice(gt + 1);
  const comma = rest.indexOf(',');

  if (comma < 0) {
    return [
      { text: src, tone: 'src' },
      { text: '>', tone: 'plain' },
      { text: rest, tone: 'dst' },
      { text: ':', tone: 'plain' },
      { text: info, tone: 'info' },
    ];
  }

  const dst = rest.slice(0, comma);
  const path = rest.slice(comma);

  return [
    { text: src, tone: 'src' },
    { text: '>', tone: 'plain' },
    { text: dst, tone: 'dst' },
    { text: path, tone: 'path' },
    { text: ':', tone: 'plain' },
    { text: info, tone: 'info' },
  ];
}

export function formatAprsCoordinates(station: AprsStation): string | undefined {
  const position = station.position?.value;

  if (!position) {
    return undefined;
  }

  return `${position.latitude.toFixed(4)}°, ${position.longitude.toFixed(4)}° · ${position.label}`;
}
