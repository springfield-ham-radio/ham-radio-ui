// @vitest-environment happy-dom
import { computed, ref, watch, useTemplateRef } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioMemoryMap } from '@springfield/ham-radio-api';
import RadioSettingsForm from '../../app/components/RadioSettingsForm.vue';
import { useScrolledShadow } from '../../app/composables/useScrolledShadow.ts';
import thD74MemoryMap from '../fixtures/kenwood/th-d74-menu-sections.json' with { type: 'json' };
import {
  thD74SettingsFixtureConfig,
  thD74SettingsFixtureMemory,
} from '../../app/utils/th-d74-settings-dev-fixture.ts';

const memoryMap = thD74MemoryMap as RadioMemoryMap;

function sectionTitleHeader(wrapper: ReturnType<typeof mount>) {
  const title = wrapper.find('h2');

  expect(title.exists()).toBe(true);
  return title.element.parentElement?.closest('header');
}

describe('RadioSettingsForm sticky headers', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useScrolledShadow', useScrolledShadow);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountForm() {
    const { program } = thD74SettingsFixtureMemory(thD74SettingsFixtureConfig());

    return mount(RadioSettingsForm, {
      props: {
        memoryMap,
        settings: program.settings,
        changedPaths: [],
      },
      global: {
        stubs: {
          UIcon: true,
          USelect: true,
          UAlert: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
          SettingsFieldGrid: true,
        },
      },
    });
  }

  it('should use an opaque section header and sticky group bar wrappers', async () => {
    const wrapper = mountForm();
    const configurationNav = wrapper
      .findAll('nav[aria-label="Settings sections"] button')
      .find((button) => button.text().includes('Configuration'));

    expect(configurationNav).toBeDefined();
    await configurationNav!.trigger('click');

    const sectionHeader = sectionTitleHeader(wrapper);

    expect(sectionHeader).toBeTruthy();
    expect(sectionHeader!.className).toContain('border-b');
    expect(sectionHeader!.className).toContain('border-default');
    expect(sectionHeader!.className).toContain('dark:border-muted');
    expect(sectionHeader!.className).toContain('bg-default');
    expect(sectionHeader!.className).not.toContain('shadow-sm');

    const stickyStack = sectionHeader!.parentElement;

    expect(stickyStack?.className).toContain('z-20');
    expect(stickyStack?.className).toContain('bg-default');

    const audioBar = wrapper.findAll('h3').find((heading) => heading.text() === 'Audio');

    expect(audioBar).toBeDefined();
    const stickyWrap = audioBar!.element.parentElement?.parentElement;

    expect(stickyWrap?.className).toContain('sticky');
    expect(stickyWrap?.className).toContain('top-0');
    expect(stickyWrap?.className).toContain('z-10');
    expect(stickyWrap?.className).toContain('bg-default');
    expect(audioBar!.element.parentElement?.className).toContain('bg-primary/5');
  });

  it('should show the section header shadow only while the content pane is scrolled', async () => {
    const wrapper = mountForm();
    const configurationNav = wrapper
      .findAll('nav[aria-label="Settings sections"] button')
      .find((button) => button.text().includes('Configuration'));

    await configurationNav!.trigger('click');

    const pane = wrapper.find('.overflow-y-auto.pb-8');

    Object.defineProperty(pane.element, 'scrollTop', { value: 40, writable: true, configurable: true });
    await pane.trigger('scroll');

    let sectionHeader = sectionTitleHeader(wrapper);

    expect(sectionHeader!.className).toContain('shadow-sm');

    Object.defineProperty(pane.element, 'scrollTop', { value: 0, writable: true, configurable: true });
    await pane.trigger('scroll');

    sectionHeader = sectionTitleHeader(wrapper);
    expect(sectionHeader!.className).not.toContain('shadow-sm');

    Object.defineProperty(pane.element, 'scrollTop', { value: 40, writable: true, configurable: true });
    await pane.trigger('scroll');
    sectionHeader = sectionTitleHeader(wrapper);
    expect(sectionHeader!.className).toContain('shadow-sm');

    const txRxNav = wrapper
      .findAll('nav[aria-label="Settings sections"] button')
      .find((button) => button.text().includes('TX/RX'));

    await txRxNav!.trigger('click');

    sectionHeader = sectionTitleHeader(wrapper);
    expect(sectionHeader!.className).not.toContain('shadow-sm');
  });
});