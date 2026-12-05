import { describe, expect, it } from 'vitest';
import { healLegacyWorkspaceActiveTab, LEGACY_HEX_WORKSPACE_TAB } from '../../app/utils/radio-workspace-tabs';

describe('healLegacyWorkspaceActiveTab', () => {
  it('sends saved debug or hex tabs to Channels when radioDebug is off', () => {
    expect(healLegacyWorkspaceActiveTab('debug', { radioDebug: false })).toEqual({ tab: 'channels' });
    expect(healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { radioDebug: false })).toEqual({
      tab: 'channels',
    });
  });

  it('maps a persisted hex tab to Debug with the Hex Dump pill when radioDebug is on', () => {
    expect(healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { radioDebug: true })).toEqual({
      tab: 'debug',
      debugPill: LEGACY_HEX_WORKSPACE_TAB,
    });
  });

  it('keeps a saved Debug tab when radioDebug is on', () => {
    expect(healLegacyWorkspaceActiveTab('debug', { radioDebug: true })).toEqual({ tab: 'debug' });
  });

  it('leaves other tabs unchanged', () => {
    expect(healLegacyWorkspaceActiveTab('channels', { radioDebug: true })).toEqual({ tab: 'channels' });
  });
});