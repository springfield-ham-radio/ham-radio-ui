// @vitest-environment happy-dom
import { computed, defineComponent, h, nextTick, onMounted, ref, type Ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConfirmDialog from '../../app/components/ConfirmDialog.vue';
import { useConfirmDialog, type ConfirmDialogOptions } from '../../app/composables/useConfirmDialog.ts';

/** Stands in for UModal: renders the slots and fires Reka's open auto-focus event on the content. */
const UModalStub = defineComponent({
  props: { open: Boolean, content: { type: Object, default: undefined } },
  setup(props, { slots }) {
    const root = ref<HTMLElement>();

    onMounted(() => {
      const event = new CustomEvent('focusScope.autoFocusOnMount', { cancelable: true });
      root.value!.addEventListener(event.type, (fired) => props.content?.onOpenAutoFocus?.(fired));
      root.value!.dispatchEvent(event);
    });

    return () => (props.open ? h('div', { ref: root }, [slots.body?.(), slots.footer?.()]) : null);
  },
});

describe('ConfirmDialog', () => {
  beforeEach(() => {
    const states = new Map<string, Ref<unknown>>();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('useState', (key: string, init: () => unknown) => {
      if (!states.has(key)) {
        states.set(key, ref(init()));
      }
      return states.get(key);
    });
    vi.stubGlobal('useConfirmDialog', useConfirmDialog);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  async function open(options: ConfirmDialogOptions) {
    const result = useConfirmDialog().confirmDialog(options);
    const wrapper = mount(ConfirmDialog, {
      attachTo: document.body,
      global: {
        stubs: {
          UModal: UModalStub,
          UIcon: true,
          UButton: { props: ['label'], template: '<button type="button">{{ label }}</button>' },
        },
      },
    });
    await nextTick();
    return { wrapper, result };
  }

  it('focuses Cancel for a destructive choice and resolves the chosen action', async () => {
    const { wrapper, result } = await open({
      title: 'Save changes before opening another driver?',
      actions: [{ id: 'discard', label: 'Discard changes and open', color: 'error' }],
      initialFocus: 'cancel',
    });

    const buttons = wrapper.findAll('button').map((button) => button.text());
    expect(buttons).toEqual(['Cancel', 'Discard changes and open']);
    expect(document.activeElement?.textContent).toBe('Cancel');

    await wrapper.find('[data-confirm-action="discard"]').trigger('click');
    expect(await result).toBe('discard');
  });

  it('focuses the last action by default and uses a custom cancel label', async () => {
    const { wrapper } = await open({
      title: "Can't open this driver file",
      detail: { name: 'broken.json' },
      error: { title: 'The file is not valid JSON', message: 'Nothing in the editor was changed.' },
      cancelLabel: 'Close',
      actions: [{ id: 'choose', label: 'Choose another file…', color: 'primary' }],
    });

    expect(document.activeElement?.textContent).toBe('Choose another file…');
    expect(wrapper.find('[data-test="confirm-dialog-cancel"]').text()).toBe('Close');
    expect(wrapper.find('[data-test="confirm-dialog-error"]').text()).toContain('The file is not valid JSON');
  });
});
