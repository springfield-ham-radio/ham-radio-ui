import { describe, expect, it } from 'vitest';
import {
  cardConnectActionLabel,
  cardConnectModesForRadio,
  cardConnectUsesModeMenu,
  cardSessionAction,
  cardSessionPortsShared,
  cardSessionSwitchLabel,
  cardSessionSwitchTargetLabel,
  cardSessionTabConnectable,
} from '../../app/utils/card-connect-modes.ts';

describe('cardConnectModesForRadio', () => {
  it('should list supported modes in CAT, APRS, Packet, Monitor only order', () => {
    expect(cardConnectModesForRadio({ supportsCat: true })).toEqual(['cat']);
    expect(
      cardConnectModesForRadio({
        supportsCat: true,
        supportsAprs: true,
        supportsPacket: true,
        supportsMonitor: true,
      }),
    ).toEqual(['cat', 'aprs', 'packet', 'monitor']);
    expect(
      cardConnectModesForRadio({
        supportsCat: true,
        supportsAprs: false,
        supportsPacket: false,
        supportsMonitor: true,
      }),
    ).toEqual(['cat', 'monitor']);
    expect(cardConnectModesForRadio({ supportsMonitor: true })).toEqual(['monitor']);
  });
});

describe('cardSessionTabConnectable', () => {
  it('should allow APRS tab Connect on passive-only profiles without a menu APRS mode', () => {
    expect(
      cardSessionTabConnectable({
        workspaceTab: 'aprs',
        modes: ['cat', 'monitor'],
        supportsAprsPassive: true,
      }),
    ).toBe(true);
    expect(
      cardSessionTabConnectable({
        workspaceTab: 'packet',
        modes: ['cat', 'monitor'],
        supportsAprsPassive: true,
      }),
    ).toBe(false);
  });
});

describe('cardSessionSwitchTargetLabel', () => {
  it('should strip the Switch to prefix for the confirm dialog', () => {
    expect(cardSessionSwitchTargetLabel('Switch to APRS')).toBe('APRS');
    expect(cardSessionSwitchTargetLabel(undefined)).toBe('the new mode');
  });
});

describe('cardConnectActionLabel', () => {
  it('should use Connect on session tabs and Connect · MODE on non-session tabs with one mode', () => {
    expect(cardConnectActionLabel({ workspaceTab: 'cat', modes: ['cat'] })).toBe('Connect');
    expect(cardConnectActionLabel({ workspaceTab: 'channels', modes: ['cat'] })).toBe('Connect · CAT');
    expect(cardConnectActionLabel({ workspaceTab: 'channels', modes: ['monitor'] })).toBe('Connect · Monitor only');
    expect(cardConnectActionLabel({ workspaceTab: 'driver', modes: ['cat'] })).toBe('Connect · CAT');
  });
});

describe('cardConnectUsesModeMenu', () => {
  it('should use a dropdown only for multiple modes on non-session tabs', () => {
    expect(cardConnectUsesModeMenu(['cat'], 'channels')).toBe(false);
    expect(cardConnectUsesModeMenu(['cat', 'aprs'], 'channels')).toBe(true);
    expect(cardConnectUsesModeMenu(['cat', 'monitor'], 'channels')).toBe(true);
    expect(cardConnectUsesModeMenu(['cat', 'aprs'], 'cat')).toBe(false);
  });
});

describe('cardSessionPortsShared', () => {
  it('should be true when APRS and CAT paths match', () => {
    expect(
      cardSessionPortsShared({
        aprsPath: '/dev/ttyUSB0',
        catSavedPort: '/dev/ttyUSB0',
        catBoundPort: undefined,
      }),
    ).toBe(true);
  });

  it('should be false when ports differ', () => {
    expect(
      cardSessionPortsShared({
        aprsPath: '/dev/ttyUSB1',
        catSavedPort: '/dev/ttyUSB0',
        catBoundPort: '/dev/ttyUSB0',
      }),
    ).toBe(false);
  });
});

describe('cardSessionAction', () => {
  const modes = ['cat', 'aprs', 'packet', 'monitor'] as const;

  it('should offer a disconnect menu on shared live ports with switch', () => {
    const action = cardSessionAction({
      menuCapture: false,
      shared: true,
      workspaceTab: 'aprs',
      modes,
      catLive: false,
      aprsLive: true,
      catSupported: true,
      aprsSupported: true,
      switchLabel: 'Switch to CAT',
    });

    expect(action?.kind).toBe('disconnect-menu');
    expect(action?.items?.map((item) => item.label)).toEqual(['Switch to CAT', 'Disconnect']);
  });

  it('should disconnect only the active session on a separate-port session tab', () => {
    const action = cardSessionAction({
      menuCapture: false,
      shared: false,
      workspaceTab: 'cat',
      modes,
      catLive: true,
      aprsLive: true,
      catSupported: true,
      aprsSupported: true,
    });

    expect(action).toEqual(expect.objectContaining({ kind: 'disconnect', label: 'Disconnect' }));
  });

  it('should expose a dual disconnect menu off session tabs when both ports are live', () => {
    const action = cardSessionAction({
      menuCapture: false,
      shared: false,
      workspaceTab: 'channels',
      modes,
      catLive: true,
      aprsLive: true,
      catSupported: true,
      aprsSupported: true,
    });

    expect(action?.kind).toBe('disconnect-menu');
    expect(action?.items?.map((item) => item.label)).toContain('Disconnect both');
  });

  it('should use a primary Connect on offline session tabs', () => {
    const action = cardSessionAction({
      menuCapture: false,
      shared: false,
      workspaceTab: 'aprs',
      modes,
      catLive: false,
      aprsLive: false,
      catSupported: true,
      aprsSupported: true,
    });

    expect(action).toEqual(expect.objectContaining({ kind: 'connect', label: 'Connect' }));
  });
});

describe('cardSessionSwitchLabel', () => {
  it('should name Monitor when switching from CAT with Monitor only selected on APRS', () => {
    expect(
      cardSessionSwitchLabel({ liveMode: 'cat', workspaceTab: 'aprs', monitorOnlySelected: true }),
    ).toBe('Switch to Monitor');
  });

  it('should name APRS when switching from CAT on APRS or Packet', () => {
    expect(cardSessionSwitchLabel({ liveMode: 'cat', workspaceTab: 'aprs' })).toBe('Switch to APRS');
    expect(cardSessionSwitchLabel({ liveMode: 'cat', workspaceTab: 'packet' })).toBe('Switch to APRS');
  });

  it('should name CAT when switching from an APRS hold on the CAT tab', () => {
    expect(cardSessionSwitchLabel({ liveMode: 'aprs', workspaceTab: 'cat' })).toBe('Switch to CAT');
  });

  it('should hide switch when live mode matches the tab', () => {
    expect(
      cardSessionSwitchLabel({
        liveMode: 'aprs',
        workspaceTab: 'aprs',
      }),
    ).toBeUndefined();
  });
});
