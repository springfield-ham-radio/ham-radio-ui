import type { Ref } from 'vue';
import type { ChannelDropPaneFeedback } from '~/utils/channel-drag-feedback';

export function useChannelDropIndicatorLayout(
  feedback: Ref<ChannelDropPaneFeedback>,
  channelTableRoot: Ref<HTMLElement | null | undefined>,
) {
  const layout = shallowRef<{
    insertLineTopPx?: number;
    appendBoxTopPx?: number;
  }>({});

  watch(
    () =>
      [
        feedback.value.kind,
        feedback.value.insertAtChannel,
        channelTableRoot.value,
      ] as const,
    () => {
      const state = feedback.value;
      const root = channelTableRoot.value;

      if (!root || state.kind === 'none' || state.kind === 'unavailable') {
        layout.value = {};
        return;
      }

      const pane = root.closest('.v4-channels-panel');

      if (!(pane instanceof HTMLElement)) {
        layout.value = {};
        return;
      }

      const paneRect = pane.getBoundingClientRect();

      if (state.kind === 'insert-line' && state.insertAtChannel !== undefined) {
        const marker = root.querySelector(`[data-channel-row-slot="${state.insertAtChannel}"]`);
        const row = marker instanceof HTMLElement ? marker : marker?.closest('tr');

        if (row instanceof HTMLElement) {
          const rowRect = row.getBoundingClientRect();
          layout.value = { insertLineTopPx: rowRect.top - paneRect.top };
          return;
        }
      }

      if (state.kind === 'append-box') {
        const tbody = root.querySelector('tbody.channel-table-tbody');
        const anchor = tbody instanceof HTMLElement ? tbody : root;
        const rect = anchor.getBoundingClientRect();
        layout.value = { appendBoxTopPx: rect.bottom - paneRect.top + 6 };
        return;
      }

      layout.value = {};
    },
    { flush: 'post' },
  );

  return { layout };
}
