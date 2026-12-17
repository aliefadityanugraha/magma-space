<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** Azimuth kamera dari OrbitControls (`controls.getAzimuthalAngle()`, radian). */
  azimuthRad: {
    type: Number,
    default: 0,
  },
  size: {
    type: String,
    default: 'md', // 'sm' | 'md'
  },
})

const emit = defineEmits(['reset-north'])

const dialRotationDeg = computed(() => {
  const rad = Number(props.azimuthRad)
  if (!Number.isFinite(rad)) return 0
  return (rad * 180) / Math.PI
})

const counterRotationDeg = computed(() => -dialRotationDeg.value)

const sizeClass = computed(() => (props.size === 'sm' ? 'h-11 w-11' : 'h-11 w-11 md:h-12 md:w-12'))
</script>

<template>
  <button
    type="button"
    :class="[
      sizeClass,
      'ps-btn-tip ps-btn-tip--top group relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200/95 bg-white/95 text-slate-800 shadow-lg backdrop-blur-md transition hover:border-[#0F6E56] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56] active:scale-95',
    ]"
    aria-label="Hadapkan kamera ke arah Utara"
    data-tip="Hadapkan ke Utara"
    @click="emit('reset-north')"
  >
    <svg viewBox="0 0 48 48" class="h-full w-full p-1" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="none" stroke="#E2E8F0" stroke-width="1" />
      <g :style="{ transform: `rotate(${dialRotationDeg}deg)`, transformOrigin: '24px 24px' }">
        <!-- Jarum Utara (Merah) & Selatan (Abu) -->
        <polygon points="24,10 19.6,24 24,21.5 28.4,24" fill="#B42318" />
        <polygon points="24,38 19.6,24 24,26.5 28.4,24" fill="#94A3B8" />
        <circle cx="24" cy="24" r="2.1" fill="#FFFFFF" stroke="#475569" stroke-width="1" />

        <!-- Label U / T / S / B yang tetap tegak dibaca -->
        <text
          x="24"
          y="7.8"
          text-anchor="middle"
          font-size="6.8"
          font-weight="800"
          fill="#B42318"
          font-family="'Plus Jakarta Sans', sans-serif"
          :style="{ transform: `rotate(${counterRotationDeg}deg)`, transformOrigin: '24px 5.6px' }"
        >
          U
        </text>
        <text
          x="41.4"
          y="26.2"
          text-anchor="middle"
          font-size="6.2"
          font-weight="700"
          fill="#475569"
          font-family="'Plus Jakarta Sans', sans-serif"
          :style="{ transform: `rotate(${counterRotationDeg}deg)`, transformOrigin: '41.4px 24px' }"
        >
          T
        </text>
        <text
          x="24"
          y="44.2"
          text-anchor="middle"
          font-size="6.2"
          font-weight="700"
          fill="#475569"
          font-family="'Plus Jakarta Sans', sans-serif"
          :style="{ transform: `rotate(${counterRotationDeg}deg)`, transformOrigin: '24px 42px' }"
        >
          S
        </text>
        <text
          x="6.6"
          y="26.2"
          text-anchor="middle"
          font-size="6.2"
          font-weight="700"
          fill="#475569"
          font-family="'Plus Jakarta Sans', sans-serif"
          :style="{ transform: `rotate(${counterRotationDeg}deg)`, transformOrigin: '6.6px 24px' }"
        >
          B
        </text>
      </g>
    </svg>
  </button>
</template>
