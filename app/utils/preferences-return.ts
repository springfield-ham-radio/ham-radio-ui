import { ref } from 'vue';
import { APP_NAME } from '~/utils/app-name';
import { APP_SECTIONS, sectionDefinition, sectionForPath } from '~/utils/app-sections';

export interface PreferencesReturnTarget {
  label: string;
  path: string;
}

export const preferencesReturnFullPathRef = ref<string | undefined>(undefined);

const hamBenchReturnTarget = (): PreferencesReturnTarget => ({
  label: `← Back to ${APP_NAME}`,
  path: '/',
});

export function resetPreferencesReturnForTests(): void {
  preferencesReturnFullPathRef.value = undefined;
}

export function shouldRecordPreferencesReturnFrom(from: {
  path: string;
  matched: { length: number };
}): boolean {
  if (from.matched.length === 0) {
    return false;
  }

  if (!from.path || from.path.startsWith('/preferences')) {
    return false;
  }

  return true;
}

export function recordPreferencesReturnFrom(fromFullPath: string): void {
  if (!fromFullPath || fromFullPath.startsWith('/preferences')) {
    return;
  }

  preferencesReturnFullPathRef.value = fromFullPath;
}

export function preferencesReturnFullPath(): string | undefined {
  return preferencesReturnFullPathRef.value;
}

export function pathnameFromFullPath(fullPath: string): string {
  try {
    return new URL(fullPath, 'http://hambench.local').pathname;
  } catch {
    return fullPath.split('?')[0] ?? '/';
  }
}

export function shouldFallbackPreferencesReturn(pathname: string): boolean {
  return pathname.startsWith('/whats-new') || pathname.startsWith('/preferences');
}

/** True when pathname maps to a top-level app section (Radio home `/` included). */
export function pathnameMatchesKnownSection(pathname: string): boolean {
  if (shouldFallbackPreferencesReturn(pathname)) {
    return false;
  }

  if (pathname === '/') {
    return true;
  }

  return APP_SECTIONS.some(
    (section) =>
      section.path !== '/' &&
      (pathname === section.path || pathname.startsWith(`${section.path}/`)),
  );
}

export function preferencesBackLabelForPathname(pathname: string): string {
  const section = sectionForPath(pathname);
  return `← Back to ${sectionDefinition(section).label}`;
}

export function resolvePreferencesReturnTarget(stored?: string): PreferencesReturnTarget {
  if (!stored) {
    return hamBenchReturnTarget();
  }

  const pathname = pathnameFromFullPath(stored);

  if (shouldFallbackPreferencesReturn(pathname) || !pathnameMatchesKnownSection(pathname)) {
    return hamBenchReturnTarget();
  }

  return {
    label: preferencesBackLabelForPathname(pathname),
    path: stored,
  };
}
