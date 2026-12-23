/**
 * Dev-only `?fixture=landing` guard. In production builds `import.meta.dev` is false
 * so callers fold away and the landing modules are tree-shaken.
 */
export function landingFixtureEnabled(dev: boolean, fixture: unknown): boolean {
  return dev && fixture === 'landing';
}

export type LandingSessionPreview = 'kiss' | 'both' | 'cat' | 'offline' | 'shared';

/** Landing `session=` values for card header screenshot fixtures. */
export function landingSessionPreview(
  dev: boolean,
  fixture: unknown,
  session: unknown,
): LandingSessionPreview | undefined {
  if (!landingFixtureEnabled(dev, fixture) || typeof session !== 'string') {
    return undefined;
  }

  if (session === 'kiss' || session === 'both' || session === 'cat' || session === 'offline' || session === 'shared') {
    return session;
  }

  return undefined;
}

/** Second serial path for landing separate-port session previews. */
export function landingSessionAprsFixturePort(): string {
  return '/dev/cu.usbserial-aprs-landing';
}

export function landingSessionCatSeed(preview: LandingSessionPreview | undefined): boolean {
  return preview === 'cat' || preview === 'both' || preview === 'shared';
}

export function landingSessionKissPreview(
  preview: LandingSessionPreview | undefined,
  tab: unknown,
): boolean {
  if (preview === 'offline' || preview === 'cat') {
    return false;
  }

  if (preview === 'kiss' || preview === 'both' || preview === 'shared') {
    return true;
  }

  return landingKissTab(tab);
}

/** Landing `tab=` values whose screenshots show a confirmed KISS host session. */
export function landingKissTab(tab: unknown): boolean {
  return tab === 'aprs' || tab === 'packet' || tab === 'cat';
}

/** Current `fixture` query on the client before router state is available. */
export function devFixtureQueryOnClient(): string | null {
  if (!import.meta.client || !import.meta.dev) {
    return null;
  }

  return new URLSearchParams(window.location.search).get('fixture');
}

/** Read the query on the client before router state is available (e.g. useState init). */
export function landingFixtureActiveOnClient(): boolean {
  return landingFixtureEnabled(import.meta.dev, devFixtureQueryOnClient());
}

/** Any dev `?fixture=` URL — skip onboarding shell and other launch chrome for screenshots. */
export function devScreenshotFixtureOnClient(): boolean {
  return devFixtureQueryOnClient() !== null;
}
