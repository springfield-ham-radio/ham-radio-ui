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

/** True when APRS and CAT use the same serial path (including kiss-only fallback). */
export function cardSessionPortsShared(input: {
  aprsPath: string | undefined;
  catSavedPort: string | undefined;
  catBoundPort: string | undefined;
}): boolean {
  const aprs = input.aprsPath?.trim();

  if (!aprs) {
    return false;
  }

  const cat = (input.catBoundPort ?? input.catSavedPort)?.trim();

  if (!cat) {
    return false;
  }

  return aprs === cat;
}

export type CardSessionActionKind = 'connect' | 'connect-menu' | 'disconnect' | 'disconnect-menu' | 'stop';

export interface CardSessionActionMenuItem {
  id:
    | 'disconnect-cat'
    | 'disconnect-aprs'
    | 'disconnect-both'
    | 'disconnect'
    | 'switch-cat'
    | 'switch-aprs'
    | 'switch-monitor'
    | 'connect-cat'
    | 'connect-aprs'
    | 'connect-packet'
    | 'connect-monitor';
  label: string;
  icon?: string;
  dividerBefore?: boolean;
}

export interface CardSessionAction {
  kind: CardSessionActionKind;
  label: string;
  icon: string;
  items?: CardSessionActionMenuItem[];
  confirmBoth?: boolean;
  connectMode?: CardConnectMode;
  openCatDialog?: boolean;
  loading?: boolean;
  disabled?: boolean;
  disabledReason?: string;
}

export function cardSessionAction(input: {
  menuCapture: boolean;
  shared: boolean;
  workspaceTab: string;
  modes: readonly CardConnectMode[];
  catLive: boolean;
  aprsLive: boolean;
  catSupported: boolean;
  aprsSupported: boolean;
  monitorOnlySelected?: boolean;
  switchLabel?: string;
  catConnecting?: boolean;
  aprsConnecting?: boolean;
  connectDisabledReason?: string;
}): CardSessionAction | undefined {
  if (input.menuCapture) {
    return { kind: 'stop', label: 'Stop session', icon: 'i-lucide-circle-stop' };
  }

  const sessionTab = isCardSessionWorkspaceTab(input.workspaceTab);
  const desired = cardDesiredSessionMode(input.workspaceTab);
  const loading = Boolean(input.catConnecting || input.aprsConnecting);
  const disabled = Boolean(input.connectDisabledReason);
  const disabledReason = input.connectDisabledReason;

  if (input.shared) {
    const live = input.catLive || input.aprsLive;

    if (live) {
      const items: CardSessionActionMenuItem[] = [];

      if (input.switchLabel) {
        const id: CardSessionActionMenuItem['id'] =
          input.switchLabel === 'Switch to CAT'
            ? 'switch-cat'
            : input.switchLabel === 'Switch to Monitor'
              ? 'switch-monitor'
              : 'switch-aprs';

        items.push({
          id,
          label: input.switchLabel,
          icon: 'i-lucide-arrow-left-right',
        });
        items.push({ id: 'disconnect', label: 'Disconnect', icon: 'i-lucide-unplug', dividerBefore: true });
      } else {
        items.push({ id: 'disconnect', label: 'Disconnect', icon: 'i-lucide-unplug' });
      }

      return {
        kind: 'disconnect-menu',
        label: 'Disconnect',
        icon: 'i-lucide-unplug',
        items,
        loading,
      };
    }

    return connectActionForOffline(input, sessionTab, desired, loading, disabled, disabledReason);
  }

  if (sessionTab && desired) {
    if (desired === 'cat') {
      if (input.catLive) {
        return { kind: 'disconnect', label: 'Disconnect', icon: 'i-lucide-unplug', loading };
      }

      return {
        kind: 'connect',
        label: 'Connect',
        icon: 'i-lucide-plug',
        openCatDialog: true,
        loading: Boolean(input.catConnecting),
        disabled,
        disabledReason,
      };
    }

    if (input.aprsLive) {
      return { kind: 'disconnect', label: 'Disconnect', icon: 'i-lucide-unplug', loading };
    }

    return {
      kind: 'connect',
      label: 'Connect',
      icon: 'i-lucide-plug',
      connectMode:
        input.workspaceTab === 'aprs' && input.monitorOnlySelected ? 'monitor' : input.workspaceTab === 'packet' ? 'host' : 'host',
      loading: Boolean(input.aprsConnecting),
      disabled,
      disabledReason,
    };
  }

  if (input.catLive && input.aprsLive) {
    return {
      kind: 'disconnect-menu',
      label: 'Disconnect',
      icon: 'i-lucide-unplug',
      items: cardSessionDisconnectMenuItems({
        shared: false,
        catLive: true,
        aprsLive: true,
      }),
      loading,
    };
  }

  if (input.catLive || input.aprsLive) {
    return { kind: 'disconnect', label: 'Disconnect', icon: 'i-lucide-unplug', loading };
  }

  return connectActionForOffline(input, sessionTab, desired, loading, disabled, disabledReason);
}

function connectActionForOffline(
  input: {
    workspaceTab: string;
    modes: readonly CardConnectMode[];
    monitorOnlySelected?: boolean;
    catConnecting?: boolean;
    aprsConnecting?: boolean;
    connectDisabledReason?: string;
  },
  sessionTab: boolean,
  desired: CardConnectMode | undefined,
  loading: boolean,
  disabled: boolean,
  disabledReason: string | undefined,
): CardSessionAction {
  const label = cardConnectActionLabel({ workspaceTab: input.workspaceTab, modes: input.modes }) ?? 'Connect';
  const usesMenu = cardConnectUsesModeMenu(input.modes, input.workspaceTab);

  if (sessionTab && desired === 'cat') {
    return {
      kind: 'connect',
      label: 'Connect',
      icon: 'i-lucide-plug',
      openCatDialog: true,
      loading: Boolean(input.catConnecting),
      disabled,
      disabledReason,
    };
  }

  if (sessionTab && desired === 'aprs') {
    return {
      kind: 'connect',
      label: 'Connect',
      icon: 'i-lucide-plug',
      connectMode: input.workspaceTab === 'aprs' && input.monitorOnlySelected ? 'monitor' : 'host',
      loading: Boolean(input.aprsConnecting),
      disabled,
      disabledReason,
    };
  }

  if (usesMenu) {
    return {
      kind: 'connect-menu',
      label,
      icon: 'i-lucide-plug',
      items: input.modes.map((mode) => ({
        id:
          mode === 'cat'
            ? ('connect-cat' as const)
            : mode === 'monitor'
              ? ('connect-monitor' as const)
              : mode === 'packet'
                ? ('connect-packet' as const)
                : ('connect-aprs' as const),
        label: CARD_CONNECT_MODE_LABEL[mode],
        icon: 'i-lucide-plug',
      })),
      loading,
      disabled,
      disabledReason,
    };
  }

  const single = input.modes[0];

  return {
    kind: 'connect',
    label,
    icon: 'i-lucide-plug',
    connectMode: single,
    openCatDialog: single === 'cat',
    loading,
    disabled,
    disabledReason,
  };
}

export function cardSessionDisconnectMenuItems(input: {
  shared: boolean;
  catLive: boolean;
  aprsLive: boolean;
  switchLabel?: string;
}): CardSessionActionMenuItem[] {
  if (input.shared) {
    const items: CardSessionActionMenuItem[] = [];

    if (input.switchLabel) {
      const id: CardSessionActionMenuItem['id'] =
        input.switchLabel === 'Switch to CAT'
          ? 'switch-cat'
          : input.switchLabel === 'Switch to Monitor'
            ? 'switch-monitor'
            : 'switch-aprs';

      items.push({ id, label: input.switchLabel, icon: 'i-lucide-arrow-left-right' });
      items.push({ id: 'disconnect', label: 'Disconnect', icon: 'i-lucide-unplug', dividerBefore: true });
      return items;
    }

    return [{ id: 'disconnect', label: 'Disconnect', icon: 'i-lucide-unplug' }];
  }

  if (input.catLive && input.aprsLive) {
    return [
      { id: 'disconnect-cat', label: 'Disconnect CAT', icon: 'i-lucide-unplug' },
      { id: 'disconnect-aprs', label: 'Disconnect APRS', icon: 'i-lucide-unplug' },
      { id: 'disconnect-both', label: 'Disconnect both', icon: 'i-lucide-unplug', dividerBefore: true },
    ];
  }

  return [];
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
