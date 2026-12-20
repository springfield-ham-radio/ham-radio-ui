// @vitest-environment happy-dom
import { computed, defineComponent, h, nextTick, ref, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChannelCsvMappingDialog from '../../app/components/ChannelCsvMappingDialog.vue';
import { readFileSync } from 'node:fs';

const stubs = {
  UModal: defineComponent({
    name: 'UModal',
    props: ['open', 'title', 'description'],
    setup(props, { slots }) {
      return () =>
        props.open
          ? h('div', [slots.description?.() ?? props.description, slots.body?.(), slots.footer?.({ close: () => undefined })])
          : null;
    },
  }),
  UFormField: defineComponent({
    name: 'UFormField',
    props: ['label', 'error', 'required', 'hint'],
    setup(props, { slots }) {
      return () =>
        h('label', { 'data-label': props.label }, [
          slots.label?.() ?? props.label,
          props.hint,
          slots.default?.(),
        ]);
    },
  }),
  UInput: defineComponent({
    name: 'UInput',
    props: ['modelValue'],
    emits: ['update:modelValue'],
    setup(props, { emit }) {
      return () =>
        h('input', {
          value: props.modelValue as string,
          onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).value),
        });
    },
  }),
  UButton: defineComponent({
    name: 'UButton',
    props: ['label', 'disabled'],
    emits: ['click'],
    setup(props, { emit, attrs }) {
      return () =>
        h(
          'button',
          {
            type: 'button',
            disabled: props.disabled === true,
            role: attrs.role as string | undefined,
            'aria-checked': attrs['aria-checked'] as string | boolean | undefined,
            onClick: () => emit('click'),
          },
          props.label as string,
        );
    },
  }),
  UAlert: defineComponent({
    name: 'UAlert',
    props: ['title', 'description'],
    setup(props) {
      return () => h('div', `${props.title ?? ''} ${props.description ?? ''}`);
    },
  }),
  UBadge: defineComponent({
    name: 'UBadge',
    props: ['label'],
    setup(props) {
      return () => h('span', props.label as string);
    },
  }),
  UIcon: defineComponent({
    name: 'UIcon',
    props: ['name'],
    setup() {
      return () => h('span', { 'aria-hidden': 'true' });
    },
  }),
  UTooltip: defineComponent({
    name: 'UTooltip',
    props: ['text'],
    setup(props, { slots }) {
      return () => h('span', { title: props.text as string }, slots.default?.());
    },
  }),
  USelect: defineComponent({
    name: 'USelect',
    props: ['modelValue', 'items', 'valueKey'],
    setup(props) {
      return () =>
        h(
          'div',
          { class: 'u-select', 'data-value': String(props.modelValue ?? '') },
          ((props.items as Array<{ label?: string; value?: string }> | undefined) ?? []).map((item, index) =>
            h('span', { class: 'u-select-item', 'data-item-value': item.value ?? '', 'data-item-label': item.label ?? '' }, [
              item.label ?? String(index),
            ]),
          ),
        );
    },
  }),
};

function mountDialog(text: string, fileName?: string) {
  return mount(ChannelCsvMappingDialog, {
    props: {
      open: true,
      text,
      fileName,
    },
    global: { stubs },
  });
}

function selectItemValues(wrapper: ReturnType<typeof mountDialog>): string[] {
  return wrapper.findAll('.u-select-item').map((item) => item.attributes('data-item-value') ?? '');
}

describe('ChannelCsvMappingDialog mount', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('never gives a USelect item an empty value, including Not mapped, Custom mapping, and blank headers', async () => {
    const wrapper = mountDialog('RX,,TX\n146.520,note,146.520\n');
    await nextTick();

    const values = selectItemValues(wrapper);
    const labels = wrapper.findAll('.u-select-item').map((item) => item.attributes('data-item-label') ?? '');

    expect(labels).toContain('Not mapped');
    expect(labels).toContain('Custom mapping');
    expect(values.length).toBeGreaterThan(0);
    expect(values.every((value) => value !== '')).toBe(true);

    const preview = readFileSync('app/components/ChannelCsvPreviewDialog.vue', 'utf8');
    expect(preview).not.toMatch(/value:\s*['"]{2}/);
    expect(preview).not.toContain('<USelect');
  });

  it('loads headers and sample rows when mounted already open with CSV text', async () => {
    const wrapper = mountDialog('RX,TX,Name\n146.940,146.340,W5KA\n146.520,146.520,Simplex\n');
    await nextTick();

    expect(wrapper.text()).toContain('RX');
    expect(wrapper.text()).toContain('TX');
    expect(wrapper.text()).toContain('Name');
    expect(wrapper.text()).toContain('Sample rows');
    expect(wrapper.text()).toContain('146.940');
    expect(wrapper.text()).toContain('W5KA');
    expect(wrapper.text()).toContain('Simplex');
  });

  it('shows the file basename, top sample pills, and a segmented TX mode switch', async () => {
    const wrapper = mountDialog(
      'RX,TX,Name\n146.940,146.340,W5KA\n146.520,146.520,Simplex\n147.000,147.600,Third\n',
      'imports/oem-sample-1.csv',
    );
    await nextTick();

    expect(wrapper.text()).toContain('Map columns in oem-sample-1.csv');
    expect(wrapper.find('[title="imports/oem-sample-1.csv"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Sample rows · first 2 of file');
    expect(wrapper.text()).toContain('✓ RX frequency');
    expect(wrapper.text()).toContain('✓ TX frequency');
    expect(wrapper.text()).toContain('✓ Name');
    expect(wrapper.text()).toContain('W5KA');
    expect(wrapper.text()).toContain('Simplex');
    expect(wrapper.text()).not.toContain('Third');

    const txMode = wrapper.find('[aria-label="TX frequency mode"]');
    expect(txMode.attributes('role')).toBe('radiogroup');
    expect(wrapper.text()).toContain('✓ TX frequency column');
    expect(wrapper.text()).toContain('Shift + offset');

    const offsetMode = wrapper.findAll('button').find((button) => button.text() === 'Shift + offset');
    expect(offsetMode).toBeDefined();
    await offsetMode!.trigger('click');
    await nextTick();

    expect(wrapper.text()).toContain('✓ Shift + offset');
    expect(wrapper.text()).toContain('Shift / Duplex');
    expect(wrapper.text()).toContain('Offset (MHz)');
    expect(wrapper.text()).not.toContain('TX frequency (MHz)');
  });

  it('keeps split tones and location collapsed until mapped or opened', async () => {
    const wrapper = mountDialog('RX,TX,Name\n146.940,146.340,W5KA\n');
    await nextTick();

    expect(wrapper.text()).toContain('Split tone columns (type + value)');
    expect(wrapper.text()).toContain('none mapped');
    expect(wrapper.text()).not.toContain('TX tone type');
    expect(wrapper.text()).toContain('Location & metadata');
    expect(wrapper.text()).not.toContain('Maidenhead grid');

    const splitToggle = wrapper.findAll('button').find((button) => button.text().includes('Split tone columns'));
    expect(splitToggle).toBeDefined();
    await splitToggle!.trigger('click');
    await nextTick();
    expect(wrapper.text()).toContain('TX tone type');
    expect(wrapper.text()).toContain('RX tone value');

    const locationToggle = wrapper.findAll('button').find((button) => button.text().includes('Location & metadata'));
    expect(locationToggle).toBeDefined();
    await locationToggle!.trigger('click');
    await nextTick();
    expect(wrapper.text()).toContain('Maidenhead grid');
    expect(wrapper.text()).toContain('Repeaters only');
  });

  it('auto-expands split tones and location when those fields are mapped', async () => {
    const wrapper = mountDialog('RX,TX,TX_Tone_Type,TX_Tone,Grid\n146.940,146.340,Tone,100.0,EM12\n');
    await nextTick();

    expect(wrapper.text()).toContain('TX tone type');
    expect(wrapper.text()).toContain('Maidenhead grid');
    expect(wrapper.text()).toContain('✓ Maidenhead grid');
  });
});
