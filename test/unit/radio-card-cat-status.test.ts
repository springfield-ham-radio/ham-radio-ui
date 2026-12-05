import { describe, expect, it } from 'vitest';
import { catCardConnectionStatus, menuCaptureConnectionStatus } from '../../app/utils/radio-card-cat-status.ts';

describe('catCardConnectionStatus', () => {
  it('should prioritize menu capture, connecting, and errors before connected', () => {
    expect(menuCaptureConnectionStatus().label).toBe('Menu capture');

    const connectingStatus = catCardConnectionStatus({
      menuCaptureActive: false,
      cardHasRadioId: true,
      visibleLiveCount: 1,
      cardConnected: true,
      connectingForCard: true,
      connectFailedForCard: false,
    });

    expect(connectingStatus?.state).toBe('connecting');

    const failedStatus = catCardConnectionStatus({
      menuCaptureActive: false,
      cardHasRadioId: true,
      visibleLiveCount: 0,
      cardConnected: false,
      connectingForCard: false,
      connectFailedForCard: true,
    });

    expect(failedStatus?.label).toBe('Connect failed');

    expect(
      catCardConnectionStatus({
        menuCaptureActive: false,
        cardHasRadioId: true,
        visibleLiveCount: 1,
        cardConnected: true,
        connectingForCard: false,
        connectFailedForCard: false,
      }),
    ).toEqual({
      state: 'connected',
      detail: 'CAT',
      tooltip: 'Live CAT session on this serial port.',
    });
  });

  it('should hide the badge when nothing is live', () => {
    expect(
      catCardConnectionStatus({
        menuCaptureActive: false,
        cardHasRadioId: true,
        visibleLiveCount: 0,
        cardConnected: false,
        connectingForCard: false,
        connectFailedForCard: false,
      }),
    ).toBeUndefined();
  });
});