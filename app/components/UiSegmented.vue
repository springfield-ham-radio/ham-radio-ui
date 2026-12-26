<script setup lang="ts" generic="T extends string | number">
import { computed, nextTick, ref, watch } from 'vue';

export interface UiSegmentedItem<T extends string | number> {
  label: string;
  value: T;
  disabled?: boolean;
  count?: number;
  swatchColor?: string;
}

const props = defineProps<{
  modelValue: T;
  items: ReadonlyArray<UiSegmentedItem<T>>;
  ariaLabel?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: T];
}>();

const groupRef = ref<HTMLElement | null>(null);
const focusIndex = ref(0);

watch(
  () => props.modelValue,
  () => {
    const index = props.items.findIndex((item) => item.value === props.modelValue);
    focusIndex.value = index >= 0 ? index : 0;
  },
  { immediate: true },
);

function select(value: T, disabled?: boolean): void {
  if (props.disabled || disabled || value === props.modelValue) {
    return;
  }

  emit('update:modelValue', value);
}

function itemTabIndex(index: number): number {
  const activeIndex = props.items.findIndex((item) => item.value === props.modelValue);
  const target = activeIndex >= 0 ? activeIndex : focusIndex.value;

  return index === target ? 0 : -1;
}

function buttonAt(index: number): HTMLButtonElement | undefined {
  return groupRef.value?.querySelectorAll<HTMLButtonElement>('.v4-ui-segmented__btn')[index];
}

function focusChoiceIndex(index: number): void {
  void nextTick(() => {
    const button = buttonAt(index);

    if (button && !button.disabled) {
      button.focus();
    }
  });
}

function moveSelection(delta: number): void {
  const items = props.items;

  if (items.length === 0) {
    return;
  }

  let index = items.findIndex((item) => item.value === props.modelValue);

  if (index < 0) {
    index = focusIndex.value;
  }

  for (let step = 0; step < items.length; step += 1) {
    index = (index + delta + items.length) % items.length;
    const item = items[index]!;

    if (!props.disabled && !item.disabled) {
      focusIndex.value = index;
      select(item.value);
      focusChoiceIndex(index);
      return;
    }
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (props.disabled) {
    return;
  }

  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault();
    moveSelection(1);
    return;
  }

  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault();
    moveSelection(-1);
    return;
  }

  if (event.key === 'Home') {
    event.preventDefault();
    const first = props.items.findIndex((item) => !item.disabled);

    if (first >= 0) {
      focusIndex.value = first;
      select(props.items[first]!.value);
      focusChoiceIndex(first);
    }

    return;
  }

  if (event.key === 'End') {
    event.preventDefault();

    for (let index = props.items.length - 1; index >= 0; index -= 1) {
      const item = props.items[index]!;

      if (!item.disabled) {
        focusIndex.value = index;
        select(item.value);
        focusChoiceIndex(index);
        return;
      }
    }
  }

  if (event.key === ' ' || event.key === 'Enter') {
    const index = props.items.findIndex((item) => item === document.activeElement?.closest('.v4-ui-segmented__btn'));

    if (index >= 0) {
      event.preventDefault();
      const item = props.items[index]!;

      if (!item.disabled) {
        select(item.value);
      }
    }
  }
}

const groupActive = computed(() => props.items.some((item) => item.value === props.modelValue));
</script>

<template>
  <div
    ref="groupRef"
    class="v4-ui-segmented"
    :class="groupActive ? 'v4-ui-segmented--active' : undefined"
    role="radiogroup"
    :aria-label="ariaLabel"
    :aria-disabled="disabled || undefined"
    @keydown="onKeydown"
  >
    <button
      v-for="(item, index) in items"
      :key="String(item.value)"
      type="button"
      class="v4-ui-segmented__btn"
      :class="item.value === modelValue ? 'v4-ui-segmented__btn--on' : undefined"
      role="radio"
      :aria-checked="item.value === modelValue"
      :tabindex="itemTabIndex(index)"
      :disabled="disabled || item.disabled"
      @click="select(item.value, item.disabled)"
      @focus="focusIndex = index"
    >
      <span
        v-if="item.swatchColor"
        class="v4-ui-segmented__swatch"
        :style="{ backgroundColor: item.swatchColor }"
        aria-hidden="true"
      />
      <span class="v4-ui-segmented__label" :class="item.value === modelValue ? 'v4-ui-segmented__label--on' : undefined">
        {{ item.label }}
      </span>
      <span v-if="item.count !== undefined" class="v4-ui-segmented__count tabular-nums">{{ item.count }}</span>
      <UIcon
        v-if="item.value === modelValue"
        name="i-lucide-check"
        class="v4-ui-segmented__check size-3"
        aria-hidden="true"
      />
    </button>
  </div>
</template>