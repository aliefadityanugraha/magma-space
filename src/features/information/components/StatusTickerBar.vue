<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useInformationStore } from '../store/useInformationStore'
import { haversineKm } from '../utils/geoHelpers'

const store = useInformationStore()

const tickerIdx = ref(0)
const tickerPaused = ref(false)
const tickerMode = ref('jauh') // 'jauh' (Nasional) | 'dekat' (Sekitar <= 50 km)
const tickerHover = ref(false)
const showFilterPopover = ref(false)
let tickerTimer = null

const userCoords = computed(() => {
  const a = store.selectedArea
  if (a && Number.isFinite(a.lat) && Number.isFinite(a.lng)) {
    return { lat: a.lat, lng: a.lng, label: a.name }
  }
  return null
})

function formatVolcanoDistance(v) {
  if (userCoords.value && Number.isFinite(v.ga_lat_gapi) && Number.isFinite(v.ga_lon_gapi)) {
    const km = Math.round(
      haversineKm(userCoords.value.lat, userCoords.value.lng, v.ga_lat_gapi, v.ga_lon_gapi),
    )
    return `± ${km} km`
  }
  return ''
}

const tickerItems = computed(() => {
  const activeVols = store.volcanoes.filter((v) => v.ga_status >= 3)
  const list = activeVols.map((v) => {
    const dist = formatVolcanoDistance(v)
    const parts = [v.ga_prov_gapi || '', v.radiusKm ? `Radius ${v.radiusKm} km` : '', dist].filter(
      Boolean,
    )
    return {
      code: v.ga_code,
      status: v.ga_status,
      badge: v.ga_status === 4 ? 'AWAS · L4' : 'SIAGA · L3',
      name: `G. ${v.ga_nama_gapi}`,
      rest: parts.length ? ` · ${parts.join(' · ')}` : '',
    }
  })

  if (tickerMode.value === 'dekat' && userCoords.value) {
    const nearby = store.volcanoes
      .filter((v) => Number.isFinite(v.ga_lat_gapi) && Number.isFinite(v.ga_lon_gapi))
      .map((v) => ({
        v,
        km: haversineKm(userCoords.value.lat, userCoords.value.lng, v.ga_lat_gapi, v.ga_lon_gapi),
      }))
      .filter((x) => x.km <= 50)
      .sort((a, b) => a.km - b.km)

    if (nearby.length) {
      return nearby.map(({ v, km }) => {
        const levelWord = ['NORMAL', 'WASPADA', 'SIAGA', 'AWAS'][v.ga_status - 1] || 'NORMAL'
        const parts = [
          v.ga_prov_gapi || '',
          v.radiusKm ? `Radius ${v.radiusKm} km` : '',
          `± ${Math.round(km)} km`,
        ].filter(Boolean)
        return {
          code: v.ga_code,
          status: v.ga_status,
          badge: `${levelWord} · L${v.ga_status}`,
          name: `G. ${v.ga_nama_gapi}`,
          rest: parts.length ? ` · ${parts.join(' · ')}` : '',
        }
      })
    }
    return [
      {
        code: null,
        status: 1,
        badge: 'SEKITAR',
        name: 'Tidak ada gunung api dalam 50 km',
        rest: ' · Ganti ke Nasional',
      },
    ]
  }

  return list
})

const activeTickerItem = computed(() => {
  const items = tickerItems.value
  if (!items.length) return null
  const idx = tickerIdx.value >= items.length ? 0 : tickerIdx.value
  return items[idx]
})

const statusTextClass = computed(() => {
  const st = activeTickerItem.value?.status
  if (st === 4) return 'text-lvl4'
  if (st === 3) return 'text-lvl3'
  if (st === 2) return 'text-lvl2'
  return 'text-lvl1'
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
  const code = activeTickerItem.value?.code
  if (code) store.selectVolcano(code, true)
}

function setMode(mode) {
  tickerMode.value = mode
  tickerIdx.value = 0
  showFilterPopover.value = false
  if (mode === 'dekat' && !userCoords.value) {
    store.locateMyGpsInDesaTab()
  }
}

onMounted(() => {
  tickerTimer = setInterval(() => {
    if (
      !tickerPaused.value &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      !tickerHover.value &&
      tickerItems.value.length > 1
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
  <!-- Status Ticker Bar: Fixed 32px Single-Line Strip -->
  <div
    class="relative w-full min-w-0 min-h-[34px] shrink-0 z-30 bg-[#F7EFE6] border-b border-[#E7D8C9] text-ink"
    @mouseenter="tickerHover = true"
    @mouseleave="tickerHover = false"
  >
    <div
      class="w-full min-w-0 min-h-[34px] px-3 sm:px-4 md:px-5 py-1 flex items-center justify-between gap-2 text-[12.5px] sm:text-[13px]"
    >
      <button
        type="button"
        class="flex-1 min-w-0 min-h-8 text-left flex items-center gap-2 hover:underline decoration-lvl3/50 underline-offset-2 focus-visible:outline-2 focus-visible:outline-basalt rounded overflow-hidden cursor-pointer"
        aria-label="Klik untuk membuka detail gunung api ini"
        @click="handleTickerClick"
      >
        <span :class="['font-bold shrink-0 text-[12px] tracking-tight', statusTextClass]">
          {{ activeTickerItem?.badge || 'SIAGA III' }}
        </span>
        <span v-if="activeTickerItem" class="min-w-0 flex-1 truncate text-ink">
          <strong class="font-semibold">{{ activeTickerItem.name }}</strong><span
            class="text-slatex"
            >{{ activeTickerItem.rest }}</span
          >
        </span>
      </button>

      <div class="flex items-center gap-1 shrink-0">
        <!-- Scope Filter Icon Button (Nasional / Sekitar Saya) -->
        <div class="relative">
          <button
            type="button"
            aria-label="Filter cakupan pita notifikasi (Nasional atau Sekitar Saya)"
            :data-tip="
              tickerMode === 'dekat'
                ? 'Cakupan aktif: Sekitar Saya (≤50 km)'
                : 'Cakupan aktif: Nasional'
            "
            class="ps-btn-tip ps-btn-tip--bottom-right min-h-8 min-w-8 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
            :class="
              tickerMode === 'dekat'
                ? 'bg-basalt text-zinc-900'
                : 'bg-white/90 border border-[#E2D2C2] text-slatex hover:text-ink'
            "
            @click="showFilterPopover = !showFilterPopover"
          >
            <span class="ms-icon !text-[15px]" aria-hidden="true">tune</span>
          </button>

          <div
            v-if="showFilterPopover"
            class="absolute right-0 top-9 w-44 bg-white border border-hairline rounded-[14px] shadow-float py-1 z-[60] text-[13px]"
          >
            <button
              type="button"
              class="w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-paper cursor-pointer"
              :class="tickerMode === 'jauh' ? 'text-basalt-dark font-semibold' : 'text-ink'"
              @click="setMode('jauh')"
            >
              <span>Nasional</span>
              <span v-if="tickerMode === 'jauh'" class="ms-icon !text-[16px]" aria-hidden="true">
                check
              </span>
            </button>
            <button
              type="button"
              class="w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-paper cursor-pointer"
              :class="tickerMode === 'dekat' ? 'text-basalt-dark font-semibold' : 'text-ink'"
              @click="setMode('dekat')"
            >
              <span>Sekitar Saya (≤50 km)</span>
              <span v-if="tickerMode === 'dekat'" class="ms-icon !text-[16px]" aria-hidden="true">
                check
              </span>
            </button>
          </div>
        </div>

        <span
          v-if="tickerItems.length > 0"
          class="tabular-nums text-[12px] text-slatex font-medium px-1"
        >
          {{ (tickerIdx % Math.max(1, tickerItems.length)) + 1 }}/{{ tickerItems.length }}
        </span>

        <button
          type="button"
          aria-label="Notifikasi sebelumnya"
          data-tip="Sebelumnya"
          class="ps-btn-tip ps-btn-tip--bottom-right hidden sm:flex min-h-8 min-w-8 w-8 h-8 rounded-full bg-white/90 border border-[#E2D2C2] hover:bg-white text-slatex hover:text-ink items-center justify-center cursor-pointer"
          @click="prevTicker"
        >
          <span class="ms-icon !text-[16px]" aria-hidden="true">chevron_left</span>
        </button>

        <button
          type="button"
          aria-label="Notifikasi berikutnya"
          data-tip="Berikutnya"
          class="ps-btn-tip ps-btn-tip--bottom-right hidden sm:flex min-h-8 min-w-8 w-8 h-8 rounded-full bg-white/90 border border-[#E2D2C2] hover:bg-white text-slatex hover:text-ink items-center justify-center cursor-pointer"
          @click="nextTicker"
        >
          <span class="ms-icon !text-[16px]" aria-hidden="true">chevron_right</span>
        </button>

        <button
          type="button"
          :aria-label="tickerPaused ? 'Lanjutkan rotasi notifikasi' : 'Jeda rotasi notifikasi'"
          :data-tip="tickerPaused ? 'Lanjutkan' : 'Jeda'"
          class="ps-btn-tip ps-btn-tip--bottom-right min-h-8 min-w-8 w-8 h-8 rounded-full bg-white/90 border border-[#E2D2C2] hover:bg-white text-slatex hover:text-ink flex items-center justify-center cursor-pointer"
          @click="tickerPaused = !tickerPaused"
        >
          <span class="ms-icon !text-[15px]" aria-hidden="true">
            {{ tickerPaused ? 'play_arrow' : 'pause' }}
          </span>
        </button>
      </div>
    </div>
  </div>
</template>
