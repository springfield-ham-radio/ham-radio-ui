<script setup lang="ts">
export type RadioStatusPillKind =
  | 'cat-active'
  | 'direct'
  | 'hops'
  | 'stale'
  | 'tx'
  | 'rx'
  | 'offline'
  | 'neutral';

const props = withDefaults(
  defineProps<{
    kind: RadioStatusPillKind;
    label: string;
    title?: string;
  }>(),
  {
    title: undefined,
  },
);

const glyph = computed(() => {
  switch (props.kind) {
    case 'cat-active':
      return '●';
    case 'direct':
      return '◎';
    case 'hops':
      return '↪';
    case 'stale':
      return '◷';
    case 'tx':
      return '↑';
    case 'rx':
      return '↓';
    case 'offline':
      return '○';
    default:
      return '•';
  }
});

const pillClass = computed(() => {
  if (props.kind === 'cat-active') {
    return 'v4-radio-status-pill--active';
  }

  if (props.kind === 'stale') {
    return 'v4-radio-status-pill--stale';
  }

  return '';
});
</script>

<template>
  <span class="v4-radio-status-pill" :class="pillClass" :title="title">
    <span class="v4-radio-status-pill__glyph" aria-hidden="true">{{ glyph }}</span>
    <span>{{ label }}</span>
  </span>
</template>