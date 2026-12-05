import { describe, expect, it } from 'vitest';
import {
  cardConnectActionLabel,
  cardConnectModesForRadio,
  cardConnectUsesModeMenu,
  cardSessionSwitchLabel,
} from '../../app/utils/card-connect-modes.ts';

describe('cardConnectModesForRadio', () => {
  it('should list only supported modes in CAT, APRS, Packet order', () => {
    expect(cardConnectModesForRadio({ supportsCat: true })).toEqual(['cat']);
    expect(
      cardConnectModesForRadio({ supportsCat: true, supportsAprs: true, supportsPacket: true }),
    ).toEqual(['cat', 'aprs', 'packet']);
  });
});

describe('cardConnectActionLabel', () => {
  it('should use Connect on session tabs and Connect · MODE on non-session tabs with one mode', () => {
    expect(cardConnectActionLabel({ workspaceTab: 'cat', modes: ['cat'] })).toBe('Connect');
    expect(cardConnectActionLabel({ workspaceTab: 'channels', modes: ['cat'] })).toBe('Connect · CAT');
    expect(cardConnectActionLabel({ workspaceTab: 'driver', modes: ['cat'] })).toBe('Connect · CAT');
  });
});

describe('cardConnectUsesModeMenu', () => {
  it('should use a dropdown only for multiple modes on non-session tabs', () => {
    expect(cardConnectUsesModeMenu(['cat'], 'channels')).toBe(false);
    expect(cardConnectUsesModeMenu(['cat', 'aprs'], 'channels')).toBe(true);
    expect(cardConnectUsesModeMenu(['cat', 'aprs'], 'cat')).toBe(false);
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
});
