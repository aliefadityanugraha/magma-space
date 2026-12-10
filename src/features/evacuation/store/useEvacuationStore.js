import { ref } from 'vue'
import { defineStore } from 'pinia'

export const useEvacuationStore = defineStore('evacuation', () => {
  const evacuationRoutes = ref([])
  const logisticsMissions = ref([])
  const isolatedAreas = ref([])

  return {
    evacuationRoutes,
    logisticsMissions,
    isolatedAreas,
  }
})
