<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'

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
  maxHeight: {
    type: String,
    default: 'calc(100dvh - 108px - 64px - env(safe-area-inset-bottom, 0px))',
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

const emit = defineEmits(['update:modelValue', 'height-change', 'drag-state'])

const isDragging = ref(false)
const dragHeightPx = ref(null)
let startY = 0
let startHeight = 0
let movedPx = 0
const sheetEl = ref(null)
const targetProbeEl = ref(null)
let dragRafId = 0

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
  emit('drag-state', true)
  e.currentTarget?.setPointerCapture?.(e.pointerId)
}

function onPointerMove(e) {
  if (!isDragging.value) return
  const deltaY = startY - e.clientY
  movedPx = Math.max(movedPx, Math.abs(deltaY))
  const maxH = Math.max(240, window.innerHeight - 96)
  dragHeightPx.value = Math.min(maxH, Math.max(108, Math.round(startHeight + deltaY)))
  if (!dragRafId) {
    dragRafId = window.requestAnimationFrame(() => {
      dragRafId = 0
      if (isDragging.value && dragHeightPx.value !== null) {
        emit('height-change', dragHeightPx.value)
      }
    })
  }
}

function onPointerUp(e) {
  if (!isDragging.value) return
  const deltaY = startY - e.clientY
  if (dragRafId) {
    window.cancelAnimationFrame(dragRafId)
    dragRafId = 0
  }
  isDragging.value = false
  emit('drag-state', false)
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
  else if (ratio > 0.56) emit('update:modelValue', 'full')
  else emit('update:modelValue', 'half')
  nextTick(() => emitTargetHeight())
}

let heightObserver = null
let heightEmitTimer = 0

function emitTargetHeight() {
  if (isDragging.value || !sheetEl.value) return
  const h =
    targetProbeEl.value?.getBoundingClientRect().height ||
    sheetEl.value.getBoundingClientRect().height
  emit('height-change', Math.round(h))
}

function emitSettledHeight(immediate = false) {
  if (isDragging.value || !sheetEl.value) return
  window.clearTimeout(heightEmitTimer)
  const send = () => {
    if (isDragging.value || !sheetEl.value) return
    emitTargetHeight()
  }
  if (immediate) send()
  else heightEmitTimer = window.setTimeout(send, 40)
}

watch(
  () => [
    props.modelValue,
    props.compactHeight,
    props.halfHeight,
    props.fullHeight,
    props.maxHeight,
  ],
  () => {
    nextTick(() => emitTargetHeight())
  },
)

onMounted(() => {
  if (!sheetEl.value) return
  nextTick(() => emitTargetHeight())
  if (typeof ResizeObserver !== 'undefined') {
    heightObserver = new ResizeObserver(() => {
      if (!isDragging.value) emitSettledHeight(false)
    })
    heightObserver.observe(sheetEl.value)
  }
})

onBeforeUnmount(() => {
  window.clearTimeout(heightEmitTimer)
  if (dragRafId) {
    window.cancelAnimationFrame(dragRafId)
    dragRafId = 0
  }
  heightObserver?.disconnect()
  heightObserver = null
  emit('drag-state', false)
  emit('height-change', 0)
})
</script>

<template>
  <section
    ref="sheetEl"
    role="region"
    :aria-label="ariaLabel"
    :class="[
      'fixed inset-x-0 bg-white border-t border-x border-hairline rounded-t-[20px] rounded-b-none shadow-float flex flex-col overflow-hidden text-ink',
      zIndexClass,
      isDragging ? '' : 'ps-sheet-transition',
    ]"
    :style="{
      bottom: bottomOffset,
      height: resolvedHeight,
      maxHeight: maxHeight,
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
    <div
      ref="targetProbeEl"
      aria-hidden="true"
      class="pointer-events-none fixed left-0 top-0 -z-10 w-0 opacity-0"
      :style="{ height: resolvedHeight, maxHeight: maxHeight }"
    />
  </section>
</template>

<style scoped>
.ps-sheet-transition {
  transition:
    height 220ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 220ms ease;
}

@media (prefers-reduced-motion: reduce) {
  .ps-sheet-transition {
    transition: none;
  }
}
</style>
