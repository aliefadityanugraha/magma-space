import { ref, onMounted, onUnmounted, onBeforeUnmount, watch } from 'vue'
export function useIntersectionObserver() {
  const revealed = ref(false)

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          revealed.value = true
          observer.unobserve(entry.target)
        }
      })
    },
    {
      threshold: 0.15,
    },
  )

  function observe(element) {
    if (element) {
      observer.observe(element)
    }
  }

  return { revealed, observe }
}
