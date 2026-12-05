import type { TabsItem } from '@nuxt/ui';
import type { DeveloperPanels } from '~/utils/developer-panels';

export interface RadioWorkspaceTabInput {
  supportsCat: boolean;
  supportsAprs: boolean;
  showDebugTab: boolean;
  panels: Pick<DeveloperPanels, 'radioDriver'>;
}

/** Persisted workspace tab before Hex Dump moved under Debug. */
export const LEGACY_HEX_WORKSPACE_TAB = 'hex';

export interface HealLegacyWorkspaceTabInput {
  radioHex: boolean;
  showDebugTab: boolean;
}

export function healLegacyWorkspaceActiveTab(
  tab: string,
  input: HealLegacyWorkspaceTabInput,
): { tab: string; debugPill?: string } {
  if (tab === LEGACY_HEX_WORKSPACE_TAB) {
    if (input.radioHex) {
      return { tab: 'debug', debugPill: LEGACY_HEX_WORKSPACE_TAB };
    }

    if (!input.showDebugTab) {
      return { tab: 'channels' };
    }

    return { tab: 'channels' };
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

  if (input.showDebugTab) {
    tabs.push({ label: 'Debug', icon: 'i-lucide-bug', slot: 'debug', value: 'debug' });
  }

  return tabs;
}