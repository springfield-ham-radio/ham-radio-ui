// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { computed, ref, watch, nextTick, type Ref } from 'vue';
import { describe, expect, it } from 'vitest';
import { createCatSerialLog } from '../../app/utils/cat-serial-log.ts';
import {
  catSubTabs,
  controlSubTabWhenDebugHidden,
  driverEditorTabItems,
} from '../../app/utils/debug-sub-tabs.ts';
import { defaultDeveloperPanels } from '../../app/utils/developer-panels.ts';

describe('debug sub-tabs', () => {
  it('defaults showDebugTabs off in developer panels', () => {
    expect(defaultDeveloperPanels().showDebugTabs).toBe(false);
  });

  it('omits Debug from CAT sub-tabs when showDebugTabs is off', () => {
    expect(catSubTabs(false).map((tab) => tab.label)).toEqual(['Control']);
    expect(catSubTabs(true).map((tab) => tab.label)).toEqual(['Control', 'Debug']);
  });

  it('omits Debug from Driver editor tabs when showDebugTabs is off', () => {
    expect(driverEditorTabItems(false).map((tab) => tab.label)).not.toContain('Debug');
    expect(driverEditorTabItems(true).map((tab) => tab.label)).toContain('Debug');
  });

  it('falls back to Control when Debug is hidden', () => {
    expect(controlSubTabWhenDebugHidden('debug', false, 'control')).toBe('control');
    expect(controlSubTabWhenDebugHidden('debug', true, 'control')).toBeUndefined();
    expect(controlSubTabWhenDebugHidden('control', false, 'control')).toBeUndefined();
  });

  it('turning showDebugTabs off does not disable CAT serial capture', async () => {
    const log = createCatSerialLog();
    log.setEnabled(true);
    log.append('SEND', new Uint8Array([0x49]));
    expect(log.snapshot().entries.length).toBe(1);

    const showDebugTabs = ref(false);
    const activeTab = ref('debug');
    watch(
      showDebugTabs,
      (show) => {
        const next = controlSubTabWhenDebugHidden(activeTab.value, show, 'control');
        if (next) {
          activeTab.value = next;
        }
      },
      { immediate: true },
    );

    showDebugTabs.value = false;
    await nextTick();

    expect(activeTab.value).toBe('control');
    log.append('RECV', new Uint8Array([0x4f]));
    expect(log.isEnabled()).toBe(true);
    expect(log.snapshot().entries.length).toBe(2);
  });
});

describe('debug sub-tabs wiring', () => {
  it('hides the CAT sub-tab row when showDebugTabs is off', () => {
    const source = readFileSync('app/components/RadioCat.vue', 'utf8');

    expect(source).toContain('developerPanels.value.showDebugTabs');
    expect(source).toContain('RadioTabToolbar');
    expect(source).toContain('catSubTabs(showDebugTabs.value)');
    expect(source).toContain('v-show="showControlContent"');
    expect(source).toContain('v-show="showDebugContent"');
    expect(source).not.toMatch(/showDebugTabs[\s\S]{0,200}setDebugLogging/);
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
    expect(radioCat).not.toContain('controlSubTabWhenDebugHidden');
  });

  it('gates the Driver editor Debug tab from showDebugTabs', () => {
    const editor = readFileSync('app/components/driver/DriverEditor.vue', 'utf8');

    expect(editor).toContain('driverEditorTabItems');
    expect(editor).toContain('showDebugTabs');
    expect(editor).not.toMatch(/showDebugTabs[\s\S]{0,120}debugMounted\s*=\s*false/);
  });
});