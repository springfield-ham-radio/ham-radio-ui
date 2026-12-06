import { describe, expect, it } from 'vitest';
import type { CardConnectionLookup } from '../../app/composables/useCardConnectionStatus.ts';
import {
  buildCardConnectionParts,
  buildCardConnectionStatus,
  buildCardOpenPillStatus,
  radioOpenPillAccessibleName,
  radioOpenPillTooltip,
} from '../../app/composables/useCardConnectionStatus.ts';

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

describe('useCardConnectionStatus helpers', () => {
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

  it('should list both sources in the open-radio pill tooltip', () => {
    const { entries } = buildCardConnectionParts(
      'home',
      lookup({
        cards: [{ id: 'home', catPort: '/dev/cat' }],
        livePorts: ['/dev/cat'],
      }),
    );

    expect(radioOpenPillTooltip('Home', entries)).toBe('Home. CAT: Connected');
    expect(radioOpenPillAccessibleName('Home', buildCardOpenPillStatus('home', 'Home', lookup({
      cards: [{ id: 'home', catPort: '/dev/cat' }],
      livePorts: ['/dev/cat'],
    })))).toBe('Home, connected');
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