import type { TabsItem } from '@nuxt/ui';
import type { DeveloperPanels } from '~/utils/developer-panels';

export interface RadioWorkspaceTabInput {
  supportsCat: boolean;
  supportsAprs: boolean;
  panels: Pick<DeveloperPanels, 'radioDriver' | 'radioDebug'>;
}

/** Persisted workspace tab before Hex Dump moved under Debug. */
export const LEGACY_HEX_WORKSPACE_TAB = 'hex';

export function normalizeWorkspaceQueryTab(tab: unknown): string | undefined {
  if (typeof tab === 'string') {
    return tab;
  }

  if (Array.isArray(tab) && typeof tab[0] === 'string') {
    return tab[0];
  }

  return undefined;
}

export function isLandingWorkspaceDeepLink(
  landingFixture: boolean,
  path: string,
  tab: unknown,
  current: string,
): boolean {
  const queryTab = normalizeWorkspaceQueryTab(tab);

  return (
    landingFixture &&
    path === '/' &&
    (queryTab === 'cat' || queryTab === 'aprs' || queryTab === 'packet') &&
    queryTab === current
  );
}

/** Align persisted workspace tab when capability-driven tab items change. */
export function nextWorkspaceActiveTabForVisibleItems(
  visible: string[],
  current: string,
  input: { legacyHexTab: string; keepCurrentWhileLandingDeepLink: boolean },
): string {
  if (current === input.legacyHexTab || current === 'debug') {
    if (visible.includes('debug')) {
      return 'debug';
    }

    return 'channels';
  }

  if (!visible.some((value) => value === current)) {
    if (input.keepCurrentWhileLandingDeepLink) {
      return current;
    }

    return 'channels';
  }

  return current;
}

export function healLegacyWorkspaceActiveTab(
  tab: string,
  input: { radioDebug: boolean },
): { tab: string; debugPill?: string } {
  if (tab === 'debug' || tab === LEGACY_HEX_WORKSPACE_TAB) {
    if (!input.radioDebug) {
      return { tab: 'channels' };
    }

    if (tab === LEGACY_HEX_WORKSPACE_TAB) {
      return { tab: 'debug', debugPill: LEGACY_HEX_WORKSPACE_TAB };
    }

    return { tab: 'debug' };
  }

  return { tab };
}

export function radioWorkspaceTabs(input: RadioWorkspaceTabInput): TabsItem[] {
  const tabs: TabsItem[] = [
    { label: 'Channels', icon: 'i-lucide-list', slot: 'channels', value: 'channels' },
    { label: 'Settings', icon: 'i-lucide-sliders-horizontal', slot: 'settings', value: 'settings' },
  ];

  if (input.supportsCat) {
    tabs.push({ label: 'CAT', icon: 'i-lucide-antenna', slot: 'cat', value: 'cat' });
  }

  if (input.supportsAprs) {
    tabs.push({ label: 'APRS', icon: 'i-lucide-radio', slot: 'aprs', value: 'aprs' });
    tabs.push({ label: 'Packet', icon: 'i-lucide-waypoints', slot: 'packet', value: 'packet' });
  }

  if (input.panels.radioDriver) {
    tabs.push({ label: 'Driver', icon: 'i-lucide-cable', slot: 'driver', value: 'driver' });
  }

  if (input.panels.radioDebug) {
    tabs.push({ label: 'Debug', icon: 'i-lucide-bug', slot: 'debug', value: 'debug' });
  }

  return tabs;
}