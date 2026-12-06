<script setup lang="ts">
import {
  snifferBaudMarkerLabel,
  snifferPacketToHex,
  snifferTrafficRows,
  type SnifferBaudMarker,
  type SnifferPacket,
} from '~/utils/sniffer-api';
import { useFixedVirtualRows } from '~/composables/useFixedVirtualRows';

const props = withDefaults(
  defineProps<{
    packets: SnifferPacket[];
    markers?: SnifferBaudMarker[];
    empty: string;
  }>(),
  {
    markers: () => [],
  },
);

const emit = defineEmits<{
  scroll: [Event];
}>();

/** Matches `h-6` / `leading-6`. */
const ROW_HEIGHT_PX = 24;

const scroller = useTemplateRef<HTMLElement>('scroller');
const trafficRows = computed(() => snifferTrafficRows(props.packets, props.markers));
const rowCount = computed(() => trafficRows.value.length);

const { virtualRows, paddingTop, paddingBottom } = useFixedVirtualRows(rowCount, scroller, ROW_HEIGHT_PX, 12);

const contentMinWidth = computed(() => {
  let maxBytes = 0;

  // Timestamp, direction, and `XX ` per byte. Keeps the horizontal range stable
  // while only the visible rows are mounted.
  for (const packet of props.packets) {
    if (packet.data.length > maxBytes) {
      maxBytes = packet.data.length;
    }
  }

  return `${maxBytes * 3 + 36}ch`;
});
</script>

<template>
  <div
    ref="scroller"
    class="min-h-0 flex-1 overflow-auto px-4 font-mono text-xs leading-6"
    @scroll.passive="emit('scroll', $event)"
  >
    <p v-if="trafficRows.length === 0" class="py-3 text-muted">{{ empty }}</p>
    <div
      v-else
      class="w-max min-w-full"
      :style="{
        paddingTop: `${paddingTop}px`,
        paddingBottom: `${paddingBottom}px`,
        minWidth: contentMinWidth,
      }"
    >
      <div
        v-for="virtualRow in virtualRows"
        :key="trafficRows[virtualRow.index]!.key"
        class="flex h-6 gap-3 whitespace-nowrap"
        :data-traffic-index="virtualRow.index"
      >
        <template v-if="trafficRows[virtualRow.index]?.kind === 'packet'">
          <span class="text-muted">{{ trafficRows[virtualRow.index]!.packet.timestamp }}</span>
          <span
            :class="
              trafficRows[virtualRow.index]!.packet.direction === 'COMPUTER->RADIO' ? 'text-warning' : 'text-success'
            "
          >
            {{ trafficRows[virtualRow.index]!.packet.direction }}
          </span>
          <span class="text-highlighted">{{ snifferPacketToHex(trafficRows[virtualRow.index]!.packet.data) }}</span>
          <span v-if="trafficRows[virtualRow.index]!.packet.description" class="text-muted">
            {{ trafficRows[virtualRow.index]!.packet.description }}
          </span>
        </template>
        <template v-else-if="trafficRows[virtualRow.index]?.kind === 'baud'">
          <span class="text-muted">{{ trafficRows[virtualRow.index]!.marker.timestamp }}</span>
          <span class="text-info">BAUD</span>
          <span class="text-highlighted">{{ snifferBaudMarkerLabel(trafficRows[virtualRow.index]!.marker) }}</span>
        </template>
      </div>
    </div>
  </div>
</template>
