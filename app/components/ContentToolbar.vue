<script setup lang="ts">
withDefaults(
  defineProps<{
    /** Page canvas (`bg-muted`); default matches in-card toolbars (`bg-default`). */
    background?: 'default' | 'canvas';
  }>(),
  {
    background: 'default',
  },
);
</script>

<template>
  <div
    class="relative z-10 shrink-0"
    :class="background === 'canvas' ? 'bg-muted' : 'bg-default'"
  >
    <div
      class="flex min-h-10 flex-nowrap items-center gap-2 overflow-x-auto px-4 py-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div class="flex min-w-0 shrink-0 items-center gap-2">
        <slot />
      </div>

      <div class="min-w-0 flex-1" />

      <div class="flex min-w-0 shrink-0 items-center gap-1.5 self-center">
        <slot name="end" />
      </div>
    </div>
  </div>
</template>
