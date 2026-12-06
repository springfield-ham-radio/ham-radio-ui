import { describe, expect, it } from 'vitest';
import type { ConnectionStatus } from '../../app/utils/connection-status.ts';
import {
  cardConnectionCountsAsConnected,
  radioBoardConnectedCount,
  radioCardCatConnected,
  radioPageStatusLine,
} from '../../app/utils/radio-page-status.ts';

describe('radio page status', () => {
  it('should format the empty and open status lines', () => {
    expect(radioPageStatusLine(0, 0)).toBe('No radios open');
    expect(radioPageStatusLine(2, 1)).toBe('2 open · 1 connected');
    expect(radioPageStatusLine(3, 0)).toBe('3 open · 0 connected');
  });

  it('should count cards whose aggregate status is connected or degraded', () => {
    const cards = [
      { id: 'a', catPort: '/dev/ttyUSB0' },
      { id: 'b' },
      { id: 'c' },
    ];
    const resolve = (card: (typeof cards)[number]): ConnectionStatus => {
      if (card.id === 'a') {
        return { state: 'connected', detail: 'CAT' };
      }

      if (card.id === 'b') {
        return { state: 'connected', detail: 'Monitor' };
      }

      return { state: 'disconnected' };
    };

    expect(radioBoardConnectedCount(cards, resolve)).toBe(2);
    expect(cardConnectionCountsAsConnected({ state: 'degraded', label: 'KISS waiting' })).toBe(true);
    expect(cardConnectionCountsAsConnected({ state: 'connecting' })).toBe(false);
  });

  it('should report whether one card has a live CAT session', () => {
    expect(radioCardCatConnected({ id: 'a', catPort: '/dev/ttyUSB0' }, ['/dev/ttyUSB0'])).toBe(true);
    expect(radioCardCatConnected({ id: 'a', catPort: '/dev/ttyUSB0' }, ['/dev/ttyUSB1'])).toBe(false);
    expect(radioCardCatConnected(undefined, ['/dev/ttyUSB0'])).toBe(false);
  });
});