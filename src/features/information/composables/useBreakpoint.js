import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

/**
 * Mobile-first responsive breakpoint composable for Peta Siaga:
 * - < 768px: mobile (HP)
 * - 768px – 1023px: tablet-portrait
 * - 1024px – 1439px: tablet-landscape (tablet lanskap / laptop)
 * - >= 1440px: desktop
 */
export function useBreakpoint() {
  const getInitialWidth = () => (typeof window !== 'undefined' ? window.innerWidth : 1280)
  const viewportWidth = ref(getInitialWidth())

  const mqlTabletPortrait = ref(false)
  const mqlTabletLandscape = ref(false)
  const mqlDesktop = ref(false)

  let mq768 = null
  let mq1024 = null
  let mq1440 = null

  function sync() {
    if (typeof window === 'undefined') return
    viewportWidth.value = window.innerWidth
    mqlTabletPortrait.value = Boolean(mq768?.matches)
    mqlTabletLandscape.value = Boolean(mq1024?.matches)
    mqlDesktop.value = Boolean(mq1440?.matches)
  }

  onMounted(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    mq768 = window.matchMedia('(min-width: 768px)')
    mq1024 = window.matchMedia('(min-width: 1024px)')
    mq1440 = window.matchMedia('(min-width: 1440px)')
    sync()
    mq768.addEventListener?.('change', sync)
    mq1024.addEventListener?.('change', sync)
    mq1440.addEventListener?.('change', sync)
    window.addEventListener('resize', sync, { passive: true })
  })

  onBeforeUnmount(() => {
    mq768?.removeEventListener?.('change', sync)
    mq1024?.removeEventListener?.('change', sync)
    mq1440?.removeEventListener?.('change', sync)
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', sync)
    }
  })

  const isMobile = computed(() => !mqlTabletPortrait.value)
  const isTabletPortrait = computed(() => mqlTabletPortrait.value && !mqlTabletLandscape.value)
  const isTabletLandscape = computed(() => mqlTabletLandscape.value && !mqlDesktop.value)
  const isDesktop = computed(() => mqlDesktop.value)
  const isCompactViewport = computed(() => !mqlTabletLandscape.value) // < 1024px
  const isWideViewport = computed(() => mqlTabletLandscape.value) // >= 1024px

  const breakpoint = computed(() => {
    if (isDesktop.value) return 'desktop'
    if (isTabletLandscape.value) return 'tablet-landscape'
    if (isTabletPortrait.value) return 'tablet-portrait'
    return 'mobile'
  })

  return {
    viewportWidth,
    breakpoint,
    isMobile,
    isTabletPortrait,
    isTabletLandscape,
    isDesktop,
    isCompactViewport,
    isWideViewport,
  }
}
