<script setup>
import { ref, computed } from 'vue'

const props = defineProps({
  modelValue: {
    type: String,
    default: 'half', // 'compact' | 'half' | 'full'
    validator: (v) => ['compact', 'half', 'full'].includes(v),
  },
  ariaLabel: {
    type: String,
    default: 'Panel informasi bawah',
  },
  bottomOffset: {
    type: String,
    default: 'calc(56px + env(safe-area-inset-bottom, 0px))',
  },
  compactHeight: {
    type: String,
    default: '132px',
  },
  halfHeight: {
    type: String,
    default: '48dvh',
  },
  fullHeight: {
    type: String,
    default: 'calc(100dvh - 96px - 56px - env(safe-area-inset-bottom, 0px))',
  },
  zIndexClass: {
    type: String,
    default: 'z-30',
  },
  showHandle: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits(['update:modelValue'])

const isDragging = ref(false)
const dragHeightPx = ref(null)
let startY = 0
let startHeight = 0
let movedPx = 0
const sheetEl = ref(null)

const SNAP_ORDER = ['compact', 'half', 'full']

const resolvedHeight = computed(() => {
  if (isDragging.value && dragHeightPx.value !== null) {
    return `${dragHeightPx.value}px`
  }
  if (props.modelValue === 'compact') return props.compactHeight
  if (props.modelValue === 'full') return props.fullHeight
  return props.halfHeight
})

const handleHint = computed(() => {
  if (props.modelValue === 'compact') return 'Tarik atau ketuk untuk membuka'
  if (props.modelValue === 'half') return 'Tarik ke atas untuk layar penuh'
  return 'Ketuk untuk ringkas'
})

function cycleSnap() {
  const idx = SNAP_ORDER.indexOf(props.modelValue)
  const next = SNAP_ORDER[(idx + 1) % SNAP_ORDER.length]
  emit('update:modelValue', next)
}

function onHandleKeyDown(e) {
  const idx = SNAP_ORDER.indexOf(props.modelValue)
  if (e.key === 'ArrowUp' && idx < SNAP_ORDER.length - 1) {
    e.preventDefault()
    emit('update:modelValue', SNAP_ORDER[idx + 1])
  } else if (e.key === 'ArrowDown' && idx > 0) {
    e.preventDefault()
    emit('update:modelValue', SNAP_ORDER[idx - 1])
  }
}

function onPointerDown(e) {
  if (!sheetEl.value) return
  startY = e.clientY
  startHeight = sheetEl.value.getBoundingClientRect().height
  movedPx = 0
  isDragging.value = true
  dragHeightPx.value = startHeight
  e.currentTarget?.setPointerCapture?.(e.pointerId)
}

function onPointerMove(e) {
  if (!isDragging.value) return
  const deltaY = startY - e.clientY
  movedPx = Math.max(movedPx, Math.abs(deltaY))
  const maxH = Math.max(240, window.innerHeight - 96)
  dragHeightPx.value = Math.min(maxH, Math.max(108, Math.round(startHeight + deltaY)))
}

function onPointerUp(e) {
  if (!isDragging.value) return
  const deltaY = startY - e.clientY
  isDragging.value = false
  const finalHeight = dragHeightPx.value ?? startHeight
  dragHeightPx.value = null

  if (movedPx < 10) {
    cycleSnap()
    return
  }

  const vh = window.innerHeight || 720
  const idx = SNAP_ORDER.indexOf(props.modelValue)
  if (deltaY > 44 && idx < SNAP_ORDER.length - 1) {
    emit('update:modelValue', SNAP_ORDER[idx + 1])
    return
  }
  if (deltaY < -44 && idx > 0) {
    emit('update:modelValue', SNAP_ORDER[idx - 1])
    return
  }

  const ratio = finalHeight / vh
  if (ratio < 0.28) emit('update:modelValue', 'compact')
  else if (ratio > 0.65) emit('update:modelValue', 'full')
  else emit('update:modelValue', 'half')
}
</script>

<template>
  <section
    ref="sheetEl"
    role="region"
    :aria-label="ariaLabel"
    :class="[
      'fixed inset-x-0 bg-white border-t border-x border-hairline rounded-t-[18px] shadow-float flex flex-col overflow-hidden text-ink',
      zIndexClass,
      isDragging ? '' : 'ps-sheet-transition',
    ]"
    :style="{
      bottom: bottomOffset,
      height: resolvedHeight,
      maxHeight: 'calc(100dvh - 84px)',
    }"
  >
    <!-- Draggable & Tappable Handle (>= 44px Touch Target) -->
    <button
      v-if="showHandle"
      type="button"
      :aria-label="handleHint"
      class="w-full min-h-[44px] flex flex-col items-center justify-center gap-1 bg-white shrink-0 cursor-grab active:cursor-grabbing touch-none select-none"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @keydown="onHandleKeyDown"
    >
      <span class="w-10 h-1 rounded-full bg-[#D0CEC5]" aria-hidden="true"></span>
      <span class="sr-only">{{ handleHint }}</span>
    </button>

    <slot name="header"></slot>

    <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
      <slot></slot>
    </div>

    <slot name="footer"></slot>
  </section>
</template>

<style scoped>
.ps-sheet-transition {
  transition: height 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms ease;
}

@media (prefers-reduced-motion: reduce) {
  .ps-sheet-transition {
    transition: none;
  }
}
</style>
