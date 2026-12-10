<script setup>
import AppNavbar from '@/shared/components/AppNavbar.vue'
</script>

<template>
  <div class="tactical-layout">
    <AppNavbar />
    <main>
      <slot />
    </main>
  </div>
</template>
