<script setup>
import { computed } from 'vue'
import PublicLayout from '@/app/layouts/PublicLayout.vue'
import TacticalLayout from '@/app/layouts/TacticalLayout.vue'
import PwaStatusHud from '@/shared/components/PwaStatusHud.vue'
import { useSystemStore } from '@/shared/stores/useSystemStore'

const systemStore = useSystemStore()

const activeLayout = computed(() =>
  systemStore.isTacticalMode ? TacticalLayout : PublicLayout,
)
</script>

<template>
  <div class="flex min-h-screen w-full flex-col">
    <component :is="activeLayout">
      <RouterView />
    </component>
    <PwaStatusHud />
  </div>
</template>
