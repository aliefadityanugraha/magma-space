<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  src: {
    type: String,
    required: true,
  },
  poster: {
    type: String,
    required: true,
  },
  alt: {
    type: String,
    default: '',
  },
  active: {
    type: Boolean,
    default: true,
  },
  aspectClass: {
    type: String,
    default: 'aspect-[16/10]',
  },
  roundedClass: {
    type: String,
    default: 'rounded-2xl',
  },
  objectClass: {
    type: String,
    default: 'object-cover',
  },
})

const containerRef = ref(null)
const videoRef = ref(null)
const isVisible = ref(false)
const hasError = ref(false)
const prefersReducedMotion = ref(false)
const saveDataEnabled = ref(false)

let observer = null
let motionQuery = null

const shouldUseStaticPoster = computed(
  () => hasError.value || prefersReducedMotion.value || saveDataEnabled.value,
)

function syncPlayback() {
  const el = videoRef.value
  if (!el || shouldUseStaticPoster.value) return
  if (isVisible.value && props.active) {
    const p = el.play()
    if (p && typeof p.catch === 'function') {
      p.catch(() => {})
    }
  } else {
    el.pause()
  }
}

function handleVideoError() {
  hasError.value = true
}

function onMotionChange(e) {
  prefersReducedMotion.value = Boolean(e?.matches)
}

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    prefersReducedMotion.value = motionQuery.matches
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', onMotionChange)
    } else if (typeof motionQuery.addListener === 'function') {
      motionQuery.addListener(onMotionChange)
    }
  }

  if (typeof navigator !== 'undefined' && navigator.connection?.saveData === true) {
    saveDataEnabled.value = true
  }

  if (typeof IntersectionObserver !== 'undefined' && containerRef.value) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          isVisible.value = entry.isIntersecting
        }
      },
      { threshold: 0.25 },
    )
    observer.observe(containerRef.value)
  } else {
    isVisible.value = true
  }
})

watch(
  [isVisible, () => props.active, shouldUseStaticPoster],
  () => {
    syncPlayback()
  },
  { flush: 'post' },
)

watch(
  () => props.src,
  () => {
    hasError.value = false
    syncPlayback()
  },
)

onBeforeUnmount(() => {
  if (videoRef.value) {
    videoRef.value.pause()
  }
  if (observer) {
    observer.disconnect()
    observer = null
  }
  if (motionQuery) {
    if (typeof motionQuery.removeEventListener === 'function') {
      motionQuery.removeEventListener('change', onMotionChange)
    } else if (typeof motionQuery.removeListener === 'function') {
      motionQuery.removeListener(onMotionChange)
    }
    motionQuery = null
  }
})
</script>

<template>
  <div
    ref="containerRef"
    class="relative block w-full shrink-0 overflow-hidden bg-stone-100"
    :class="[aspectClass, roundedClass]"
  >
    <img
      v-if="shouldUseStaticPoster"
      :src="poster"
      :alt="alt"
      loading="lazy"
      decoding="async"
      class="block h-full w-full object-center"
      :class="objectClass"
    />
    <video
      v-else
      ref="videoRef"
      muted
      loop
      playsinline
      :preload="active ? 'metadata' : 'none'"
      :poster="poster"
      :aria-label="alt"
      class="block h-full w-full object-center"
      :class="objectClass"
      @error="handleVideoError"
    >
      <source :src="src" type="video/webm" />
    </video>
  </div>
</template>
