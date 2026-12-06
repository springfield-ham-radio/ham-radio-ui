export type CardConnectMode = 'cat' | 'aprs' | 'packet' | 'monitor';

const SESSION_WORKSPACE_TABS = new Set(['cat', 'aprs', 'packet']);

export const CARD_CONNECT_MODE_LABEL: Record<CardConnectMode, string> = {
  cat: 'CAT',
  aprs: 'APRS',
  packet: 'Packet',
  monitor: 'Monitor only',
};

/**
 * Connect modes offered in the card name row (non-session Connect menu and labels).
 * Fixed order: CAT, APRS, Packet, Monitor only. APRS and Packet need a host profile;
 * Monitor only needs passive-monitor support on the APRS profile.
 */
export function cardConnectModesForRadio(input: {
  supportsCat: boolean;
  supportsAprs?: boolean;
  supportsPacket?: boolean;
  supportsMonitor?: boolean;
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

  if (input.supportsMonitor) {
    modes.push('monitor');
  }

  return modes;
}

/** Whether the active session tab can show Connect for its implied mode. */
export function cardSessionTabConnectable(input: {
  workspaceTab: string;
  modes: readonly CardConnectMode[];
  supportsAprsPassive: boolean;
}): boolean {
  const desired = cardDesiredSessionMode(input.workspaceTab);

  if (!desired) {
    return false;
  }

  if (desired === 'aprs') {
    if (input.workspaceTab === 'packet') {
      return input.modes.includes('packet');
    }

    return input.supportsAprsPassive;
  }

  return input.modes.includes(desired);
}

export function cardSessionSwitchTargetLabel(switchLabel: string | undefined): string {
  if (!switchLabel?.startsWith('Switch to ')) {
    return switchLabel ?? 'the new mode';
  }

  return switchLabel.slice('Switch to '.length);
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

/** Session mode implied by the active workspace tab (Packet shares the APRS COM hold). */
export function cardDesiredSessionMode(workspaceTab: string): CardConnectMode | undefined {
  if (workspaceTab === 'cat') {
    return 'cat';
  }

  if (workspaceTab === 'aprs' || workspaceTab === 'packet') {
    return 'aprs';
  }

  return undefined;
}

export function cardLiveSessionMode(input: {
  catLive: boolean;
  aprsLive: boolean;
}): CardConnectMode | undefined {
  if (input.catLive) {
    return 'cat';
  }

  if (input.aprsLive) {
    return 'aprs';
  }

  return undefined;
}

export function cardSessionSwitchLabel(input: {
  liveMode: CardConnectMode | undefined;
  workspaceTab: string;
  monitorOnlySelected?: boolean;
}): string | undefined {
  if (!isCardSessionWorkspaceTab(input.workspaceTab)) {
    return undefined;
  }

  const desired = cardDesiredSessionMode(input.workspaceTab);

  if (!input.liveMode || !desired) {
    return undefined;
  }

  if (input.liveMode === desired) {
    return undefined;
  }

  if (input.liveMode === 'cat' && desired === 'aprs') {
    if (input.workspaceTab === 'aprs' && input.monitorOnlySelected === true) {
      return 'Switch to Monitor';
    }

    return 'Switch to APRS';
  }

  if (input.liveMode === 'aprs' && desired === 'cat') {
    return 'Switch to CAT';
  }

  return undefined;
}
