import {
  CARD_CONNECT_MODE_LABEL,
  type CardConnectMode,
  isCardSessionWorkspaceTab,
} from '~/utils/card-connect-modes';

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

export function cardDesiredSessionMode(workspaceTab: string): CardConnectMode | undefined {
  if (workspaceTab === 'cat') {
    return 'cat';
  }

  if (workspaceTab === 'aprs' || workspaceTab === 'packet') {
    return 'aprs';
  }

  return undefined;
}

export function cardSessionSwitchLabel(input: {
  liveMode: CardConnectMode | undefined;
  workspaceTab: string;
}): string | undefined {
  const desired = cardDesiredSessionMode(input.workspaceTab);

  if (!input.liveMode || !desired || input.liveMode === desired) {
    return undefined;
  }

  if (!isCardSessionWorkspaceTab(input.workspaceTab)) {
    return undefined;
  }

  return `Switch to ${CARD_CONNECT_MODE_LABEL[desired]}`;
}