<script setup lang="ts">
import type { DriverFieldRow } from '~/utils/codec-driver-view';
import { formatCodecAddress } from '~/utils/codec-display';

const props = defineProps<{
  rows: readonly DriverFieldRow[];
  selectedFieldId?: string;
  selectedStructId?: string;
  groupSections?: boolean;
}>();

const emit = defineEmits<{
  selectField: [row: DriverFieldRow];
  hoverField: [row: DriverFieldRow | undefined];
}>();

const sections = computed(() => {
  if (!props.groupSections) {
    return [{ id: 'all', label: '', rows: props.rows }];
  }

  const grouped = new Map<string, DriverFieldRow[]>();

  for (const row of props.rows) {
    const bucket = grouped.get(row.section) ?? [];
    bucket.push(row);
    grouped.set(row.section, bucket);
  }

  return [...grouped.entries()].map(([id, rows]) => ({ id, label: id, rows }));
});

function isSelected(row: DriverFieldRow): boolean {
  return (
    row.slot.id === props.selectedFieldId &&
    (props.selectedStructId === undefined || row.structId === props.selectedStructId)
  );
}
</script>

<template>
  <div class="overflow-x-auto" data-test="driver-field-table">
    <template v-for="section in sections" :key="section.id">
      <p v-if="section.label" class="mb-1 font-mono text-[11px] font-semibold tracking-wide text-muted uppercase">
        {{ section.label }}
      </p>
      <table class="mb-4 w-full border-collapse text-left text-xs tabular-nums" @mouseleave="emit('hoverField', undefined)">
        <thead>
          <tr class="text-[11px] text-muted">
            <th class="py-1 pr-2 font-medium">Offset · address</th>
            <th class="py-1 pr-2 font-medium">Bytes</th>
            <th class="py-1 pr-2 font-medium">Field</th>
            <th class="py-1 pr-2 font-medium">Label</th>
            <th class="py-1 pr-2 font-medium">Menu</th>
            <th class="py-1 pr-2 font-medium">Group</th>
            <th class="py-1 pr-2 font-medium">Type</th>
            <th class="py-1 pr-2 font-medium">Value</th>
            <th class="py-1 font-medium">Raw</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in section.rows"
            :key="`${row.structId}-${row.slot.id}`"
            class="cursor-pointer border-t border-default"
            :class="[
              isSelected(row) ? 'bg-primary/10 text-highlighted' : row.reserved ? 'text-muted' : 'text-highlighted',
            ]"
            :aria-selected="isSelected(row)"
            :data-field-id="row.slot.id"
            @click="emit('selectField', row)"
            @mouseenter="emit('hoverField', row)"
          >
            <td class="py-1 pr-2 font-mono whitespace-nowrap">
              {{ row.offsetLabel }} · {{ formatCodecAddress(row.address) }}
            </td>
            <td class="py-1 pr-2 whitespace-nowrap">{{ row.bytesLabel }}</td>
            <td class="py-1 pr-2 font-mono whitespace-nowrap">
              {{ row.slot.id }}<span v-if="isSelected(row)" class="ms-1 text-primary">◂ selected</span>
            </td>
            <td class="py-1 pr-2">
              <span v-if="row.labelSource === 'ui'">{{ row.label }}</span>
              <span
                v-else-if="row.labelSource === 'reserved'"
                class="v4-driver-byte-cell--reserved rounded px-1 text-muted"
              >{{ row.label }}</span>
              <span v-else class="font-mono text-muted">{{ row.label }}</span>
            </td>
            <td class="py-1 pr-2 whitespace-nowrap">
              <span
                v-if="row.menuNumber !== undefined"
                class="v4-driver-menu-chip inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px]"
                data-test="driver-menu-chip"
              >
                Menu {{ row.menuNumber }}<span v-if="row.menuCode" class="font-mono">{{ row.menuCode }}</span>
              </span>
              <span v-else class="text-muted">—</span>
            </td>
            <td class="py-1 pr-2">{{ row.groupLabel }}</td>
            <td class="py-1 pr-2 font-mono whitespace-nowrap">{{ row.typeLabel }}</td>
            <td class="py-1 pr-2">{{ row.decoded }}</td>
            <td class="py-1 font-mono whitespace-nowrap">{{ row.rawHex || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </div>
</template>
