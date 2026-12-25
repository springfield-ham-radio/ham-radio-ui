<script setup lang="ts">
import MapLayerShapeIcon from '~/components/MapLayerShapeIcon.vue';
import type { MapInspectorAction, MapInspectorModel } from '~/utils/map-inspector';

defineProps<{
  model: MapInspectorModel | undefined;
}>();

const emit = defineEmits<{
  close: [];
  action: [action: MapInspectorAction];
}>();

const titleId = useId();
</script>

<template>
  <section
    v-if="model"
    class="v4-map-inspector v4-map-surface"
    role="dialog"
    aria-modal="false"
    :aria-labelledby="titleId"
    data-test="map-inspector"
  >
    <button type="button" class="v4-map-inspector__close" aria-label="Close details" @click="emit('close')">
      <UIcon name="i-lucide-x" class="size-4" />
    </button>

    <p class="v4-map-inspector__kicker">
      <MapLayerShapeIcon :shape="model.shape" :size="12" />
      <span>{{ model.kicker }}</span>
    </p>
    <h2 :id="titleId" class="v4-map-inspector__title">
      {{ model.title }}
    </h2>
    <p v-if="model.subtitle" class="v4-map-inspector__subtitle">
      {{ model.subtitle }}
    </p>

    <dl v-if="model.rows.length > 0" class="v4-map-inspector__rows">
      <template v-for="row in model.rows" :key="row.label">
        <dt>{{ row.label }}</dt>
        <dd>{{ row.value }}</dd>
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
  </section>
</template>
