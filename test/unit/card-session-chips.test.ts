import { describe, expect, it } from 'vitest';
import { cardSessionChips, cardSessionPortName } from '../../app/utils/card-session-chips';

describe('cardSessionPortName', () => {
  it('should read the port phrase from driver hints', () => {
    expect(cardSessionPortName('Use the PC jack for APRS KISS.', 'fallback')).toBe('PC jack');
  });
});

describe('cardSessionChips', () => {
  it('should show KISS connecting before confirmation', () => {
    const chips = cardSessionChips({
      shared: true,
      supportsCat: true,
      supportsAprs: true,
      catLive: false,
      aprsLive: true,
      kissLive: true,
      monitorOnly: false,
      catConnecting: false,
      aprsConnecting: false,
      catError: false,
      aprsError: false,
      aprsHost: { detectPhase: 'waiting-traffic', kissConfirmed: false },
    });

    expect(chips).toHaveLength(1);
    expect(chips[0]?.state).toBe('connecting');
    expect(chips[0]?.label).toContain('Connecting');
  });

  it('should show APRS error when detection fails', () => {
    const chips = cardSessionChips({
      shared: true,
      supportsCat: false,
      supportsAprs: true,
      catLive: false,
      aprsLive: true,
      kissLive: true,
      monitorOnly: false,
      catConnecting: false,
      aprsConnecting: false,
      catError: false,
      aprsError: false,
      aprsHost: { detectPhase: 'failed', kissConfirmed: false },
    });

    expect(chips[0]?.state).toBe('error');
    expect(chips[0]?.label).toContain('APRS error');
  });

  it('should show separate idle chips when both ports are available but offline', () => {
    const chips = cardSessionChips({
      shared: false,
      supportsCat: true,
      supportsAprs: true,
      catLive: false,
      aprsLive: false,
      kissLive: false,
      monitorOnly: false,
      catConnecting: false,
      aprsConnecting: false,
      catError: false,
      aprsError: false,
    });

    expect(chips).toHaveLength(2);
    expect(chips.map((chip) => chip.state)).toEqual(['idle', 'idle']);
  });

  it('should show live CAT and idle APRS on separate ports', () => {
    const chips = cardSessionChips({
      shared: false,
      supportsCat: true,
      supportsAprs: true,
      catLive: true,
      aprsLive: false,
      kissLive: false,
      monitorOnly: false,
      catConnecting: false,
      aprsConnecting: false,
      catError: false,
      aprsError: false,
    });

    expect(chips).toHaveLength(2);
    expect(chips[0]?.state).toBe('live');
    expect(chips[1]?.state).toBe('idle');
  });
});