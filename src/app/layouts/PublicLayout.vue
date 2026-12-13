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
        ? 'h-screen h-[100dvh] flex flex-col overflow-hidden bg-[#F4F3EF] text-ink font-sans'
        : 'min-h-screen min-h-[100dvh] flex flex-col bg-paper text-ink font-sans'
    "
  >
    <AppNavbar />
    <main
      :class="
        route.meta?.fullWidth
          ? 'w-full flex-1 min-h-0 flex flex-col'
          : 'mx-auto w-full max-w-6xl px-4 py-6 flex-1'
      "
    >
      <slot />
    </main>
    <InformationModals />
  </div>
</template>
