export const REFERENCE_PAGE_HELP =
  'Offline operating reference. No radio needs to be selected, installed, or connected.';

export function referencePageStatusLine(verifiedOn: string): string {
  return `Offline · verified ${verifiedOn}`;
}