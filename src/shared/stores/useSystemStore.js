import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

export const useSystemStore = defineStore('system', () => {
  const userMode = ref('public') // 'public' | 'tactical'
  const activeRegion = ref('')
  const activeHazardType = ref('')

  const isTacticalMode = computed(() => userMode.value === 'tactical')

  function setUserMode(mode) {
    userMode.value = mode === 'tactical' ? 'tactical' : 'public'
  }

  function toggleUserMode() {
    userMode.value = isTacticalMode.value ? 'public' : 'tactical'
  }

  function setActiveRegion(region) {
    activeRegion.value = typeof region === 'string' ? region : ''
  }

  function setActiveHazardType(hazardType) {
    activeHazardType.value = typeof hazardType === 'string' ? hazardType : ''
  }

  return {
    userMode,
    activeRegion,
    activeHazardType,
    isTacticalMode,
    setUserMode,
    toggleUserMode,
    setActiveRegion,
    setActiveHazardType,
  }
})
