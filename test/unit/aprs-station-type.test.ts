import { describe, expect, it } from 'vitest';
import { aprsStationType } from '~/utils/aprs-station-row';
import type { AprsStation } from '~/utils/aprs-stations';

function station(partial: Partial<AprsStation> & Pick<AprsStation, 'lastPacket'>): AprsStation {
  return {
    callsign: 'N0CALL-1',
    firstHeardAt: '2026-01-01T00:00:00.000Z',
    lastHeardAt: '2026-01-01T00:05:00.000Z',
    packetCount: 1,
    ...partial,
  };
}

describe('aprsStationType', () => {
  it('prefers WX from weather or underscore symbol', () => {
    expect(
      aprsStationType(
        station({
          lastPacket: { raw: '', path: [], position: { latitude: 30, longitude: -97, symbolTable: '/', symbolCode: '>' } },
          weather: { value: {}, heardAt: '2026-01-01T00:05:00.000Z' },
        } as AprsStation),
      ),
    ).toBe('wx');

    expect(
      aprsStationType(
        station({
          lastPacket: { raw: '', path: [], position: { latitude: 30, longitude: -97, symbolTable: '/', symbolCode: '_' } },
        }),
      ),
    ).toBe('wx');
  });

  it('classifies iGate, digipeater, mobile, fixed, and other by symbol', () => {
    expect(
      aprsStationType(
        station({ lastPacket: { raw: '', path: [], position: { latitude: 0, longitude: 0, symbolTable: '/', symbolCode: '&' } } }),
      ),
    ).toBe('igate');

    expect(
      aprsStationType(
        station({ lastPacket: { raw: '', path: [], position: { latitude: 0, longitude: 0, symbolTable: '/', symbolCode: '#' } } }),
      ),
    ).toBe('digi');

    expect(
      aprsStationType(
        station({ lastPacket: { raw: '', path: [], position: { latitude: 0, longitude: 0, symbolTable: '/', symbolCode: '>' } } }),
      ),
    ).toBe('mobile');

    expect(
      aprsStationType(
        station({ lastPacket: { raw: '', path: [], position: { latitude: 0, longitude: 0, symbolTable: '\\', symbolCode: 'k' } } }),
      ),
    ).toBe('mobile');

    expect(
      aprsStationType(
        station({ lastPacket: { raw: '', path: [], position: { latitude: 0, longitude: 0, symbolTable: '/', symbolCode: '[' } } }),
      ),
    ).toBe('mobile');

    expect(
      aprsStationType(
        station({ lastPacket: { raw: '', path: [], position: { latitude: 0, longitude: 0, symbolTable: '/', symbolCode: '-' } } }),
      ),
    ).toBe('fixed');

    expect(
      aprsStationType(
        station({ lastPacket: { raw: '', path: [], position: { latitude: 0, longitude: 0, symbolTable: '/', symbolCode: 'r' } } }),
      ),
    ).toBe('other');
  });
});