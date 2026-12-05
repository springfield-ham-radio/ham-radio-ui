import { describe, expect, it } from 'vitest';
import { healLegacyWorkspaceActiveTab, LEGACY_HEX_WORKSPACE_TAB } from '../../app/utils/radio-workspace-tabs';

describe('healLegacyWorkspaceActiveTab', () => {
  it('maps a persisted Hex Dump tab to Debug with the Hex Dump pill when Debug is visible', () => {
    expect(healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { debugTabVisible: true })).toEqual({
      tab: 'debug',
      debugPill: LEGACY_HEX_WORKSPACE_TAB,
    });
  });

  it('leaves other tabs unchanged', () => {
    expect(healLegacyWorkspaceActiveTab('channels', { debugTabVisible: true })).toEqual({ tab: 'channels' });
  });

  it('falls back to Channels when Debug is hidden', () => {
    expect(healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { debugTabVisible: false })).toEqual({
      tab: 'channels',
    });
  });
});