<script setup lang="ts">
import { ref } from 'vue';
import type { CardSessionChipView } from '~/utils/card-session-chips';

const props = defineProps<{
  chip: CardSessionChipView;
}>();

const emit = defineEmits<{
  disconnect: [];
}>();

const open = ref(false);

async function copyDiagnostics(): Promise<void> {
  const text = props.chip.diagnostics.trim();

  if (!text || !import.meta.client || !navigator.clipboard?.writeText) {
    return;
  }

  await navigator.clipboard.writeText(text).catch(() => undefined);
}
</script>

<template>
  <UPopover v-model:open="open" :content="{ side: 'bottom', align: 'start' }">
    <UTooltip :text="chip.tooltip" :disabled="!chip.tooltipSecondLine">
      <template v-if="chip.tooltipSecondLine" #content>
        <div class="flex flex-col gap-0.5 text-xs">
          <span>{{ chip.tooltip }}</span>
          <span>{{ chip.tooltipSecondLine }}</span>
        </div>
      </template>
      <button
        type="button"
        class="v4-session-chip"
        :class="{
          'v4-session-chip--live': chip.state === 'live',
          'v4-session-chip--idle': chip.state === 'idle',
          'v4-session-chip--offline': chip.state === 'offline',
          'v4-session-chip--connecting': chip.state === 'connecting',
          'v4-session-chip--error': chip.state === 'error',
        }"
        data-test="session-chip"
        :data-state="chip.state"
        :aria-label="chip.ariaLabel"
      >
        <UIcon
          :name="chip.icon"
          class="size-3 shrink-0"
          :class="chip.state === 'connecting' ? 'animate-spin' : ''"
        />
        <span class="truncate">{{ chip.label }}</span>
      </button>
    </UTooltip>
    <template #content>
      <div class="v4-radio-popover flex w-80 flex-col gap-3 p-3 text-sm">
        <p class="v4-radio-popover__section-title">{{ chip.popoverTitle }}</p>
        <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt class="text-muted">Port</dt>
          <dd class="text-highlighted">{{ chip.portRow }}</dd>
          <dt class="text-muted">Device</dt>
          <dd class="font-mono text-highlighted">{{ chip.deviceRow }}</dd>
          <dt class="text-muted">Baud</dt>
          <dd class="text-highlighted">{{ chip.baudRow }}</dd>
          <dt class="text-muted">Status</dt>
          <dd class="text-highlighted">{{ chip.statusRow }}</dd>
        </dl>
        <p v-if="chip.hintLine" class="text-muted text-xs">{{ chip.hintLine }}</p>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="chip.diagnostics"
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-lucide-clipboard-copy"
            label="Copy diagnostics"
            @click="copyDiagnostics"
          />
          <UButton
            v-if="chip.canDisconnect"
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-lucide-unplug"
            label="Disconnect session"
            @click="emit('disconnect'); open = false"
          />
        </div>
      </div>
    </template>
  </UPopover>
</template>