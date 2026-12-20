import { APP_NAME } from '~/utils/app-name';
import { sectionDefinition, sectionForPath } from '~/utils/app-sections';

export interface PreferencesReturnTarget {
  label: string;
  path: string;
}

let returnFullPath: string | undefined;

export function resetPreferencesReturnForTests(): void {
  returnFullPath = undefined;
}

export function recordPreferencesReturnFrom(fromFullPath: string): void {
  if (!fromFullPath || fromFullPath.startsWith('/preferences')) {
    return;
  }

  returnFullPath = fromFullPath;
}

export function preferencesReturnFullPath(): string | undefined {
  return returnFullPath;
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

export function preferencesBackLabelForPathname(pathname: string): string {
  if (!pathname || shouldFallbackPreferencesReturn(pathname)) {
    return `← Back to ${APP_NAME}`;
  }

  const section = sectionForPath(pathname);
  return `← Back to ${sectionDefinition(section).label}`;
}

export function resolvePreferencesReturnTarget(stored?: string): PreferencesReturnTarget {
  if (!stored) {
    return { label: `← Back to ${APP_NAME}`, path: '/' };
  }

  const pathname = pathnameFromFullPath(stored);

  if (shouldFallbackPreferencesReturn(pathname)) {
    return { label: `← Back to ${APP_NAME}`, path: '/' };
  }

  return {
    label: preferencesBackLabelForPathname(pathname),
    path: stored,
  };
}