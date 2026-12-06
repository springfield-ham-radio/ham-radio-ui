// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { computed, nextTick, ref, useTemplateRef, watch, watchEffect } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppPage from '../../app/components/AppPage.vue';
import AppPageHeader from '../../app/components/AppPageHeader.vue';
import ContentToolbar from '../../app/components/ContentToolbar.vue';
import ReferencePage from '../../app/pages/reference.vue';
import WaveBenchPage from '../../app/pages/wavebench.vue';
import { useScrolledShadow } from '../../app/composables/useScrolledShadow.ts';

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({ width: ref(800), height: ref(0) }),
}));

function readPage(relativePath: string): string {
  return readFileSync(relativePath, 'utf8');
}

describe('AppPage content toolbars', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('watchEffect', watchEffect);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useScrolledShadow', useScrolledShadow);
    vi.stubGlobal('useHead', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should place Reference section pills in a canvas ContentToolbar, not the header', () => {
    const referenceSource = readPage('app/pages/reference.vue');

    expect(referenceSource).toMatch(/<AppPage[^>]*page="reference"/);
    expect(referenceSource).toContain('<ContentToolbar background="canvas" data-test="reference-section-toolbar">');
    expect(referenceSource).toContain(':ui="pageNavPillsUi"');
    expect(referenceSource).not.toContain('#nav');
    expect(referenceSource).not.toContain('<AppPageHeader');
  });

  it('should place WaveBench experiment pills and topology switch in a canvas ContentToolbar', () => {
    const wavebenchSource = readPage('app/pages/wavebench.vue');

    expect(wavebenchSource).toMatch(/<AppPage[^>]*page="wavebench"/);
    expect(wavebenchSource).toContain('<ContentToolbar background="canvas" data-test="wavebench-toolbar">');
    expect(wavebenchSource).toContain(':ui="pageNavPillsUi"');
    expect(wavebenchSource).toContain('data-test="wavebench-topology-tabs"');
    expect(wavebenchSource).toContain('data-test="wavebench-series-rlc-badge"');
    expect(wavebenchSource).not.toContain('#nav');
    expect(wavebenchSource).not.toContain('<AppPageHeader');

    const filterLabSource = readPage('app/components/WaveBenchFilterLab.vue');
    expect(filterLabSource).toContain('data-test="wavebench-kind-tabs"');
    expect(filterLabSource).not.toContain('topologyItems');
  });

  it('should render Reference section pills in the content toolbar without a page-nav header row', () => {
    const wrapper = mount(ReferencePage, {
      global: {
        components: { AppPage, AppPageHeader, ContentToolbar },
        stubs: {
          ReferencePhonetic: true,
          ReferenceQSignals: true,
          ReferenceBandChart: true,
          ReferenceMorse: true,
          ReferenceExternalLink: true,
          ConnectionStatusBadge: true,
          UTabs: {
            props: ['items', 'modelValue'],
            template: '<div data-test="section-tabs"><slot /></div>',
          },
          UIcon: true,
          HelpTooltip: true,
          UButton: true,
          UBadge: true,
          UTooltip: true,
        },
      },
    });

    expect(wrapper.find('[data-test="reference-section-toolbar"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="section-tabs"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="page-nav-row"]').exists()).toBe(false);
  });

  it('should render WaveBench experiment pills in the toolbar and topology tabs on the end slot for Filters', () => {
    const wrapper = mount(WaveBenchPage, {
      global: {
        components: { AppPage, AppPageHeader, ContentToolbar },
        stubs: {
          WaveBenchFilterLab: true,
          WaveBenchModulationLab: true,
          KeepAlive: { template: '<div><slot /></div>' },
          ConnectionStatusBadge: true,
          UTabs: {
            props: ['items', 'modelValue'],
            template:
              '<div :data-test="$attrs[\'data-test\'] ?? \'tabs\'"><span v-for="item in items" :key="item.value">{{ item.label }}</span></div>',
          },
          UIcon: true,
          HelpTooltip: true,
          UButton: true,
          UBadge: true,
          UTooltip: true,
        },
      },
    });

    expect(wrapper.find('[data-test="wavebench-toolbar"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="wavebench-topology-tabs"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="page-nav-row"]').exists()).toBe(false);
  });

  it('should place Channels group pills in a canvas ContentToolbar', () => {
    const channelsSource = readPage('app/pages/channels.vue');

    expect(channelsSource).toMatch(/<AppPage[^>]*page="channels"/);
    expect(channelsSource).toContain('data-test="channels-group-toolbar"');
    expect(channelsSource).toContain('appearance="toolbar"');
    expect(channelsSource).not.toContain('<AppPageHeader');
  });

  it('should place Driver section pills in a canvas ContentToolbar', () => {
    const driverSource = readPage('app/components/driver/DriverEditor.vue');

    expect(driverSource).toMatch(/<AppPage[^>]*page="driver"/);
    expect(driverSource).toContain('data-test="driver-section-toolbar"');
    expect(driverSource).toContain(':ui="pageNavPillsUi"');
    expect(driverSource).not.toContain('<AppPageHeader');
  });
});
