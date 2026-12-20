import type { RouteLocationNormalizedLoaded, Router } from 'vue-router';
import { resolvePreferencesReturnTarget, preferencesReturnFullPath } from '~/utils/preferences-return';

const PREFERENCES_PATH_PREFIX = '/preferences';

export function isPreferencesRoute(route: Pick<RouteLocationNormalizedLoaded, 'path'>): boolean {
  return route.path.startsWith(PREFERENCES_PATH_PREFIX);
}

export function togglePreferences(router: Router, route: RouteLocationNormalizedLoaded): void {
  if (isPreferencesRoute(route)) {
    const { path } = resolvePreferencesReturnTarget(preferencesReturnFullPath());
    void router.replace(path);
    return;
  }

  void router.push(PREFERENCES_PATH_PREFIX);
}

export function exitPreferences(router: Router): void {
  const { path } = resolvePreferencesReturnTarget(preferencesReturnFullPath());
  void router.replace(path);
}
