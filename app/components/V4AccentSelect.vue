<script setup lang="ts">
import { V4_ACCENT_PRESETS, v4AccentTokens, type V4AccentPreset } from '~/utils/v4-accent-theme';

const { accent, setAccent } = useV4Accent();
const colorMode = useColorMode();

const labels: Record<V4AccentPreset, string> = {
  'signal-blue': 'Signal Blue',
  'rf-teal': 'RF Teal',
  amber: 'Amber',
};

const items = computed(() =>
  V4_ACCENT_PRESETS.map((value) => ({
    value,
    label: labels[value],
    swatch: v4AccentTokens(value, colorMode.value === 'dark').ctaBg,
  })),
);
</script>

<template>
  <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Accent color">
    <button
      v-for="item in items"
      :key="item.value"
      type="button"
      role="radio"
      class="v4-focus-ring flex min-h-[34px] items-center gap-2 rounded-lg border px-3 text-sm font-medium"
      :aria-checked="accent === item.value"
      :class="accent === item.value ? 'border-primary ring-2 ring-primary/40' : 'border-default'"
      @click="setAccent(item.value)"
    >
      <span class="size-4 rounded-full border border-default" :style="{ background: item.swatch }" />
      {{ item.label }}
    </button>
  </div>
</template>
