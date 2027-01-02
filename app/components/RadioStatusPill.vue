<script setup lang="ts">
import {
  radioStatusPillGlyph,
  radioStatusPillTone,
  type RadioStatusPillKind,
  type RadioStatusPillTone,
} from '~/utils/radio-status-pill';

const props = withDefaults(
  defineProps<{
    kind: RadioStatusPillKind;
    /** Text only. The shape glyph comes from `kind`, so do not repeat it here. */
    label: string;
    title?: string;
    tone?: RadioStatusPillTone;
  }>(),
  {
    title: undefined,
    tone: undefined,
  },
);

const glyph = computed(() => radioStatusPillGlyph(props.kind));
const resolvedTone = computed(() => props.tone ?? radioStatusPillTone(props.kind));
</script>

<template>
  <span
    class="v4-radio-status-pill"
    :class="[
      `v4-radio-status-pill--${kind}`,
      `v4-radio-status-pill--tone-${resolvedTone}`,
    ]"
    :title="title"
  >
    <span class="v4-radio-status-pill__glyph" aria-hidden="true">{{ glyph }}</span>
    <span>{{ label }}</span>
  </span>
</template>