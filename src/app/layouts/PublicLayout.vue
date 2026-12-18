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
        ? 'flex h-screen h-[100dvh] flex-col overflow-hidden bg-stone-50 font-sans text-zinc-900'
        : 'flex min-h-screen min-h-[100dvh] flex-col bg-stone-50 font-sans text-zinc-900'
    "
  >
    <AppNavbar />
    <main
      :class="
        route.meta?.fullWidth
          ? 'flex min-h-0 w-full flex-1 flex-col'
          : route.name === 'home' || route.name === 'about'
            ? 'w-full flex-1'
            : 'mx-auto w-full max-w-7xl flex-1 px-4 pt-[84px] pb-6 sm:px-6'
      "
    >
      <slot />
    </main>
    <InformationModals />
  </div>
</template>
