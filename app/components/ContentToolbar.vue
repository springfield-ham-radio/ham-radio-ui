<script setup lang="ts">
withDefaults(
  defineProps<{
    /** Page canvas (`bg-muted`); default matches in-card toolbars (`bg-default`). */
    background?: 'default' | 'canvas';
    /** Radio CAT/APRS/Packet secondary bar height (42px). */
    variant?: 'default' | 'radio-subbar';
  }>(),
  {
    background: 'default',
    variant: 'default',
  },
);
</script>

<template>
  <div
    class="relative z-10 shrink-0"
    :class="[background === 'canvas' ? 'bg-muted' : 'bg-default', variant === 'radio-subbar' ? 'v4-radio-subbar' : '']"
  >
    <div
      class="flex flex-nowrap items-center gap-2 overflow-x-auto px-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      :class="variant === 'radio-subbar' ? 'v4-radio-subbar__inner h-[42px] py-1' : 'min-h-10 py-2'"
    >
      <div class="flex min-w-0 shrink-0 items-center gap-2">
        <slot name="start" />
        <slot />
      </div>

      <div class="min-w-0 flex-1" />

      <div class="flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-1.5 self-center">
        <slot name="identity" />
        <slot name="end" />
      </div>
    </div>
  </div>
</template>
