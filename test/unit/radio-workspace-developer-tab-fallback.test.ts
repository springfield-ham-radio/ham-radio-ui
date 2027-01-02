// @vitest-environment happy-dom
import { computed, ref, nextTick, type ComputedRef, type Ref } from 'vue';
import { describe, expect, it } from 'vitest';
import { defaultDeveloperPanels } from '../../app/utils/developer-panels.ts';
import {
  LEGACY_HEX_WORKSPACE_TAB,
  nextWorkspaceActiveTabForVisibleItems,
} from '../../app/utils/radio-workspace-tabs.ts';

function nextTabForDeveloperItems(
  items: ComputedRef<{ value: string }[]>,
  activeTab: Ref<string>,
  options: { landingDeepLink?: boolean } = {},
): string {
  const visible = items.value.map((item) => item.value);

  return nextWorkspaceActiveTabForVisibleItems(visible, activeTab.value, {
    legacyHexTab: LEGACY_HEX_WORKSPACE_TAB,
    keepCurrentWhileLandingDeepLink: options.landingDeepLink === true,
  });
}

describe('radio workspace developer tab fallback', () => {
  it('falls back to Channels when a hidden developer tab was active', async () => {
    const developerPanels = ref({
      ...defaultDeveloperPanels(),
      radioDriver: true,
    });

    const items = computed(() => {
      const tabs: { value: string }[] = [{ value: 'channels' }, { value: 'settings' }];

      if (developerPanels.value.radioDriver) {
        tabs.push({ value: 'driver' });
      }

      return tabs;
    });

    const activeTab = ref('driver');
    expect(nextTabForDeveloperItems(items, activeTab)).toBe('driver');

    developerPanels.value = { ...defaultDeveloperPanels() };
    await nextTick();

    activeTab.value = nextTabForDeveloperItems(items, activeTab);
    expect(activeTab.value).toBe('channels');
  });

  it('keeps a landing deep-link tab when its capability is not visible yet', () => {
    const items = computed(() => [{ value: 'channels' }, { value: 'settings' }]);
    const activeTab = ref('cat');

    expect(nextTabForDeveloperItems(items, activeTab, { landingDeepLink: true })).toBe('cat');
  });

  it('leaves Channels selected when Channels stays visible', async () => {
    const developerPanels = ref({
      ...defaultDeveloperPanels(),
      radioDriver: true,
    });

    const items = computed(() => {
      const tabs: { value: string }[] = [{ value: 'channels' }, { value: 'settings' }];

      if (developerPanels.value.radioDriver) {
        tabs.push({ value: 'driver' });
      }

      return tabs;
    });

    const activeTab = ref('channels');
    activeTab.value = nextTabForDeveloperItems(items, activeTab);

    developerPanels.value = { ...defaultDeveloperPanels() };
    await nextTick();

    activeTab.value = nextTabForDeveloperItems(items, activeTab);
    expect(activeTab.value).toBe('channels');
  });
});