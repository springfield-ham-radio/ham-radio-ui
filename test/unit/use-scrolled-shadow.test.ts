// @vitest-environment happy-dom
import { ref } from 'vue';
import { describe, expect, it } from 'vitest';
import { useScrolledShadow } from '../../app/composables/useScrolledShadow.ts';

describe('useScrolledShadow', () => {
  it('should report scrolled when scrollTop is greater than zero', () => {
    const pane = document.createElement('div');
    Object.defineProperty(pane, 'scrollTop', { value: 0, writable: true, configurable: true });

    const target = ref<HTMLElement | null>(pane);
    const { scrolled, onScroll, reset } = useScrolledShadow(target);

    expect(scrolled.value).toBe(false);

    pane.scrollTop = 12;
    onScroll({ target: pane } as unknown as Event);
    expect(scrolled.value).toBe(true);

    reset();
    expect(pane.scrollTop).toBe(0);
    expect(scrolled.value).toBe(false);
  });

  it('should read scrollTop from the bound target when the event has no target', () => {
    const pane = document.createElement('div');
    Object.defineProperty(pane, 'scrollTop', { value: 4, writable: true, configurable: true });

    const { scrolled, onScroll } = useScrolledShadow(ref(pane));

    onScroll();
    expect(scrolled.value).toBe(true);
  });
});
