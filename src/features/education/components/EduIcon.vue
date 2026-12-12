<script setup>
defineProps({
  name: {
    type: String,
    required: true,
  },
  filled: {
    type: Boolean,
    default: false,
  },
})
</script>

<template>
  <span
    class="material-symbols-rounded inline-flex shrink-0 select-none items-center justify-center leading-none"
    :style="{ fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 500, 'GRAD' 0, 'opsz' 20` }"
    aria-hidden="true"
  >
    {{ name }}
  </span>
</template>
