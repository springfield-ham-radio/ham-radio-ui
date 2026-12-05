import { computed, defineComponent, h, ref } from 'vue';

export const HELP_TOOLTIP_CONTENT_TEST_ID = 'help-tooltip-content';

/** UTooltip stand-in: hover opens via pointer events; click open requires v-model:open from HelpTooltip. */
export function createHelpTooltipUTooltipStub() {
  return defineComponent({
    name: 'UTooltip',
    props: {
      open: { type: Boolean, default: undefined },
      delayDuration: Number,
      disableClosingTrigger: Boolean,
      content: Object,
      ui: Object,
    },
    emits: ['update:open'],
    setup(props, { slots, emit }) {
      const hoverOpen = ref(false);
      const shown = computed(() => (props.open !== undefined ? props.open : hoverOpen.value));

      function setOpen(next: boolean) {
        if (props.open !== undefined) {
          emit('update:open', next);
        } else {
          hoverOpen.value = next;
        }
      }

      return () =>
        h(
          'span',
          {
            class: 'u-tooltip-stub',
            onPointerenter: () => setOpen(true),
            onPointerleave: () => setOpen(false),
          },
          [
            slots.default?.(),
            shown.value
              ? h('div', { 'data-testid': HELP_TOOLTIP_CONTENT_TEST_ID }, slots.content?.())
              : null,
          ],
        );
    },
  });
}
