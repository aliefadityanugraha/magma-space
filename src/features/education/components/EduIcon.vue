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
    class="ms-icon inline-flex h-[1em] w-[1em] shrink-0 select-none items-center justify-center overflow-hidden leading-none"
    :style="{ fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 500, 'GRAD' 0, 'opsz' 20` }"
    aria-hidden="true"
  >
    {{ name }}
  </span>
</template>
