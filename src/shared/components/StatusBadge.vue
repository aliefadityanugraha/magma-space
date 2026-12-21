<script setup>
import { computed } from 'vue'

const props = defineProps({
  level: {
    type: String,
    default: 'Normal',
  },
})

const LEVEL_STYLES = {
  normal: {
    label: 'Level I · Normal',
    classes: 'bg-hazard-normal-bg text-hazard-normal-text border-hazard-normal/30',
  },
  waspada: {
    label: 'Level II · Waspada',
    classes: 'bg-hazard-waspada-bg text-hazard-waspada-text border-hazard-waspada/30',
  },
  siaga: {
    label: 'Level III · Siaga',
    classes: 'bg-hazard-siaga-bg text-hazard-siaga-text border-hazard-siaga/30',
  },
  awas: {
    label: 'Level IV · Awas',
    classes: 'bg-hazard-awas-bg text-hazard-awas-text border-hazard-awas/30',
  },
}

const badge = computed(() => {
  const key = String(props.level || 'normal')
    .trim()
    .toLowerCase()
  return LEVEL_STYLES[key] || LEVEL_STYLES.normal
})
</script>

<template>
  <span
    class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap"
    :class="badge.classes"
  >
    {{ badge.label }}
  </span>
</template>
