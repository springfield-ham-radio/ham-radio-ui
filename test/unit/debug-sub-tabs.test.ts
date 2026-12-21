// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { computed, nextTick, ref, watch } from 'vue';
import { describe, expect, it } from 'vitest';
import { createCatSerialLog } from '../../app/utils/cat-serial-log.ts';
import { cardDebugSubTabs, driverEditorTabItems } from '../../app/utils/debug-sub-tabs.ts';
import { defaultDeveloperPanels } from '../../app/utils/developer-panels.ts';
import { healRadioTabModel } from '../../app/utils/radio-tab-header.ts';

describe('debug sub-tabs', () => {
  it('defaults radioDebug off in developer panels', () => {
    expect(defaultDeveloperPanels().radioDebug).toBe(false);
  });

  it('lists Serial, APRS, and Hex Dump on non-CAT APRS radios when Radio Debug tab is on', () => {
    expect(cardDebugSubTabs({ supportsCat: false, supportsAprs: true }).map((tab) => tab.label)).toEqual([
      'Serial',
      'APRS',
      'Hex Dump',
    ]);
  });

  it('lists Serial, CAT, APRS, and Hex Dump on CAT-capable APRS radios when Radio Debug tab is on', () => {
    expect(cardDebugSubTabs({ supportsCat: true, supportsAprs: true }).map((tab) => tab.label)).toEqual([
      'Serial',
      'CAT',
      'APRS',
      'Hex Dump',
    ]);
  });

  it('heals hidden pills to Serial', () => {
    const catRadio = cardDebugSubTabs({ supportsCat: true, supportsAprs: false });
    expect(healRadioTabModel('cat', catRadio)).toBe('cat');
    expect(healRadioTabModel('hex', catRadio)).toBe('hex');
    expect(healRadioTabModel(undefined, catRadio)).toBe('serial');
  });

  it('omits Debug from Driver editor tabs when radioDebug is off', () => {
    expect(driverEditorTabItems(false).map((tab) => tab.label)).not.toContain('Debug');
    expect(driverEditorTabItems(true).map((tab) => tab.label)).toContain('Debug');
  });

  it('turning off CAT support heals the active pill to Serial without stopping capture', async () => {
    const log = createCatSerialLog();
    log.setEnabled(true);
    log.append('SEND', new Uint8Array([0x49]));
    expect(log.snapshot().entries.length).toBe(1);

    const supportsCat = ref(true);
    const activePill = ref('cat');
    const toolbarTabs = computed(() => cardDebugSubTabs({ supportsCat: supportsCat.value, supportsAprs: false }));

    watch(
      toolbarTabs,
      (tabs) => {
        const healed = healRadioTabModel(activePill.value, tabs);

        if (healed !== undefined && healed !== activePill.value) {
          activePill.value = healed;
        }
      },
      { immediate: true, deep: true },
    );

    supportsCat.value = false;
    await nextTick();

    expect(activePill.value).toBe('serial');
    log.append('RECV', new Uint8Array([0x4f]));
    expect(log.isEnabled()).toBe(true);
    expect(log.snapshot().entries.length).toBe(2);
  });
});

describe('debug sub-tabs wiring', () => {
  it('keeps CAT on Control only and gates Debug on radioDebug', () => {
    const radioCat = readFileSync('app/components/RadioCat.vue', 'utf8');
    const workspace = readFileSync('app/components/RadioWorkspace.vue', 'utf8');

    expect(radioCat).toContain('variant="radio-subbar"');
    expect(radioCat).not.toContain('catSubTabs');
    expect(workspace).toContain('cardDebugSubTabs');
    expect(workspace).toContain('radioDebug: developerPanels.value.radioDebug');
    expect(workspace).not.toContain('cardDebugTabVisible');
    expect(workspace).not.toContain('radioHex');
    expect(workspace).toContain('RadioCatDebugPanel');
    expect(workspace).toContain('RadioTabToolbar');
    expect(workspace).not.toContain('slot: \'hex\'');
    expect(workspace).not.toMatch(/<template\s+#hex>/);
    expect(workspace).toContain('LEGACY_HEX_WORKSPACE_TAB');
  });

  it('keeps card Disconnect on the CAT sub-bar when the workspace has no saved radio id', () => {
    const panel = readFileSync('app/components/CatSessionPanel.vue', 'utf8');
    const radioCat = readFileSync('app/components/RadioCat.vue', 'utf8');
    const radioCard = readFileSync('app/components/RadioCard.vue', 'utf8');

    expect(panel).not.toContain('connectionBadge');
    expect(panel).not.toContain('showDisconnect');
    expect(radioCat).toContain('label="Disconnect"');
    expect(radioCat).toContain('!savedRadioId');
    expect(radioCard).toContain('RadioCardSessionControl');
  });

  it('gates the Driver editor Debug tab from radioDebug', () => {
    const editor = readFileSync('app/components/driver/DriverEditor.vue', 'utf8');

    expect(editor).toContain('driverEditorTabItems');
    expect(editor).toContain('radioDebugPanel');
    expect(editor).toContain('radioDebug');
    expect(editor).not.toMatch(/showDebugTabs/);
    expect(editor).not.toMatch(/radioDebug[\s\S]{0,120}debugMounted\s*=\s*false/);
  });
});
