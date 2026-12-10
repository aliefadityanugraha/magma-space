import { ref } from 'vue'
import { defineStore } from 'pinia'

export const useEducationStore = defineStore('education', () => {
  const mitigationGuides = ref([])
  const scenarios = ref([])
  const emergencyBagItems = ref([])

  return {
    mitigationGuides,
    scenarios,
    emergencyBagItems,
  }
})
