<script setup>
defineProps({
  level: {
    type: String,
    default: '',
  },
})
</script>

<template>
  <span v-if="level" class="status-badge">{{ level }}</span>
</template>
