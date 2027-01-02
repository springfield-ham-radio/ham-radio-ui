<template>
  <p class="flex flex-wrap items-center gap-3 text-[10px] text-muted" data-test="driver-byte-legend">
    <span class="inline-flex items-center gap-1">
      <span class="v4-driver-byte-cell inline-block size-3 rounded-sm" />Field byte
    </span>
    <span class="inline-flex items-center gap-1">
      <span class="v4-driver-byte-cell v4-driver-byte-cell--reserved inline-block size-3 rounded-sm" />Reserved / padding
    </span>
    <span class="inline-flex items-center gap-1">
      <span class="v4-driver-byte-cell v4-driver-byte-cell--selected inline-block size-3 rounded-sm" />Selected field
    </span>
  </p>
</template>
