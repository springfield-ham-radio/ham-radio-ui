import { describe, expect, it } from 'vitest';
import {
  cardSessionChips,
  cardSessionPortName,
  type CardSessionChipsInput,
} from '../../app/utils/card-session-chips';

function input(overrides: Partial<CardSessionChipsInput>): CardSessionChipsInput {
  return {
    shared: false,
    supportsCat: true,
    supportsAprs: true,
    catLive: false,
    aprsLive: false,
    kissLive: false,
    catConnecting: false,
    aprsConnecting: false,
    catError: false,
    aprsError: false,
    ...overrides,
  };
}

function labels(overrides: Partial<CardSessionChipsInput>): string[] {
  return cardSessionChips(input(overrides)).map((chip) => chip.label);
}

describe('cardSessionPortName', () => {
  it('should read the port phrase from driver hints', () => {
    expect(cardSessionPortName('Use the PC jack for APRS KISS.', 'fallback')).toBe('PC jack');
    expect(cardSessionPortName(undefined, 'CAT port')).toBe('CAT port');
  });
});

describe('cardSessionChips', () => {
  it('should show one KISS chip on a shared port with confirmed KISS', () => {
    expect(labels({ shared: true, aprsLive: true, kissLive: true, kissConfirmed: true })).toEqual(['✓ KISS']);
  });

  it('should show CAT and KISS chips when both separate ports are live', () => {
    expect(labels({ catLive: true, aprsLive: true, kissLive: true, kissConfirmed: true })).toEqual([
      '✓ CAT',
      '✓ KISS',
    ]);
  });

  it('should show live CAT with a dashed idle APRS peer on separate ports', () => {
    const chips = cardSessionChips(input({ catLive: true }));

    expect(chips.map((chip) => chip.label)).toEqual(['✓ CAT', '○ APRS']);
    expect(chips.map((chip) => chip.state)).toEqual(['live', 'idle']);
    expect(chips[1]?.tooltipSecondLine).toBe('Connect from the APRS tab.');
  });

  it('should collapse to one Offline chip when nothing is live', () => {
    const chips = cardSessionChips(input({}));

    expect(chips.map((chip) => chip.label)).toEqual(['○ Offline']);
    expect(chips[0]?.ariaLabel).toBe('Radio offline');
    expect(chips[0]?.canDisconnect).toBe(false);
  });

  it('should show the CAT chip when CAT holds a shared port', () => {
    expect(labels({ shared: true, catLive: true })).toEqual(['✓ CAT']);
  });

  it('should show Connecting… for an unconfirmed KISS host session', () => {
    const chips = cardSessionChips(
      input({ shared: true, aprsLive: true, kissLive: true, kissConfirmed: false, detectPhase: 'waiting-traffic' }),
    );

    expect(chips[0]?.state).toBe('connecting');
    expect(chips[0]?.label).toBe('◌ Connecting…');
  });

  it('should show an APRS error with the port busy tooltip when detection fails', () => {
    const chips = cardSessionChips(
      input({ supportsCat: false, shared: true, aprsLive: true, kissLive: true, detectPhase: 'failed' }),
    );

    expect(chips[0]?.state).toBe('error');
    expect(chips[0]?.label).toBe('⚠ APRS error');
    expect(chips[0]?.tooltip).toBe('Port busy · Click for details');
  });

  it('should label Monitor only sessions APRS', () => {
    expect(labels({ aprsLive: true, kissLive: false })).toEqual(['○ CAT', '✓ APRS']);
  });

  it('should put the port first in tooltips with the baud', () => {
    const chips = cardSessionChips(input({ catLive: true, catBaud: 9600, catPortPath: '/dev/ttyUSB0' }));

    expect(chips[0]?.tooltip).toBe('CAT · CAT port · 9600 baud');
    expect(chips[0]?.diagnostics).toContain('Device: /dev/ttyUSB0');
  });
});
