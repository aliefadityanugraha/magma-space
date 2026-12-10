<script setup>
import AppNavbar from '@/shared/components/AppNavbar.vue'
</script>

<template>
  <div class="min-h-screen bg-slate-950 text-slate-100">
    <AppNavbar />
    <main class="mx-auto max-w-7xl px-4 py-6">
      <slot />
    </main>
  </div>
</template>
