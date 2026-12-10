<script setup>
import AppNavbar from '@/shared/components/AppNavbar.vue'
</script>

<template>
  <div class="public-layout">
    <AppNavbar />
    <main>
      <slot />
    </main>
  </div>
</template>
