// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { computed, nextTick, ref, watch, type Ref } from 'vue';
import { describe, expect, it } from 'vitest';
import { createCatSerialLog } from '../../app/utils/cat-serial-log.ts';
import {
  cardDebugSubTabWhenCatHidden,
  cardDebugSubTabs,
  driverEditorTabItems,
} from '../../app/utils/debug-sub-tabs.ts';
import { defaultDeveloperPanels } from '../../app/utils/developer-panels.ts';

describe('debug sub-tabs', () => {
  it('defaults showDebugTabs off in developer panels', () => {
    expect(defaultDeveloperPanels().showDebugTabs).toBe(false);
  });

  it('lists Debug pills in order: Serial, optional CAT, optional Hex Dump', () => {
    expect(
      cardDebugSubTabs({ showCatDebug: false, showHexDump: false }).map((tab) => tab.label),
    ).toEqual(['Serial']);
    expect(cardDebugSubTabs({ showCatDebug: true, showHexDump: false }).map((tab) => tab.label)).toEqual([
      'Serial',
      'CAT',
    ]);
    expect(cardDebugSubTabs({ showCatDebug: false, showHexDump: true }).map((tab) => tab.label)).toEqual([
      'Serial',
      'Hex Dump',
    ]);
    expect(cardDebugSubTabs({ showCatDebug: true, showHexDump: true }).map((tab) => tab.label)).toEqual([
      'Serial',
      'CAT',
      'Hex Dump',
    ]);
  });

  it('omits Debug from Driver editor tabs when showDebugTabs is off', () => {
    expect(driverEditorTabItems(false).map((tab) => tab.label)).not.toContain('Debug');
    expect(driverEditorTabItems(true).map((tab) => tab.label)).toContain('Debug');
  });

  it('falls back to Serial when the CAT debug pill is hidden', () => {
    expect(cardDebugSubTabWhenCatHidden('cat', false)).toBe('serial');
    expect(cardDebugSubTabWhenCatHidden('cat', true)).toBeUndefined();
    expect(cardDebugSubTabWhenCatHidden('serial', false)).toBeUndefined();
  });

  it('turning showDebugTabs off does not disable CAT serial capture', async () => {
    const log = createCatSerialLog();
    log.setEnabled(true);
    log.append('SEND', new Uint8Array([0x49]));
    expect(log.snapshot().entries.length).toBe(1);

    const showCatDebug = ref(false);
    const activeTab = ref('cat');
    watch(
      showCatDebug,
      (show) => {
        const next = cardDebugSubTabWhenCatHidden(activeTab.value, show);

        if (next) {
          activeTab.value = next;
        }
      },
      { immediate: true },
    );

    showCatDebug.value = false;
    await nextTick();

    expect(activeTab.value).toBe('serial');
    log.append('RECV', new Uint8Array([0x4f]));
    expect(log.isEnabled()).toBe(true);
    expect(log.snapshot().entries.length).toBe(2);
  });
});

describe('debug sub-tabs wiring', () => {
  it('keeps CAT on Control only and moves CAT debug to the card Debug tab', () => {
    const radioCat = readFileSync('app/components/RadioCat.vue', 'utf8');
    const workspace = readFileSync('app/components/RadioWorkspace.vue', 'utf8');

    expect(radioCat).not.toContain('RadioTabToolbar');
    expect(radioCat).not.toContain('catSubTabs');
    expect(workspace).toContain('cardDebugSubTabs');
    expect(workspace).toContain('RadioCatDebugPanel');
    expect(workspace).toContain('RadioTabToolbar');
    expect(workspace).not.toContain('slot: \'hex\'');
    expect(workspace).not.toMatch(/<template\s+#hex>/);
    expect(workspace).toContain('showCardDebugHexPill');
    expect(workspace).toContain('LEGACY_HEX_WORKSPACE_TAB');
  });

  it('keeps panel Disconnect only when the card has no radio id', () => {
    const panel = readFileSync('app/components/CatSessionPanel.vue', 'utf8');
    const radioCat = readFileSync('app/components/RadioCat.vue', 'utf8');
    const radioCard = readFileSync('app/components/RadioCard.vue', 'utf8');

    expect(panel).not.toContain('connectionBadge');
    expect(panel).toContain('showDisconnect');
    expect(panel).toContain('card with a radio id');
    expect(radioCat).toContain(':show-disconnect="!cardHasRadioId"');
    expect(radioCard).toContain('RadioCardSessionControl');
  });

  it('gates the Driver editor Debug tab from showDebugTabs', () => {
    const editor = readFileSync('app/components/driver/DriverEditor.vue', 'utf8');

    expect(editor).toContain('driverEditorTabItems');
    expect(editor).toContain('showDebugTabs');
    expect(editor).not.toMatch(/showDebugTabs[\s\S]{0,120}debugMounted\s*=\s*false/);
  });
});