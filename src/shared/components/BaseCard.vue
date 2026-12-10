<script setup>
defineProps({
  title: {
    type: String,
    default: '',
  },
})
</script>

<template>
  <section class="base-card">
    <h3 v-if="title">{{ title }}</h3>
    <slot />
  </section>
</template>
