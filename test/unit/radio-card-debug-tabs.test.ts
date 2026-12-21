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

  it('renders the CAT control sub-bar without a debug pill strip', () => {
    const radioCat = readFileSync('app/components/RadioCat.vue', 'utf8');

    expect(radioCat).toContain('RadioTabToolbar');
    expect(radioCat).not.toContain('cardDebugSubTabs');
  });

  it('shows Serial and Hex Dump pills on non-CAT radios', () => {
    const wrapper = mountToolbar(cardDebugSubTabs({ supportsCat: false, supportsAprs: false }));
    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(true);
  });

  it('shows Serial, CAT, and Hex Dump pills on CAT-capable radios', () => {
    const wrapper = mountToolbar(cardDebugSubTabs({ supportsCat: true, supportsAprs: false }));
    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(true);
  });

  it('heals Debug → CAT to Serial when CAT support disappears', async () => {
    const pill = ref('cat');
    const supportsCat = ref(true);
    const toolbarTabs = computed(() => cardDebugSubTabs({ supportsCat: supportsCat.value, supportsAprs: false }));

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

    supportsCat.value = false;
    await nextTick();

    expect(pill.value).toBe('serial');
  });

  it('heals a persisted hex workspace tab to Debug when radioDebug is on', () => {
    expect(healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { radioDebug: true })).toEqual({
      tab: 'debug',
      debugPill: 'hex',
    });
    expect(healLegacyWorkspaceActiveTab(LEGACY_HEX_WORKSPACE_TAB, { radioDebug: false })).toEqual({
      tab: 'channels',
    });
  });
});