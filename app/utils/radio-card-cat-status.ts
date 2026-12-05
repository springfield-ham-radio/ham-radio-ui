import { connectionCount, type ConnectionStatus } from '~/utils/connection-status';

export const CAT_SESSION_HELP =
  'Live control for this radio. Connect uses its saved serial port unless you choose another.';

const LIVE_CAT_TOOLTIP = 'Live CAT session on this serial port.';

const CONNECT_FAILED_TOOLTIP = 'The last connect attempt failed. See the message below.';

const MENU_CAPTURE_TOOLTIP =
  'This programming port stays reserved for menu capture until you restore the radio and export, or stop the session. Read and Write on this card are paused.';

export function menuCaptureConnectionStatus(): ConnectionStatus {
  return {
    state: 'connected',
    label: 'Menu capture',
    tooltip: MENU_CAPTURE_TOOLTIP,
  };
}

export function catCardConnectionStatus(input: {
  menuCaptureActive: boolean;
  cardHasRadioId: boolean;
  visibleLiveCount: number;
  cardConnected: boolean;
  connectingForCard: boolean;
  connectFailedForCard: boolean;
}): ConnectionStatus | undefined {
  if (input.menuCaptureActive) {
    return menuCaptureConnectionStatus();
  }

  if (input.connectingForCard) {
    return { state: 'connecting' };
  }

  if (input.connectFailedForCard) {
    return {
      state: 'error',
      label: 'Connect failed',
      tooltip: CONNECT_FAILED_TOOLTIP,
    };
  }

  if (input.visibleLiveCount === 0) {
    return undefined;
  }

  if (input.cardHasRadioId && input.cardConnected) {
    return {
      state: 'connected',
      detail: 'CAT',
      tooltip: LIVE_CAT_TOOLTIP,
    };
  }

  if (!input.cardHasRadioId) {
    return connectionCount(input.visibleLiveCount);
  }

  return { state: 'connected', detail: 'CAT', tooltip: LIVE_CAT_TOOLTIP };
}