<script setup lang="ts">
withDefaults(
  defineProps<{
    radioName: string;
    /** Saved serial port the Connect button will open, shown so the operator knows which cable is used. */
    portLabel?: string;
    description?: string;
    loading?: boolean;
    disabled?: boolean;
    disabledReason?: string;
    showChoosePort?: boolean;
    /** Single-row banner that keeps the tab content (heard stations, fixtures) visible below it. */
    compact?: boolean;
  }>(),
  {
    portLabel: undefined,
    description: undefined,
    disabledReason: undefined,
  },
);

const emit = defineEmits<{
  connect: [];
  choosePort: [];
}>();
</script>

<template>
  <div
    class="v4-radio-offline-connect"
    :class="compact
      ? 'v4-radio-card-frame mb-2 flex shrink-0 flex-wrap items-center gap-2 px-3 py-2'
      : 'flex flex-col items-center justify-center gap-3 px-4 py-12 text-center'"
  >
    <RadioStatusPill kind="offline" label="Offline" />
    <p v-if="description" class="min-w-0 text-sm text-muted" :class="compact ? 'flex-1' : ''">{{ description }}</p>
    <div class="flex flex-wrap items-center gap-2" :class="compact ? '' : 'justify-center'">
      <slot name="before-connect" />
      <UTooltip :text="disabledReason ?? ''" :disabled="!disabled || !disabledReason">
        <UButton
          icon="i-lucide-cable"
          color="primary"
          :size="compact ? 'sm' : 'md'"
          :label="`Connect ${radioName}`"
          :loading="loading"
          :disabled="disabled"
          @click="emit('connect')"
        />
      </UTooltip>
      <UButton
        v-if="showChoosePort"
        color="neutral"
        variant="outline"
        :size="compact ? 'sm' : 'md'"
        label="Choose port…"
        :disabled="loading"
        @click="emit('choosePort')"
      />
    </div>
    <p v-if="portLabel" class="font-mono text-xs text-muted tabular-nums" :class="compact ? 'basis-full' : ''">
      Saved port {{ portLabel }}
    </p>
  </div>
</template>
