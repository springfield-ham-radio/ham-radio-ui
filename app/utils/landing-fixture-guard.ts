/**
 * Dev-only `?fixture=landing` guard. In production builds `import.meta.dev` is false
 * so callers fold away and the landing modules are tree-shaken.
 */
export function landingFixtureEnabled(dev: boolean, fixture: unknown): boolean {
  return dev && fixture === 'landing';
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
