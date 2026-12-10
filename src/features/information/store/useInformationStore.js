import { ref } from 'vue'
import { defineStore } from 'pinia'

export const useInformationStore = defineStore('information', () => {
  const feeds = ref([])
  const selectedHazardType = ref('')
  const isLoading = ref(false)
  const error = ref(null)

  return {
    feeds,
    selectedHazardType,
    isLoading,
    error,
  }
})
