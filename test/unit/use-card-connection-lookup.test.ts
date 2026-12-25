import { describe, expect, it } from 'vitest';
import type { CardConnectionLookup } from '../../app/composables/useCardConnectionLookup.ts';
import {
  activeConnectionSourceTooltip,
  buildCardConnectionParts,
  buildCardConnectionStatus,
  buildCardOpenPillStatus,
  pillStateSuffixFromAggregate,
} from '../../app/composables/useCardConnectionLookup.ts';

function lookup(partial: Partial<CardConnectionLookup> = {}): CardConnectionLookup {
  return {
    cards: [],
    livePorts: [],
    catConnecting: false,
    catError: false,
    connectingCardId: undefined,
    failedConnectCardId: undefined,
    menuCaptureActive: () => false,
    aprsSnapshots: {},
    aprsHostSnapshots: {},
    aprsMonitorConnecting: {},
    aprsHostConnecting: {},
    ...partial,
  };
}

describe('card connection lookup helpers', () => {
  it('should aggregate CAT and APRS, preferring the worse state', () => {
    const status = buildCardConnectionStatus(
      'home',
      lookup({
        cards: [{ id: 'home', catPort: '/dev/cat' }],
        livePorts: ['/dev/cat'],
        aprsHostSnapshots: {
          home: {
            connected: true,
            path: '/dev/aprs',
            kissConfirmed: false,
            detectPhase: 'listening',
            commandPhase: 'idle',
          } as import('../../app/utils/aprs-host-session.ts').AprsHostSnapshot,
        },
      }),
    );

    expect(status.state).toBe('connecting');
  });

  it('should report a confirmed KISS session for the landing preview', () => {
    const status = buildCardConnectionStatus('home', lookup({ kissPreview: true }));

    expect(status.state).toBe('connected');
    expect(status.detail).toBe('KISS');
  });

  it('should build the open-radio pill badge and suffix from the aggregate', () => {
    const { entries } = buildCardConnectionParts(
      'home',
      lookup({
        cards: [{ id: 'home', catPort: '/dev/cat' }],
        livePorts: ['/dev/cat'],
      }),
    );

    expect(activeConnectionSourceTooltip(entries)).toBe('CAT: Connected');

    const pill = buildCardOpenPillStatus('home', 'Home', lookup({
      cards: [{ id: 'home', catPort: '/dev/cat' }],
      livePorts: ['/dev/cat'],
    }));

    expect(pill.badge).toEqual({
      state: 'connected',
      label: 'Home',
      tooltip: 'CAT: Connected',
    });
    expect(pill.suffix).toBe(pillStateSuffixFromAggregate({ state: 'connected', detail: 'CAT' }));
    expect(pill.suffix).toBe(', connected');
  });

  it('should report APRS monitor sessions as connected', () => {
    const status = buildCardConnectionStatus(
      'mobile',
      lookup({
        cards: [{ id: 'mobile' }],
        aprsSnapshots: {
          mobile: {
            connected: true,
            path: '/dev/aprs',
            log: [],
          },
        },
      }),
    );

    expect(status.state).toBe('connected');
    expect(status.detail).toBe('Monitor');
  });
});
