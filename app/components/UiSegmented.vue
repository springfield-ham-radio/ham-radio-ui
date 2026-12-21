<script setup lang="ts" generic="T extends string | number">
const props = defineProps<{
  modelValue: T;
  items: ReadonlyArray<{ label: string; value: T; disabled?: boolean }>;
  ariaLabel?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: T];
}>();

function select(value: T, disabled?: boolean): void {
  if (props.disabled || disabled || value === props.modelValue) {
    return;
  }

  emit('update:modelValue', value);
}
</script>

<template>
  <div
    class="v4-ui-segmented"
    role="radiogroup"
    :aria-label="ariaLabel"
    :aria-disabled="disabled || undefined"
  >
    <button
      v-for="item in items"
      :key="String(item.value)"
      type="button"
      class="v4-ui-segmented__btn"
      :class="item.value === modelValue ? 'v4-ui-segmented__btn--on' : undefined"
      role="radio"
      :aria-checked="item.value === modelValue"
      :disabled="disabled || item.disabled"
      @click="select(item.value, item.disabled)"
    >
      {{ item.label }}
    </button>
  </div>
</template>
