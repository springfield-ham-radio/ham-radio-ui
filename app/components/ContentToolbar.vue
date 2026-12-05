<template>
  <div class="relative z-10 shrink-0 bg-default">
    <div
      class="flex min-h-10 flex-nowrap items-center gap-2 overflow-x-auto px-4 py-2"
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
