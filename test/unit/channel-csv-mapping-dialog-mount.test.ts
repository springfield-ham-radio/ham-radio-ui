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
      return () => (props.open ? h('div', [slots.body?.(), slots.footer?.({ close: () => undefined })]) : null);
    },
  }),
  UFormField: defineComponent({
    name: 'UFormField',
    props: ['label', 'error', 'required'],
    setup(props, { slots }) {
      return () => h('label', { 'data-label': props.label }, slots.default?.());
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
    setup(props, { emit }) {
      return () =>
        h('button', { type: 'button', disabled: props.disabled === true, onClick: () => emit('click') }, props.label as string);
    },
  }),
  UAlert: defineComponent({
    name: 'UAlert',
    props: ['title', 'description'],
    setup(props) {
      return () => h('div', `${props.title ?? ''} ${props.description ?? ''}`);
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

function mountDialog(text: string) {
  return mount(ChannelCsvMappingDialog, {
    props: {
      open: true,
      text,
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

    const preview = readFileSync(new URL('../../app/components/ChannelCsvPreviewDialog.vue', import.meta.url), 'utf8');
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
});
