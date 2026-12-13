<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import '../styles/information.css'
import { useInformationStore } from '../store/useInformationStore'
import { useBreakpoint } from '../composables/useBreakpoint'
import InformationLeftPanel from '../components/InformationLeftPanel.vue'
import InformationMapCanvas from '../components/InformationMapCanvas.vue'
import VolcanoProfileTray from '../components/VolcanoProfileTray.vue'

const store = useInformationStore()
const route = useRoute()
const { breakpoint, isCompactViewport, isDesktop } = useBreakpoint()
const mapBounds = ref(null)
const mapScale = ref({ label: '', widthPx: 64 })
const nowTick = ref(Date.now())
let cacheAgeTimer = null

const isAnyDetailOpen = computed(() =>
  Boolean(
    (store.selectedVolcanoCode && store.trayMode !== 'closed') ||
    store.selectedEarthquake ||
    store.selectedLandslide,
  ),
)

const cacheStatusTooltip =
  'Data API MAGMA disimpan di cache selama 10 menit (tanpa polling otomatis) sesuai batas penggunaan API.'

function formatDetailedDateTime(ts) {
  if (!ts) return null
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return null
  const datePart = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
  const timePart = d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${datePart}, ${timePart} WIB`
}

const BASEMAP_ATTRIBUTIONS = {
  satellite: '© Esri, Maxar, Earthstar Geographics',
  topo: '© OpenTopoMap (CC-BY-SA) · © OpenStreetMap contributors',
  osm: '© OpenStreetMap contributors (ODbL)',
}

const basemapAttribution = computed(
  () => BASEMAP_ATTRIBUTIONS[store.activeBasemap] || BASEMAP_ATTRIBUTIONS.satellite,
)

const activeVolcanoNotice = computed(() => {
  if (!store.selectedVolcanoCode || store.trayMode === 'closed') return ''
  return String(store.selectedVolcano?.laporan_terakhir?.noticenumber || '').trim()
})

const cacheStatusMeta = computed(() => {
  const ts = store.lastFetchedAt
  const timeStr = formatDetailedDateTime(ts)
  if (store.dataSource === 'fallback') {
    return {
      dotColor: '#B42318',
      textClass: 'text-[#B42318] font-semibold',
      text: 'Data Fallback · Bukan Data Terkini',
    }
  }
  const elapsedMin = ts ? Math.max(0, Math.floor((nowTick.value - ts) / 60000)) : null
  if (store.isStale || (elapsedMin !== null && elapsedMin > 10)) {
    return {
      dotColor: '#B54708',
      textClass: 'text-[#B54708] font-semibold',
      text: timeStr
        ? `Diperbarui ${timeStr} · Cache Lama (Bukan Data Terkini)`
        : 'Cache Lama · Bukan Data Terkini',
    }
  }
  if (elapsedMin !== null && elapsedMin < 1) {
    return {
      dotColor: '#067647',
      textClass: 'text-[#1C1F1D] font-medium',
      text: `Diperbarui ${timeStr || '—'} · Live (TTL 10 mnt)`,
    }
  }
  if (elapsedMin !== null) {
    return {
      dotColor: '#067647',
      textClass: 'text-[#1C1F1D] font-medium',
      text: `Diperbarui ${timeStr || '—'} · Cache ${elapsedMin} mnt lalu (TTL 10 mnt)`,
    }
  }
  return {
    dotColor: '#575B58',
    textClass: 'text-[#575B58] font-medium',
    text: 'Menunggu pembaruan MAGMA API',
  }
})

// Sinkronkan state panel kiri mengikuti breakpoint:
// - Tablet lanskap / laptop (1024–1439px): rel ikon 60px secara default agar peta luas
// - Desktop (>= 1440px): panel Jelajah 340px terbuka secara default
watch(
  breakpoint,
  (bp) => {
    if (bp === 'desktop') {
      store.leftSheetOpen = true
    } else if (bp === 'tablet-landscape') {
      store.leftSheetOpen = false
    }
  },
  { immediate: true },
)

// Tablet lanskap / laptop (1024–1439px): saat Panel Kanan Detail dibuka, lipat Panel Kiri ke rel 60px
watch(isAnyDetailOpen, (detailOpen) => {
  if (detailOpen && !isDesktop.value && !isCompactViewport.value) {
    store.leftSheetOpen = false
  }
})

function restoreVolcanoFromRouteQuery(shouldAnimate = true, forcePan = false) {
  const rawCode = Array.isArray(route.query.volcano) ? route.query.volcano[0] : route.query.volcano
  const code = String(rawCode || '')
    .trim()
    .toUpperCase()
  if (!code) return false
  const exists = store.volcanoes.some((v) => String(v.ga_code || '').toUpperCase() === code)
  if (!exists) return false
  if (forcePan || store.selectedVolcanoCode !== code || store.trayMode === 'closed') {
    store.selectVolcano(code, shouldAnimate)
  }
  return true
}

watch(
  () => route.query.volcano,
  (val) => {
    if (val) restoreVolcanoFromRouteQuery(true, true)
  },
)

function applyDesaQueryFromRoute() {
  const tab = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
  const gps = Array.isArray(route.query.gps) ? route.query.gps[0] : route.query.gps
  if (tab === 'desa') {
    store.setTrayMode('closed')
    store.selectedEarthquake = null
    store.selectedLandslide = null
    store.leftSheetOpen = true
    store.activePanelTab = 'desa'
    if (gps === '1' || gps === 'true') {
      store.locateMyGpsInDesaTab()
    }
  }
}

watch(
  () => [route.query.tab, route.query.gps],
  () => {
    applyDesaQueryFromRoute()
  },
)

onMounted(async () => {
  await store.fetchLiveMagmaData()
  restoreVolcanoFromRouteQuery(true, true)
  applyDesaQueryFromRoute()
  // Pembaruan lokal umur cache setiap 30 detik (TANPA request API)
  cacheAgeTimer = setInterval(() => {
    nowTick.value = Date.now()
  }, 30000)
})

onBeforeUnmount(() => {
  if (cacheAgeTimer) {
    clearInterval(cacheAgeTimer)
    cacheAgeTimer = null
  }
})
</script>

<template>
  <div
    class="information-workspace ps-mobile-nav-clearance flex-1 min-h-0 w-full overflow-hidden flex flex-col font-sans text-ink selection:bg-basalt-soft selection:text-basalt"
  >
    <!-- Shared SVG Radial Gradients for Radar Overlays -->
    <svg width="0" height="0" style="position: absolute" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="psRadSoft4">
          <stop offset="0" stop-color="#B42318" stop-opacity=".26" />
          <stop offset=".7" stop-color="#B42318" stop-opacity=".14" />
          <stop offset="1" stop-color="#B42318" stop-opacity=".06" />
        </radialGradient>
        <radialGradient id="psRadF4">
          <stop offset="0" stop-color="#B42318" stop-opacity=".40" />
          <stop offset=".6" stop-color="#B42318" stop-opacity=".20" />
          <stop offset="1" stop-color="#B42318" stop-opacity=".10" />
        </radialGradient>
        <radialGradient id="psRadSoft3">
          <stop offset="0" stop-color="#B54708" stop-opacity=".26" />
          <stop offset=".7" stop-color="#B54708" stop-opacity=".14" />
          <stop offset="1" stop-color="#B54708" stop-opacity=".06" />
        </radialGradient>
        <radialGradient id="psRadF3">
          <stop offset="0" stop-color="#B54708" stop-opacity=".40" />
          <stop offset=".6" stop-color="#B54708" stop-opacity=".20" />
          <stop offset="1" stop-color="#B54708" stop-opacity=".10" />
        </radialGradient>
        <radialGradient id="psRadSoft2">
          <stop offset="0" stop-color="#A16207" stop-opacity=".26" />
          <stop offset=".7" stop-color="#A16207" stop-opacity=".14" />
          <stop offset="1" stop-color="#A16207" stop-opacity=".06" />
        </radialGradient>
        <radialGradient id="psRadF2">
          <stop offset="0" stop-color="#A16207" stop-opacity=".40" />
          <stop offset=".6" stop-color="#A16207" stop-opacity=".20" />
          <stop offset="1" stop-color="#A16207" stop-opacity=".10" />
        </radialGradient>
        <radialGradient id="psRadSoft1">
          <stop offset="0" stop-color="#1F6B4B" stop-opacity=".26" />
          <stop offset=".7" stop-color="#1F6B4B" stop-opacity=".14" />
          <stop offset="1" stop-color="#1F6B4B" stop-opacity=".06" />
        </radialGradient>
        <radialGradient id="psRadF1">
          <stop offset="0" stop-color="#1F6B4B" stop-opacity=".40" />
          <stop offset=".6" stop-color="#1F6B4B" stop-opacity=".20" />
          <stop offset="1" stop-color="#1F6B4B" stop-opacity=".10" />
        </radialGradient>
      </defs>
    </svg>

    <!-- Full-Viewport Map Workspace with Floating Left "Jelajah", Bottom-Left Scale+Attribution & Right "Detail" Panels -->
    <main class="relative flex-1 min-h-0 w-full overflow-hidden bg-paper flex flex-col">
      <InformationMapCanvas @bounds-change="mapBounds = $event" @scale-change="mapScale = $event" />

      <!-- Top-Left Compact Scale Pill for Mobile & Tablet Portrait (< 1024px) -->
      <div
        v-if="isCompactViewport && !isAnyDetailOpen && mapScale.label"
        aria-label="Skala jarak peta"
        class="lg:hidden absolute top-[104px] md:top-[108px] left-3 z-20 inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/92 backdrop-blur-sm border border-[#E2E0D8] shadow-sm text-[10.5px] font-mono font-semibold text-[#181A19] pointer-events-none select-none tabular-nums"
      >
        <div
          class="border-b-2 border-l-2 border-r-2 border-[#181A19] h-1.5 shrink-0"
          :style="{ width: `${mapScale.widthPx}px` }"
          aria-hidden="true"
        ></div>
        <span>{{ mapScale.label }}</span>
      </div>

      <InformationLeftPanel :map-bounds="mapBounds" />

      <!-- Bottom-Left Vertical Stack: Dynamic Scale Bar Directly Above Attribution Card (Wide Viewports >= 1024px) -->
      <div
        v-if="!isCompactViewport"
        class="hidden lg:flex absolute left-3 bottom-3 z-20 flex-col items-start gap-1.5 pointer-events-none max-w-[min(460px,calc(100%-4.75rem))]"
      >
        <!-- Skala Jarak Peta Dinamis (km / m) -->
        <div
          v-if="mapScale.label"
          aria-label="Skala jarak peta"
          class="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/92 backdrop-blur-sm border border-[#E2E0D8] shadow-sm text-[10.5px] font-mono font-semibold text-[#181A19] pointer-events-none select-none tabular-nums"
        >
          <div
            class="border-b-2 border-l-2 border-r-2 border-[#181A19] h-1.5 shrink-0"
            :style="{ width: `${mapScale.widthPx}px` }"
            aria-hidden="true"
          ></div>
          <span>{{ mapScale.label }}</span>
        </div>

        <!-- Compact Floating Attribution, Cache Status & Disclaimer Card -->
        <div
          role="contentinfo"
          aria-label="Sumber data, status cache, dan penafian resmi"
          class="pointer-events-auto w-fit min-w-[340px] max-w-full rounded-xl bg-white/95 backdrop-blur-sm border border-[#E2E0D8] shadow-sm px-2.5 py-1.5 space-y-0.5 text-[10px] leading-tight text-[#1C1F1D]"
        >
          <!-- Baris 1: Sumber Resmi & Nomor VAR Aktif -->
          <div class="flex items-center justify-between gap-3">
            <span class="font-semibold text-[#1C1F1D] text-[10.5px] whitespace-nowrap">
              Sumber: MAGMA Indonesia, PVMBG
            </span>
            <span
              v-if="activeVolcanoNotice"
              class="font-mono text-[10px] text-[#575B58] tabular-nums shrink-0"
            >
              VAR #{{ activeVolcanoNotice }}
            </span>
          </div>

          <!-- Baris 2: Waktu Pembaruan Lengkap & Status Cache -->
          <div
            :title="cacheStatusTooltip"
            :class="[
              'flex items-center gap-1.5 text-[10px] tabular-nums',
              cacheStatusMeta.textClass,
            ]"
          >
            <span
              class="w-1.5 h-1.5 rounded-full shrink-0"
              :style="{ background: cacheStatusMeta.dotColor }"
            ></span>
            <span class="truncate">{{ cacheStatusMeta.text }}</span>
          </div>

          <!-- Baris 3: Disclaimer Resmi & Atribusi Basemap Dinamis -->
          <div
            class="pt-1 mt-0.5 border-t border-[#F0EFEA] flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10px] leading-tight text-[#454A47]"
          >
            <span>Aplikasi ini bukan kanal peringatan resmi PVMBG.</span>
            <span class="font-medium">{{ basemapAttribution }}</span>
          </div>
        </div>
      </div>

      <VolcanoProfileTray />
    </main>
  </div>
</template>
