<script setup lang="ts">
import { radioStatusPillGlyph, type RadioStatusPillKind } from '~/utils/radio-status-pill';

const props = withDefaults(
  defineProps<{
    kind: RadioStatusPillKind;
    /** Text only. The shape glyph comes from `kind`, so do not repeat it here. */
    label: string;
    title?: string;
  }>(),
  {
    title: undefined,
  },
);

const glyph = computed(() => radioStatusPillGlyph(props.kind));
</script>

<template>
  <span class="v4-radio-status-pill" :class="`v4-radio-status-pill--${kind}`" :title="title">
    <span class="v4-radio-status-pill__glyph" aria-hidden="true">{{ glyph }}</span>
    <span>{{ label }}</span>
  </span>
</template>
