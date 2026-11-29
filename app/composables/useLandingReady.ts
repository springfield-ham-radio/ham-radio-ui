import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';

/**
 * Sets `data-landing-ready` on `<html>` for Playwright screenshot capture.
 * Removed on unmount or when `ready` becomes false.
 */
export function useLandingReady(token: () => string, ready: () => boolean): void {
  const route = useRoute();

  function apply(): void {
    if (!landingFixtureEnabled(import.meta.dev, route.query.fixture)) {
      return;
    }

    const root = document.documentElement;

    if (ready()) {
      root.setAttribute('data-landing-ready', token());
    } else {
      root.removeAttribute('data-landing-ready');
    }
  }

  watch([() => route.query.fixture, ready], apply, { immediate: true });

  onBeforeUnmount(() => {
    if (landingFixtureEnabled(import.meta.dev, route.query.fixture)) {
      document.documentElement.removeAttribute('data-landing-ready');
    }
  });
}