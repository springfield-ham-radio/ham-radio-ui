<script setup lang="ts">
import type { DriverFieldRow } from '~/utils/codec-driver-view';
import { formatCodecAddress } from '~/utils/codec-display';

const props = defineProps<{
  rows: readonly DriverFieldRow[];
  selectedFieldId?: string;
  groupSections?: boolean;
}>();

const emit = defineEmits<{
  selectField: [fieldId: string];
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
</script>

<template>
  <div class="overflow-x-auto">
    <template v-for="section in sections" :key="section.id">
      <p v-if="section.label" class="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
        {{ section.label }}
      </p>
      <table class="mb-4 w-full border-collapse text-left text-xs">
        <thead>
          <tr class="text-[11px] text-muted">
            <th class="py-1 pr-2 font-medium">Offset</th>
            <th class="py-1 pr-2 font-medium">Address</th>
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
            :key="`${row.section}-${row.slot.id}`"
            class="cursor-pointer border-t border-default"
            :class="
              row.slot.id === selectedFieldId
                ? 'bg-primary/10 text-highlighted'
                : row.reservedUnlabeled
                  ? 'text-muted'
                  : 'text-highlighted'
            "
            @click="emit('selectField', row.slot.id)"
            @mouseenter="emit('selectField', row.slot.id)"
          >
            <td class="py-1 pr-2 font-mono tabular-nums">{{ row.offsetLabel }}</td>
            <td class="py-1 pr-2 font-mono tabular-nums">{{ formatCodecAddress(row.address) }}</td>
            <td class="py-1 pr-2 tabular-nums">{{ row.bytesLabel }}</td>
            <td class="py-1 pr-2 font-mono">{{ row.slot.id }}</td>
            <td class="py-1 pr-2">{{ row.label }}</td>
            <td class="py-1 pr-2">
              <span
                v-if="row.menuNumber !== undefined"
                class="v4-driver-menu-chip inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px]"
              >
                Menu {{ row.menuNumber }}
                <span v-if="row.menuCode">{{ row.menuCode }}</span>
              </span>
              <span v-else>—</span>
            </td>
            <td class="py-1 pr-2">{{ row.groupLabel }}</td>
            <td class="py-1 pr-2">{{ row.typeLabel }}</td>
            <td class="py-1 pr-2">{{ row.decoded }}</td>
            <td class="py-1 font-mono tabular-nums">{{ row.rawHex || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </div>
</template>