// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import UiSegmented from '~/components/UiSegmented.vue';

const items = [
  { label: 'A', value: 'a' },
  { label: 'B', value: 'b' },
  { label: 'C', value: 'c' },
] as const;

function mountSegmented(modelValue: string) {
  return mount(UiSegmented, {
    props: {
      modelValue,
      items: [...items],
      ariaLabel: 'Test',
    },
    global: {
      stubs: { UIcon: true },
    },
  });
}

function radioElements(wrapper: ReturnType<typeof mountSegmented>): HTMLButtonElement[] {
  return wrapper.findAll('[role="radio"]').map((node) => node.element as HTMLButtonElement);
}

async function syncModel(wrapper: ReturnType<typeof mountSegmented>, value: string): Promise<void> {
  await wrapper.setProps({ modelValue: value });
  await nextTick();
}

describe('UiSegmented keyboard', () => {
  it('moves selection with arrow keys and updates v-model', async () => {
    const wrapper = mountSegmented('a');
    const group = wrapper.get('[role="radiogroup"]');

    await group.trigger('keydown', { key: 'ArrowRight' });
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['b']);

    await syncModel(wrapper, 'b');
    await group.trigger('keydown', { key: 'ArrowRight' });
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['c']);
  });

  it('exposes one tab stop in the radiogroup', () => {
    const wrapper = mountSegmented('b');
    const radios = wrapper.findAll('[role="radio"]');
    const tabStops = radios.filter((btn) => btn.attributes('tabindex') === '0');

    expect(tabStops).toHaveLength(1);
    expect(tabStops[0]?.text()).toContain('B');
  });

  it('moves DOM focus on ArrowRight, including wrap', async () => {
    const wrapper = mountSegmented('a');
    const group = wrapper.get('[role="radiogroup"]');
    const radios = radioElements(wrapper);
    const focusB = vi.spyOn(radios[1]!, 'focus');
    const focusC = vi.spyOn(radios[2]!, 'focus');
    const focusA = vi.spyOn(radios[0]!, 'focus');

    await group.trigger('keydown', { key: 'ArrowRight' });
    await nextTick();
    await syncModel(wrapper, 'b');
    expect(focusB).toHaveBeenCalled();

    focusB.mockClear();
    focusC.mockClear();
    focusA.mockClear();

    await group.trigger('keydown', { key: 'ArrowRight' });
    await nextTick();
    await syncModel(wrapper, 'c');
    expect(focusC).toHaveBeenCalled();

    focusB.mockClear();
    focusC.mockClear();
    focusA.mockClear();

    await group.trigger('keydown', { key: 'ArrowRight' });
    await nextTick();
    await syncModel(wrapper, 'a');
    expect(focusA).toHaveBeenCalled();
  });

  it('moves DOM focus on ArrowLeft, including wrap', async () => {
    const wrapper = mountSegmented('b');
    const group = wrapper.get('[role="radiogroup"]');
    const radios = radioElements(wrapper);
    const focusA = vi.spyOn(radios[0]!, 'focus');
    const focusC = vi.spyOn(radios[2]!, 'focus');

    await group.trigger('keydown', { key: 'ArrowLeft' });
    await nextTick();
    await syncModel(wrapper, 'a');
    expect(focusA).toHaveBeenCalled();

    focusA.mockClear();
    focusC.mockClear();

    await group.trigger('keydown', { key: 'ArrowLeft' });
    await nextTick();
    await syncModel(wrapper, 'c');
    expect(focusC).toHaveBeenCalled();
  });

  it('moves DOM focus on Home and End', async () => {
    const wrapper = mountSegmented('c');
    const group = wrapper.get('[role="radiogroup"]');
    const radios = radioElements(wrapper);
    const focusA = vi.spyOn(radios[0]!, 'focus');
    const focusC = vi.spyOn(radios[2]!, 'focus');

    await group.trigger('keydown', { key: 'Home' });
    await nextTick();
    await syncModel(wrapper, 'a');
    expect(focusA).toHaveBeenCalled();

    focusA.mockClear();
    focusC.mockClear();

    await group.trigger('keydown', { key: 'End' });
    await nextTick();
    await syncModel(wrapper, 'c');
    expect(focusC).toHaveBeenCalled();
  });

  it('updates document.activeElement on ArrowRight when focus is supported', async () => {
    const wrapper = mountSegmented('a');
    const group = wrapper.get('[role="radiogroup"]');
    const radios = radioElements(wrapper);

    radios[0]!.focus();

    if (document.activeElement !== radios[0]) {
      return;
    }

    await group.trigger('keydown', { key: 'ArrowRight' });
    await nextTick();
    await syncModel(wrapper, 'b');
    expect(document.activeElement).toBe(radios[1]);
  });
});