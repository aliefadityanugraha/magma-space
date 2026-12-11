<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useInformationStore } from '../store/useInformationStore'

const store = useInformationStore()

const tickerIdx = ref(0)
const tickerPaused = ref(false)
const tickerMode = ref('jauh') // 'jauh' | 'dekat'
const tickerHover = ref(false)
let tickerTimer = null

const tickerItems = computed(() => {
  const items = store.volcanoes
    .filter((v) => v.ga_status >= 3)
    .map((v) => ({
      code: v.ga_code,
      badge: v.ga_status === 4 ? 'AWAS · L4' : 'SIAGA · L3',
      name: `Gunung ${v.ga_nama_gapi}`,
      rest: ` · ${v.ga_prov_gapi} · radius resmi ${v.radiusKm} km · ${v.distanceFromUser}`,
    }))

  store.watchedAreas.forEach((wId) => {
    const a = store.areas.find((x) => x.id === wId)
    if (a) {
      items.push({
        code: a.volCode,
        badge: 'PANTAUAN',
        name: a.name,
        rest: ` (${a.regency}) · ${a.krb} · ${a.groundMove}`,
      })
    }
  })
  return items
})

const activeTickerItem = computed(() => {
  const items = tickerItems.value
  if (!items.length) return null
  const idx = tickerIdx.value >= items.length ? 0 : tickerIdx.value
  return items[idx]
})

function nextTicker() {
  const len = tickerItems.value.length
  if (len) tickerIdx.value = (tickerIdx.value + 1) % len
}

function prevTicker() {
  const len = tickerItems.value.length
  if (len) tickerIdx.value = (tickerIdx.value - 1 + len) % len
}

function handleTickerClick() {
  const targetCode =
    tickerMode.value === 'dekat' ? 'SMR' : activeTickerItem.value?.code || 'SMR'
  store.selectVolcano(targetCode, true)
}

onMounted(() => {
  tickerTimer = setInterval(() => {
    if (
      !tickerPaused.value &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      tickerMode.value === 'jauh' &&
      !tickerHover.value
    ) {
      nextTicker()
    }
  }, 7000)
})

onBeforeUnmount(() => {
  if (tickerTimer) {
    clearInterval(tickerTimer)
    tickerTimer = null
  }
})
</script>

<template>
  <!-- Calm Status Ticker (Compact 1-Line Strip) -->
  <div
    :class="
      tickerMode === 'dekat'
        ? 'shrink-0 z-30 bg-lvl3/15 border-b border-lvl3/25 text-lvl3 transition-colors'
        : 'shrink-0 z-30 bg-lvl3/[0.08] border-b border-lvl3/15 text-lvl3 transition-colors'
    "
    @mouseenter="tickerHover = true"
    @mouseleave="tickerHover = false"
  >
    <div class="px-3.5 sm:px-5 py-1.5 flex items-center justify-between gap-2.5 text-xs">
      <button
        type="button"
        class="flex-1 min-w-0 text-left flex items-center gap-2 hover:underline decoration-lvl3/50 underline-offset-2 focus:outline-none overflow-hidden cursor-pointer"
        title="Klik untuk melihat gunung api ini di peta"
        @click="handleTickerClick"
      >
        <span
          class="inline-flex items-center px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-lvl3 text-white shrink-0"
        >
          {{ tickerMode === 'dekat' ? 'SIAGA · DEKAT' : activeTickerItem?.badge || 'SIAGA · L3' }}
        </span>
        <span v-if="tickerMode === 'dekat'" class="font-medium text-ink truncate">
          <strong>12 km dari G. {{ store.volcanoes[0]?.ga_nama_gapi }}</strong>
          ({{ store.volcanoes[0]?.levelName }}) · Radius {{ store.volcanoes[0]?.radiusKm }} km ·
          <strong>Di luar radius</strong>
        </span>
        <span v-else-if="activeTickerItem" class="font-medium text-ink truncate">
          <strong>{{ activeTickerItem.name }}</strong>{{ activeTickerItem.rest }}
        </span>
      </button>

      <div class="flex items-center gap-1.5 shrink-0">
        <div
          class="inline-flex items-center bg-white/95 border border-lvl3/20 rounded-lg p-0.5 text-[10px] font-semibold"
        >
          <button
            type="button"
            :class="
              tickerMode === 'jauh'
                ? 'px-2 py-0.5 rounded-md bg-lvl3 text-white transition-colors cursor-pointer'
                : 'px-2 py-0.5 rounded-md text-lvl3 hover:bg-lvl3/10 transition-colors cursor-pointer'
            "
            @click="tickerMode = 'jauh'"
          >
            Nasional
          </button>
          <button
            type="button"
            :class="
              tickerMode === 'dekat'
                ? 'px-2 py-0.5 rounded-md bg-lvl3 text-white transition-colors cursor-pointer'
                : 'px-2 py-0.5 rounded-md text-lvl3 hover:bg-lvl3/10 transition-colors cursor-pointer'
            "
            @click="tickerMode = 'dekat'"
          >
            Sekitar (≤50 km)
          </button>
        </div>

        <div v-if="tickerMode === 'jauh'" class="flex items-center gap-1">
          <span class="font-mono tabular-nums text-[10px] text-lvl3 font-semibold px-0.5">
            {{ (tickerIdx % Math.max(1, tickerItems.length)) + 1 }}/{{ tickerItems.length }}
          </span>
          <button
            type="button"
            aria-label="Sebelumnya"
            class="w-6 h-6 rounded-md bg-white border border-lvl3/20 hover:bg-lvl3/10 text-lvl3 flex items-center justify-center cursor-pointer"
            @click="prevTicker"
          >
            <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Berikutnya"
            class="w-6 h-6 rounded-md bg-white border border-lvl3/20 hover:bg-lvl3/10 text-lvl3 flex items-center justify-center cursor-pointer"
            @click="nextTicker"
          >
            <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
          <button
            type="button"
            class="h-6 px-2 rounded-md bg-white border border-lvl3/20 text-[10px] font-semibold hover:bg-lvl3/10 text-lvl3 cursor-pointer"
            @click="tickerPaused = !tickerPaused"
          >
            {{ tickerPaused ? 'Lanjut' : 'Jeda' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
