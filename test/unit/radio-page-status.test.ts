import { describe, expect, it } from 'vitest';
import {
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

  it('should count connected cards by live CAT port', () => {
    const cards = [
      { id: 'a', catPort: '/dev/ttyUSB0' },
      { id: 'b', catPort: '/dev/ttyUSB1' },
      { id: 'c' },
    ];

    expect(radioBoardConnectedCount(cards, ['/dev/ttyUSB0'])).toBe(1);
    expect(radioBoardConnectedCount(cards, ['/dev/ttyUSB0', '/dev/ttyUSB1'])).toBe(2);
    expect(radioBoardConnectedCount(cards, [])).toBe(0);
  });

  it('should report whether one card has a live CAT session', () => {
    expect(radioCardCatConnected({ id: 'a', catPort: '/dev/ttyUSB0' }, ['/dev/ttyUSB0'])).toBe(true);
    expect(radioCardCatConnected({ id: 'a', catPort: '/dev/ttyUSB0' }, ['/dev/ttyUSB1'])).toBe(false);
    expect(radioCardCatConnected(undefined, ['/dev/ttyUSB0'])).toBe(false);
  });
});
