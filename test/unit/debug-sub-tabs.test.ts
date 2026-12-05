// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { computed, nextTick, ref, watch } from 'vue';
import { describe, expect, it } from 'vitest';
import { createCatSerialLog } from '../../app/utils/cat-serial-log.ts';
import {
  cardDebugSubTabWhenHidden,
  cardDebugSubTabs,
  cardDebugTabVisible,
  defaultCardDebugPill,
  driverEditorTabItems,
} from '../../app/utils/debug-sub-tabs.ts';
import { defaultDeveloperPanels } from '../../app/utils/developer-panels.ts';

describe('debug sub-tabs', () => {
  it('defaults showDebugTabs off in developer panels', () => {
    expect(defaultDeveloperPanels().showDebugTabs).toBe(false);
  });

  it('lists Debug pills in order: Serial, CAT, Hex Dump when each gate is on', () => {
    expect(
      cardDebugSubTabs({ showSerial: false, showCatDebug: false, showHexDump: false }).map((tab) => tab.label),
    ).toEqual([]);
    expect(cardDebugSubTabs({ showSerial: true, showCatDebug: false, showHexDump: false }).map((tab) => tab.label)).toEqual(
      ['Serial'],
    );
    expect(cardDebugSubTabs({ showSerial: true, showCatDebug: true, showHexDump: false }).map((tab) => tab.label)).toEqual([
      'Serial',
      'CAT',
    ]);
    expect(cardDebugSubTabs({ showSerial: false, showCatDebug: false, showHexDump: true }).map((tab) => tab.label)).toEqual([
      'Hex Dump',
    ]);
    expect(cardDebugSubTabs({ showSerial: true, showCatDebug: true, showHexDump: true }).map((tab) => tab.label)).toEqual([
      'Serial',
      'CAT',
      'Hex Dump',
    ]);
  });

  it('shows the Debug card tab when any pill gate is on', () => {
    expect(cardDebugTabVisible({ showSerial: false, showCatDebug: false, showHexDump: false })).toBe(false);
    expect(cardDebugTabVisible({ showSerial: false, showCatDebug: false, showHexDump: true })).toBe(true);
    expect(cardDebugTabVisible({ showSerial: true, showCatDebug: false, showHexDump: false })).toBe(true);
  });

  it('picks the first visible pill as the default and heal target', () => {
    expect(defaultCardDebugPill({ showSerial: false, showCatDebug: false, showHexDump: true })).toBe('hex');
    expect(cardDebugSubTabWhenHidden('serial', { showSerial: false, showCatDebug: false, showHexDump: true })).toBe(
      'hex',
    );
    expect(cardDebugSubTabWhenHidden('cat', { showSerial: true, showCatDebug: false, showHexDump: false })).toBe(
      'serial',
    );
    expect(
      cardDebugSubTabWhenHidden('serial', { showSerial: true, showCatDebug: true, showHexDump: false }),
    ).toBeUndefined();
  });

  it('omits Debug from Driver editor tabs when showDebugTabs is off', () => {
    expect(driverEditorTabItems(false).map((tab) => tab.label)).not.toContain('Debug');
    expect(driverEditorTabItems(true).map((tab) => tab.label)).toContain('Debug');
  });

  it('turning showDebugTabs off does not disable CAT serial capture', async () => {
    const log = createCatSerialLog();
    log.setEnabled(true);
    log.append('SEND', new Uint8Array([0x49]));
    expect(log.snapshot().entries.length).toBe(1);

    const showCatDebug = ref(true);
    const showSerial = ref(true);
    const showHexDump = ref(false);
    const activeTab = ref('cat');
    const gates = computed(() => ({
      showSerial: showSerial.value,
      showCatDebug: showCatDebug.value,
      showHexDump: showHexDump.value,
    }));

    watch(
      gates,
      (options) => {
        const next = cardDebugSubTabWhenHidden(activeTab.value, options);

        if (next) {
          activeTab.value = next;
        }
      },
      { immediate: true, deep: true },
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
    expect(workspace).toContain('cardDebugTabVisible');
    expect(workspace).toContain('showCardDebugTab');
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