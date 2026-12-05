import { describe, expect, it } from 'vitest';
import { healLegacyWorkspaceActiveTab, LEGACY_HEX_WORKSPACE_TAB } from '../../app/utils/radio-workspace-tabs';

describe('healLegacyWorkspaceActiveTab', () => {
  it('maps a persisted Hex Dump tab to Debug with the Hex Dump pill when radioHex is on', () => {
    expect(
      healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { radioHex: true, showDebugTab: true }),
    ).toEqual({
      tab: 'debug',
      debugPill: LEGACY_HEX_WORKSPACE_TAB,
    });
  });

  it('opens Debug without a pill when radioHex is off but other pills are visible', () => {
    expect(
      healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { radioHex: false, showDebugTab: true }),
    ).toEqual({
      tab: 'debug',
    });
  });

  it('leaves other tabs unchanged', () => {
    expect(healLegacyWorkspaceActiveTab('channels', { radioHex: true, showDebugTab: true })).toEqual({
      tab: 'channels',
    });
  });

  it('falls back to Channels when radioHex is off and Debug has no visible pills', () => {
    expect(
      healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { radioHex: false, showDebugTab: false }),
    ).toEqual({
      tab: 'channels',
    });
  });
});