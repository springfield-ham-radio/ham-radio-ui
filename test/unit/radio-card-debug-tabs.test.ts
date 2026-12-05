// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RadioTabToolbar from '../../app/components/RadioTabToolbar.vue';
import { cardDebugSubTabs } from '../../app/utils/debug-sub-tabs.ts';
import { healRadioTabModel } from '../../app/utils/radio-tab-header.ts';
import { healLegacyWorkspaceActiveTab, LEGACY_HEX_WORKSPACE_TAB } from '../../app/utils/radio-workspace-tabs.ts';

describe('card Debug tab pills', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useSlots', () => ({}));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountToolbar(tabs: ReturnType<typeof cardDebugSubTabs>, tab = 'serial') {
    return mount(RadioTabToolbar, {
      props: { tabs, tab },
      global: {
        stubs: {
          UIcon: true,
          UButton: true,
          UTabs: { template: '<div data-test="sub-tabs" />' },
          UTooltip: { template: '<span><slot /></span>' },
          HelpTooltip: true,
        },
      },
    });
  }

  it('should not render a toolbar on CAT when there are no CAT sub-tabs', () => {
    const radioCat = readRadioCatSource();

    expect(radioCat).not.toContain('RadioTabToolbar');
  });

  it('should show Serial and CAT pills on Debug when both gates are on', () => {
    const wrapper = mountToolbar(cardDebugSubTabs({ showSerial: true, showCatDebug: true, showHexDump: false }));
    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(true);
  });

  it('should show no toolbar on Debug when only one pill is visible', () => {
    const wrapper = mountToolbar(cardDebugSubTabs({ showSerial: true, showCatDebug: false, showHexDump: false }));
    expect(wrapper.html()).toBe('<!--v-if-->');

    const hexOnly = mountToolbar(
      cardDebugSubTabs({ showSerial: false, showCatDebug: false, showHexDump: true }),
      'hex',
    );
    expect(hexOnly.html()).toBe('<!--v-if-->');
  });

  it('should heal Debug → CAT to the first visible pill when CAT is hidden', async () => {
    const pill = ref('cat');
    const showCatDebug = ref(true);
    const toolbarTabs = computed(() =>
      cardDebugSubTabs({
        showSerial: true,
        showCatDebug: showCatDebug.value,
        showHexDump: false,
      }),
    );

    watch(
      toolbarTabs,
      (tabs) => {
        const healed = healRadioTabModel(pill.value, tabs);

        if (healed !== undefined && healed !== pill.value) {
          pill.value = healed;
        }
      },
      { immediate: true, deep: true },
    );

    showCatDebug.value = false;
    await nextTick();

    expect(pill.value).toBe('serial');
  });

  it('shows the Hex Dump pill when radioHex is enabled alongside another gate', () => {
    const wrapper = mountToolbar(cardDebugSubTabs({ showSerial: true, showCatDebug: false, showHexDump: true }));
    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(true);
  });

  it('heals a persisted hex workspace tab to Debug with the Hex Dump pill when radioHex is on', () => {
    expect(healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { radioHex: true, showDebugTab: true })).toEqual({
      tab: 'debug',
      debugPill: 'hex',
    });
  });
});

function readRadioCatSource(): string {
  return readFileSync('app/components/RadioCat.vue', 'utf8');
}