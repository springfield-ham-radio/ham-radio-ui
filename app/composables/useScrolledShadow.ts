import { ref, type Ref } from 'vue';

/** Scroll-shadow state for pinned headers above overflow-y-auto panes. */
export function useScrolledShadow(target?: Ref<HTMLElement | null | undefined>): {
  scrolled: Ref<boolean>;
  onScroll: (event?: Event) => void;
  reset: () => void;
} {
  const scrolled = ref(false);

  function onScroll(event?: Event): void {
    const element =
      (event?.target instanceof HTMLElement ? event.target : undefined) ??
      target?.value ??
      undefined;
    scrolled.value = (element?.scrollTop ?? 0) > 0;
  }

  function reset(): void {
    target?.value?.scrollTo({ top: 0 });
    scrolled.value = false;
  }

  return { scrolled, onScroll, reset };
}
