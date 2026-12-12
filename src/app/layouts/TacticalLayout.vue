<script setup>
import { useRoute } from 'vue-router'
import AppNavbar from '@/shared/components/AppNavbar.vue'
import InformationModals from '@/features/information/components/InformationModals.vue'

const route = useRoute()
</script>

<template>
  <div
    :class="
      route.meta?.fullWidth
        ? 'h-screen flex flex-col overflow-hidden bg-slate-950 text-slate-100 font-sans'
        : 'min-h-screen flex flex-col bg-slate-950 text-slate-100 font-sans'
    "
  >
    <AppNavbar />
    <main
      :class="
        route.meta?.fullWidth
          ? 'w-full flex-1 min-h-0 flex flex-col'
          : 'mx-auto w-full max-w-7xl px-4 py-6 flex-1'
      "
    >
      <slot />
    </main>
    <InformationModals />
  </div>
</template>
