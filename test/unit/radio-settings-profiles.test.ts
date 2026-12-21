// @vitest-environment happy-dom
import { computed, ref, watch, useTemplateRef } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioMemoryMap, RadioSettingValue } from '@springfield/ham-radio-api';
import RadioSettingsForm from '../../app/components/RadioSettingsForm.vue';
import { useScrolledShadow } from '../../app/composables/useScrolledShadow.ts';
import thD74MemoryMap from '../fixtures/kenwood/th-d74-menu-sections.json' with { type: 'json' };

const profileMemoryMap: RadioMemoryMap = {
  groups: [{ id: 'radio', label: 'Radio', icon: 'radio' }],
  profiles: [
    {
      id: 'pm',
      label: 'Programmable Memory',
      structs: ['pmData'],
      slots: ['PM0 (OFF)', 'PM1', 'PM2'],
      activeField: 'block1.pmrecall',
      nameSource: { struct: 'pmNames', field: 'pmname', startIndex: 1 },
    },
  ],
  structs: [
    {
      id: 'block1',
      seek: 0,
      fields: [
        {
          id: 'pmrecall',
          type: 'u8',
          ui: { group: 'radio', label: 'PM Recall', widget: 'select' },
        },
        {
          id: 'squelch',
          type: 'u8',
          ui: { group: 'radio', label: 'Squelch', widget: 'integer' },
        },
      ],
    },
    {
      id: 'pmNames',
      seek: 1,
      count: 2,
      stride: 8,
      fields: [
        {
          id: 'pmname',
          type: 'char',
          ui: { group: 'radio', label: 'PM name', widget: 'text' },
        },
      ],
    },
    {
      id: 'pmData',
      seek: 2,
      count: 3,
      stride: 8,
      fields: [
        {
          id: 'tone',
          type: 'u8',
          ui: { group: 'radio', label: 'Tone', widget: 'integer' },
        },
      ],
    },
  ],
};

function profileSettings(pmrecall: RadioSettingValue): Record<string, RadioSettingValue> {
  return {
    block1: { pmrecall, squelch: 1 },
    pmNames: [{ pmname: 'APRS' }, { pmname: '' }],
    pmData: [{ tone: 10 }, { tone: 20 }, { tone: 30 }],
  };
}

describe('RadioSettingsForm memory-map profiles', () => {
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

  function mountForm(
    memoryMap: RadioMemoryMap,
    settings: Record<string, RadioSettingValue>,
    extra?: { changedPaths?: string[] },
  ) {
    return mount(RadioSettingsForm, {
      props: {
        memoryMap,
        settings,
        changedPaths: extra?.changedPaths ?? [],
      },
      global: {
        stubs: {
          UIcon: true,
          USelect: true,
          UAlert: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
          SettingsFieldGrid: {
            props: ['cells'],
            template:
              '<div class="settings-field-grid"><span v-for="cell in cells" :key="cell.field.path" class="field-path">{{ cell.field.path }}</span></div>',
          },
        },
      },
    });
  }

  it('renders no profile toolbar when profiles are absent', () => {
    const wrapper = mountForm(thD74MemoryMap as RadioMemoryMap, { block1: {} });

    expect(wrapper.find('[role="toolbar"][aria-label="Memory profile slots"]').exists()).toBe(false);
  });

  it('renders sticky profile toolbar and defaults selection from numeric activeField', () => {
    const wrapper = mountForm(profileMemoryMap, profileSettings(1));
    const toolbar = wrapper.find('[role="toolbar"][aria-label="Memory profile slots"]');

    expect(toolbar.exists()).toBe(true);
    expect(toolbar.text()).toContain('PM1 · APRS');

    const pressed = wrapper.findAll('button[aria-pressed="true"]');

    expect(pressed).toHaveLength(1);
    expect(pressed[0]!.text()).toContain('PM1');
    expect(pressed[0]!.text()).toContain('Active');
  });

  it('defaults selection from enum-like activeField strings', () => {
    const wrapper = mountForm(profileMemoryMap, profileSettings('PM2'));

    expect(wrapper.find('button[aria-pressed="true"]').text()).toContain('PM2');
    expect(wrapper.find('button[aria-pressed="true"]').text()).toContain('Active');
  });

  it('updates the Active badge when activeField changes in settings', async () => {
    const wrapper = mountForm(profileMemoryMap, profileSettings(0));

    expect(wrapper.find('.v4-settings-profile-active-badge').text()).toBe('Active');

    await wrapper.setProps({ settings: profileSettings(2) });

    const activeBadges = wrapper.findAll('.v4-settings-profile-active-badge');

    expect(activeBadges).toHaveLength(1);
    expect(activeBadges[0]!.element.parentElement?.textContent).toContain('PM2');
  });

  it('filters profiled fields to the selected slot while keeping global fields', async () => {
    const wrapper = mountForm(profileMemoryMap, profileSettings(1));
    const paths = () => wrapper.findAll('.field-path').map((node) => node.text());

    expect(paths()).toContain('block1.squelch');
    expect(paths()).toContain('pmData.1.tone');
    expect(paths()).not.toContain('pmData.0.tone');
    expect(paths()).not.toContain('pmData.2.tone');

    const slotButtons = wrapper.findAll('.v4-settings-profile-slot');
    const pm2Button = slotButtons.find((button) => button.text().trimStart().startsWith('PM2'));

    expect(pm2Button).toBeDefined();
    await pm2Button!.trigger('click');

    expect(paths()).toContain('pmData.2.tone');
    expect(paths()).not.toContain('pmData.1.tone');
    expect(paths()).toContain('block1.squelch');
  });

  it('live-updates nameSource suffix on the pill label', async () => {
    const wrapper = mountForm(profileMemoryMap, profileSettings(1));
    const pm1Button = wrapper
      .findAll('.v4-settings-profile-slot')
      .find((button) => button.text().includes('PM1'));

    expect(pm1Button!.text()).toContain('PM1 · APRS');

    await wrapper.setProps({
      settings: {
        ...profileSettings(1),
        pmNames: [{ pmname: 'DX' }, { pmname: '' }],
      },
    });

    const pm1Updated = wrapper
      .findAll('.v4-settings-profile-slot')
      .find((button) => button.text().includes('PM1'));

    expect(pm1Updated!.text()).toContain('PM1 · DX');
  });
});
