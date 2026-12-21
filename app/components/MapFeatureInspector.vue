<script setup lang="ts">
import type { MapInspectorAction, MapInspectorModel } from '~/utils/map-inspector';
import MapLayerShapeIcon from '~/components/MapLayerShapeIcon.vue';

defineProps<{
  model: MapInspectorModel | undefined;
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
  action: [action: MapInspectorAction];
}>();
</script>

<template>
  <div
    v-if="open && model"
    class="v4-map-inspector pointer-events-auto absolute bottom-3 start-3 z-[11] max-h-[min(55vh,24rem)] w-[min(100%-5rem,22rem)] overflow-y-auto"
    role="dialog"
    aria-modal="false"
    :aria-labelledby="'map-inspector-title'"
  >
    <button
      type="button"
      class="v4-map-inspector__close"
      aria-label="Close inspector"
      @click="emit('close')"
    >
      <UIcon name="i-lucide-x" class="size-4" />
    </button>

    <p class="v4-map-inspector__kicker">
      <MapLayerShapeIcon :shape="model.shape" :size="12" class="inline-block align-middle" />
      <span class="ms-1.5">{{ model.kicker.replace(/^◆\s*/, '') }}</span>
    </p>
    <h2 id="map-inspector-title" class="v4-map-inspector__title">
      {{ model.title }}
    </h2>
    <p v-if="model.subtitle" class="v4-map-inspector__subtitle">
      {{ model.subtitle }}
    </p>

    <dl v-if="model.rows.length > 0" class="v4-map-inspector__rows">
      <template v-for="row in model.rows" :key="row.label">
        <dt>{{ row.label }}</dt>
        <dd class="tabular-nums">{{ row.value }}</dd>
      </template>
    </dl>

    <div v-if="model.actions.length > 0" class="v4-map-inspector__actions">
      <UButton
        v-for="action in model.actions"
        :key="action.id"
        :color="action.primary ? 'primary' : 'neutral'"
        :variant="action.primary ? 'solid' : 'outline'"
        size="sm"
        :icon="action.icon"
        :label="action.label"
        @click="emit('action', action)"
      />
    </div>
  </div>
</template>