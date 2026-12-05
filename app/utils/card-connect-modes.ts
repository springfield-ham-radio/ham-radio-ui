export type CardConnectMode = 'cat' | 'aprs' | 'packet';

const SESSION_WORKSPACE_TABS = new Set(['cat', 'aprs', 'packet']);

export const CARD_CONNECT_MODE_LABEL: Record<CardConnectMode, string> = {
  cat: 'CAT',
  aprs: 'APRS',
  packet: 'Packet',
};

/** Supported connect modes for this radio profile, fixed order CAT → APRS → Packet. */
export function cardConnectModesForRadio(input: {
  supportsCat: boolean;
  supportsAprs?: boolean;
  supportsPacket?: boolean;
}): CardConnectMode[] {
  const modes: CardConnectMode[] = [];

  if (input.supportsCat) {
    modes.push('cat');
  }

  if (input.supportsAprs) {
    modes.push('aprs');
  }

  if (input.supportsPacket) {
    modes.push('packet');
  }

  return modes;
}

export function isCardSessionWorkspaceTab(tab: string): boolean {
  return SESSION_WORKSPACE_TABS.has(tab);
}

export function cardConnectActionLabel(input: {
  workspaceTab: string;
  modes: readonly CardConnectMode[];
}): string | undefined {
  if (input.modes.length === 0) {
    return undefined;
  }

  if (isCardSessionWorkspaceTab(input.workspaceTab)) {
    return 'Connect';
  }

  if (input.modes.length === 1) {
    return `Connect · ${CARD_CONNECT_MODE_LABEL[input.modes[0]]}`;
  }

  return 'Connect';
}

export function cardConnectUsesModeMenu(modes: readonly CardConnectMode[], workspaceTab: string): boolean {
  return modes.length >= 2 && !isCardSessionWorkspaceTab(workspaceTab);
}
