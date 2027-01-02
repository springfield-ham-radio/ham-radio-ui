import type { CallsignNameKind, CallsignNameRow } from '~/utils/callsign-names-db';

export function callsignNameLocationPart(city?: string | null, state?: string | null): string | undefined {
  const cityText = city?.trim();
  const stateText = state?.trim();

  if (cityText && stateText) {
    return `${cityText}, ${stateText}`;
  }

  return cityText || stateText || undefined;
}

export function callsignNameHoverLine(name: string, city?: string | null, state?: string | null): string {
  const place = callsignNameLocationPart(city, state);

  return place ? `${name} · ${place}` : name;
}

export function callsignNameMapFirstName(name: string, kind?: CallsignNameKind | null): string {
  if (kind === 'club') {
    return name;
  }

  const first = name.trim().split(/\s+/)[0];

  return first || name;
}

export function callsignInlineLabel(callDisplay: string, fullName: string): string {
  return `${callDisplay} · ${fullName}`;
}

export function callsignMapLabelText(callDisplay: string, name: string, kind?: CallsignNameKind | null): string {
  return callsignInlineLabel(callDisplay, callsignNameMapFirstName(name, kind));
}

export function displayNameFromRow(row: CallsignNameRow): string | undefined {
  if (row.notFound || !row.name?.trim()) {
    return undefined;
  }

  return row.name.trim();
}

export function lookupSourceLabel(source: CallsignNameRow['source']): string {
  return source === 'hamqth' ? 'HamQTH' : 'Callook';
}