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

  function mountToolbar(tabs: ReturnType<typeof cardDebugSubTabs>) {
    return mount(RadioTabToolbar, {
      props: { tabs, tab: 'serial' },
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

  it('should show Serial and CAT pills on Debug when Show debug tabs is on', () => {
    const wrapper = mountToolbar(cardDebugSubTabs({ showCatDebug: true, showHexDump: false }));
    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(true);
  });

  it('should show no pills on Debug when only Serial is available', () => {
    const wrapper = mountToolbar(cardDebugSubTabs({ showCatDebug: false, showHexDump: false }));
    expect(wrapper.html()).toBe('<!--v-if-->');
  });

  it('should heal Debug → CAT to Serial when Show debug tabs turns off', async () => {
    const pill = ref('cat');
    const showCatDebug = ref(true);

    watch(showCatDebug, (show) => {
      const next = show
        ? undefined
        : healRadioTabModel(pill.value, cardDebugSubTabs({ showCatDebug: false, showHexDump: false }));

      if (next) {
        pill.value = next;
      } else if (!show && pill.value === 'cat') {
        pill.value = 'serial';
      }
    });

    showCatDebug.value = false;
    await nextTick();

    expect(pill.value).toBe('serial');
  });
  it('shows the Hex Dump pill when radioHex is enabled', () => {
    const wrapper = mountToolbar(cardDebugSubTabs({ showCatDebug: false, showHexDump: true }));
    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(true);
  });

  it('heals a persisted hex workspace tab to Debug with the Hex Dump pill', () => {
    expect(healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { debugTabVisible: true })).toEqual({
      tab: 'debug',
      debugPill: 'hex',
    });
  });
});

function readRadioCatSource(): string {
  return readFileSync('app/components/RadioCat.vue', 'utf8');
}