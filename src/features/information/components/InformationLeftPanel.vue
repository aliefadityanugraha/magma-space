<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { useInformationStore } from '../store/useInformationStore'
import { useBreakpoint } from '../composables/useBreakpoint'
import BottomSheet from './BottomSheet.vue'
import { searchLocationId } from '@/shared/api/modules/nominatimApi'
import { VISUAL_GLOSSARY } from '../data/fallbackMagmaData'
import {
  areaGeo,
  levelMeta,
  reportAge,
  arahLabel,
  fmtNum,
  sevFromText,
  sevMeterHtml,
  areaRadarSvg,
  areaRulerSvg,
} from '../utils/geoHelpers'

const props = defineProps({
  mapBounds: {
    type: Object,
    default: null,
  },
})

const store = useInformationStore()
const { isMobile, isTabletLandscape, isCompactViewport } = useBreakpoint()
const mobileSheetSnap = ref('half') // 'compact' | 'half' | 'full'

const isAnyDetailOpen = computed(() =>
  Boolean(
    (store.selectedVolcanoCode && store.trayMode !== 'closed') ||
    store.selectedEarthquake ||
    store.selectedLandslide,
  ),
)

const compactTimeText = computed(() => {
  if (!store.lastFetchedAt) return 'Data lokal'
  const d = new Date(store.lastFetchedAt)
  if (Number.isNaN(d.getTime())) return 'Data lokal'
  return (
    d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  )
})

watch(
  () => store.activePanelTab,
  () => {
    if (isCompactViewport.value && mobileSheetSnap.value === 'compact') {
      mobileSheetSnap.value = 'half'
    }
  },
)

watch(
  () => store.mobileSheetMinimizeTick,
  () => {
    if (isCompactViewport.value && mobileSheetSnap.value !== 'compact') {
      mobileSheetSnap.value = 'compact'
    }
  },
)

watch(
  () => store.isPickingMapLocation,
  (picking) => {
    if (picking && isCompactViewport.value) {
      mobileSheetSnap.value = 'compact'
    }
  },
)

const volcanoSearchQuery = ref('')
const areaQuery = ref('')
const showAreaDrop = ref(false)
const areaSearchRef = ref(null)
const nomResults = ref([])
const nomLoading = ref(false)
let nomTimer = null
let nomSeq = 0

const eventFilter = ref('all')
const activeHazardDetail = ref('krb')

const RAIL_TABS = [
  { key: 'gunung', label: 'Gunung', icon: 'volcano' },
  { key: 'desa', label: 'Cek Desa', icon: 'location_on' },
  { key: 'kejadian', label: '24 Jam', icon: 'schedule' },
  { key: 'glosarium', label: 'Glosarium', icon: 'menu_book' },
]

function openTabFromRail(tabKey) {
  store.setPanelTab(tabKey)
  store.leftSheetOpen = true
  if (isTabletLandscape.value) {
    store.setTrayMode('closed')
    store.clearSelectedEarthquake()
    store.clearSelectedLandslide()
  }
}

async function runNominatimSearch(q, { autoSelectFirst = false } = {}) {
  const clean = q.trim()
  if (clean.length < 3) {
    nomResults.value = []
    nomLoading.value = false
    return []
  }
  const reqId = ++nomSeq
  nomLoading.value = true
  const list = await searchLocationId(clean)
  if (reqId !== nomSeq) return []
  nomResults.value = list
  nomLoading.value = false
  if (autoSelectFirst && list.length > 0) {
    pickNominatimArea(list[0])
  }
  return list
}

function onAreaSearchInput() {
  const clean = areaQuery.value.trim()
  showAreaDrop.value = !!clean
  if (nomTimer) clearTimeout(nomTimer)
  if (clean.length < 3) {
    nomResults.value = []
    nomLoading.value = false
    return
  }
  nomLoading.value = true
  nomTimer = setTimeout(() => {
    runNominatimSearch(clean)
  }, 600)
}

function onAreaSearchEnter() {
  const clean = areaQuery.value.trim()
  if (clean.length < 3) return
  if (nomTimer) clearTimeout(nomTimer)
  if (nomResults.value.length > 0) {
    pickNominatimArea(nomResults.value[0])
    return
  }
  showAreaDrop.value = true
  runNominatimSearch(clean, { autoSelectFirst: true })
}

const route = useRoute()

watch(
  () => [route.query.tab, route.query.q],
  ([tab, q]) => {
    const cleanQ = String(Array.isArray(q) ? q[0] : q || '').trim()
    if (tab === 'desa' && cleanQ) {
      store.setTrayMode('closed')
      store.selectedEarthquake = null
      store.selectedLandslide = null
      store.leftSheetOpen = true
      store.activePanelTab = 'desa'
      mobileSheetSnap.value = 'half'
      areaQuery.value = cleanQ
      showAreaDrop.value = false
      runNominatimSearch(cleanQ, { autoSelectFirst: true })
    }
  },
  { immediate: true },
)

function pickNominatimArea(item) {
  showAreaDrop.value = false
  areaQuery.value = item.name
  store.selectSearchLocation(item)
}

const areaMatches = computed(() => {
  const s = areaQuery.value.trim().toLowerCase()
  if (!s) return { volcanoes: [] }
  return {
    volcanoes: store.volcanoes
      .filter(
        (v) => v.ga_nama_gapi.toLowerCase().includes(s) || v.ga_kab_gapi.toLowerCase().includes(s),
      )
      .slice(0, 6),
  }
})

const volcanoCounts = computed(() => ({
  total: store.volcanoes.length,
  active: store.volcanoes.filter((v) => v.ga_status >= 2).length,
  normal: store.volcanoes.filter((v) => v.ga_status === 1).length,
}))

function setVolcanoScope(mode) {
  store.volcanoMapFilter = mode
  store.activeLevelFilter = 0
  store.layerState.volcano = true
}

const filteredVolcanoes = computed(() => {
  let list = store.volcanoes
  if (store.volcanoMapFilter === 'active') {
    list = list.filter((v) => v.ga_status >= 2)
  } else if (store.volcanoMapFilter === 'normal') {
    list = list.filter((v) => v.ga_status === 1)
  }
  const q = volcanoSearchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter(
      (v) =>
        v.ga_nama_gapi.toLowerCase().includes(q) ||
        v.ga_prov_gapi.toLowerCase().includes(q) ||
        v.ga_kab_gapi.toLowerCase().includes(q),
    )
  }
  if (store.onlyInView) {
    const b = store.mapBounds
    if (b) {
      list = list.filter((v) => {
        const lat = Number(v.ga_lat_gapi)
        const lng = Number(v.ga_lon_gapi)
        return (
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          lat >= b.south &&
          lat <= b.north &&
          lng >= b.west &&
          lng <= b.east
        )
      })
    } else if (props.mapBounds?.contains) {
      list = list.filter((v) =>
        props.mapBounds.contains([Number(v.ga_lat_gapi), Number(v.ga_lon_gapi)]),
      )
    }
  }
  return list
})

// Tab 2: Selected area & full SVG visuals
const selectedArea = computed(() => store.selectedArea)
const geo = computed(() =>
  selectedArea.value ? areaGeo(selectedArea.value, store.volcanoes) : null,
)
const areaVolcano = computed(() => geo.value?.v || store.volcanoes[0])
const areaMeta = computed(() => levelMeta(areaVolcano.value?.ga_status || 1))
const radarMarkup = computed(() =>
  selectedArea.value && geo.value ? areaRadarSvg(selectedArea.value, geo.value) : '',
)
const rulerMarkup = computed(() =>
  selectedArea.value && geo.value ? areaRulerSvg(selectedArea.value, geo.value) : '',
)
const activeAreaHazard = computed(() =>
  selectedArea.value ? store.areaLiveHazards[selectedArea.value.id] || null : null,
)

function shortKrbLabel(volcanoObj) {
  if (!volcanoObj) return 'Di Luar KRB'
  const indga = Number(volcanoObj.indga)
  if (indga === 3) return 'KRB III'
  if (indga === 2) return 'KRB II'
  if (indga === 1) return 'KRB I'
  const raw = String(volcanoObj.namobj || '')
  const romanMatch = raw.match(/\bKRB\s*(III|II|I)\b/i)
  if (romanMatch) return `KRB ${romanMatch[1].toUpperCase()}`
  return raw.replace(/Kawasan Rawan Bencana\s*(Gunung Api)?\s*/i, '').trim() || 'Dalam KRB'
}

function shortQuakeLabel(rawText) {
  const s = String(rawText || '').trim()
  if (!s) return 'Tidak Terpetakan'
  if (/sangat\s*tinggi/i.test(s)) return 'Sangat Tinggi'
  if (/tinggi/i.test(s)) return 'Tinggi'
  if (/menengah|sedang/i.test(s)) return 'Menengah'
  if (/sangat\s*rendah/i.test(s)) return 'Sangat Rendah'
  if (/rendah/i.test(s)) return 'Rendah'
  return s.split('(')[0].trim()
}

const areaKrbDisplay = computed(() => {
  if (!selectedArea.value) return { label: '-', level: 0 }
  const live = activeAreaHazard.value?.data
  if (live) {
    if (live.volcano) {
      const indga = Number(live.volcano.indga) || 0
      return { label: shortKrbLabel(live.volcano), level: Math.min(3, Math.max(1, indga || 2)) }
    }
    return { label: 'Di Luar KRB', level: 0 }
  }
  const fb = selectedArea.value.krb?.replace('Gunung Api ', '') || 'Di Luar KRB'
  return { label: fb, level: selectedArea.value.krbClass || 0 }
})

const areaLandslideDisplay = computed(() => {
  if (!selectedArea.value) return { label: '-', level: 0 }
  const live = activeAreaHazard.value?.data
  if (live) {
    const label = (live.ground_movement?.unsur || 'Tidak Terpetakan')
      .replace('Kerentanan ', '')
      .trim()
    return { label, level: sevFromText(label) }
  }
  const fb = (selectedArea.value.groundMove || 'Tidak Terpetakan').replace('Kerentanan ', '')
  return { label: fb, level: sevFromText(selectedArea.value.groundMove) }
})

const areaQuakeDisplay = computed(() => {
  if (!selectedArea.value) return { label: '-', level: 0 }
  const live = activeAreaHazard.value?.data
  if (live) {
    const raw = live.earthquake?.kelas || live.earthquake?.namobj || 'Tidak Terpetakan'
    return { label: shortQuakeLabel(raw), level: sevFromText(raw) }
  }
  const fb = shortQuakeLabel(selectedArea.value.quakeMmi)
  return { label: fb, level: sevFromText(selectedArea.value.quakeMmi) }
})

const areaTsunamiDisplay = computed(() => {
  const live = activeAreaHazard.value?.data
  if (!live?.tsunami) return null
  const label = live.tsunami.unsur || 'Kawasan Rawan Tsunami'
  return {
    label,
    level: Math.max(1, sevFromText(label)),
    wilayah: live.tsunami.wilayah || '-',
    tahun: live.tsunami.tahun || '',
  }
})

watch(
  [() => selectedArea.value?.id, () => activeAreaHazard.value?.data],
  () => {
    const candidates = [
      { key: 'krb', lvl: areaKrbDisplay.value.level },
      { key: 'longsor', lvl: areaLandslideDisplay.value.level },
      { key: 'gempa', lvl: areaQuakeDisplay.value.level },
    ]
    if (areaTsunamiDisplay.value) {
      candidates.push({ key: 'tsunami', lvl: areaTsunamiDisplay.value.level })
    }
    const maxItem = candidates.reduce(
      (best, cur) => (cur.lvl > best.lvl ? cur : best),
      candidates[0],
    )
    activeHazardDetail.value = maxItem && maxItem.lvl > 1 ? maxItem.key : 'krb'
  },
  { immediate: true },
)

const activeHazardRemark = computed(() => {
  const live = activeAreaHazard.value?.data
  if (activeHazardDetail.value === 'krb') {
    if (live?.volcano?.remark) return live.volcano.remark
    if (live) return 'Di luar kawasan rawan bencana gunung api yang terpetakan PVMBG.'
    return selectedArea.value?.krb || 'Di luar kawasan rawan yang terpetakan.'
  }
  if (activeHazardDetail.value === 'longsor') {
    return (
      live?.ground_movement?.keterangan ||
      selectedArea.value?.groundMove ||
      'Tidak terpetakan dalam zona kerentanan gerakan tanah.'
    )
  }
  if (activeHazardDetail.value === 'gempa') {
    if (live?.earthquake) {
      return [live.earthquake.kelas, live.earthquake.namobj].filter(Boolean).join(' — ')
    }
    return selectedArea.value?.quakeMmi || 'Tidak terpetakan.'
  }
  if (activeHazardDetail.value === 'tsunami' && areaTsunamiDisplay.value) {
    return `${areaTsunamiDisplay.value.label} · Wilayah: ${areaTsunamiDisplay.value.wilayah} ${areaTsunamiDisplay.value.tahun ? `(${areaTsunamiDisplay.value.tahun})` : ''}`
  }
  return ''
})

const areaSourceLabel = computed(() => {
  if (!selectedArea.value) return ''
  if (selectedArea.value.sourceType === 'gps') return 'Lokasi GPS'
  if (selectedArea.value.sourceType === 'map') return 'Titik Peta'
  if (selectedArea.value.sourceType === 'search') return 'Hasil Pencarian'
  return 'Wilayah'
})

const showAreaSubtitle = computed(() => {
  if (!selectedArea.value?.regency) return false
  return (
    selectedArea.value.regency.trim().toLowerCase() !==
    String(selectedArea.value.name || '')
      .trim()
      .toLowerCase()
  )
})

function formatSyncTime(ts) {
  if (!ts) return null
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return null
  return (
    d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  )
}

const panelFreshness = computed(() => {
  const ts = formatSyncTime(store.lastFetchedAt)
  if (store.dataSource === 'fallback' || store.isStale) {
    return ts ? `Cache lama (${ts})` : 'Data fallback lokal'
  }
  if (!ts) return 'Menunggu pembaruan'
  return store.dataSource === 'cache' ? `Diperbarui ${ts} (cache)` : `Diperbarui ${ts}`
})

// Tab 3: Events
const filteredEvents = computed(() => {
  if (eventFilter.value === 'quake') {
    return store.earthquakes
  }
  if (eventFilter.value === 'all') {
    const nonQuake = store.events.filter((e) => e.type !== 'quake')
    return [...store.earthquakes, ...nonQuake]
  }
  return store.events.filter((e) => e.type === eventFilter.value)
})

function handleEventClick(ev) {
  if (ev.type === 'quake') {
    store.selectEarthquake(ev, true)
    return
  }
  if (ev.type === 'landslide') {
    store.selectLandslide(ev, true)
    return
  }
  store.flyToLocation(ev.lat, ev.lng, 9, ev.volCode, ev.type === 'hoax' ? 'hoax' : 'info')
}

// Tab 4: Glossary (fixed property bindings: pill, term, desc, example, svg, layerKey)
const activeGlossary = computed(
  () => VISUAL_GLOSSARY[store.currentGlossaryIdx] || VISUAL_GLOSSARY[0],
)
const isGlossaryLayerOn = computed(() => !!store.layerState[activeGlossary.value.layerKey])

function onDocClick(e) {
  if (areaSearchRef.value && !areaSearchRef.value.contains(e.target)) {
    showAreaDrop.value = false
  }
}

onMounted(() => document.addEventListener('click', onDocClick))
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  if (nomTimer) clearTimeout(nomTimer)
})
</script>

<template>
  <!-- Wide Viewport (>= 1024px) Collapsed 60px Vertical Icon Rail -->
  <div
    v-if="!isCompactViewport && !store.leftSheetOpen"
    role="navigation"
    aria-label="Rel navigasi panel Jelajah"
    class="hidden lg:flex absolute top-[120px] left-3 z-25 w-[60px] bg-white/95 backdrop-blur-md border border-zinc-100 rounded-2xl shadow-float py-2 px-1 flex-col items-center gap-1 ps-panel-transition"
  >
    <button
      v-for="tab in RAIL_TABS"
      :key="'rail-' + tab.key"
      type="button"
      :data-tip="tab.label"
      :aria-label="`Buka tab ${tab.label}`"
      class="ps-btn-tip ps-btn-tip--right w-11 h-11 rounded-[10px] flex items-center justify-center transition-colors cursor-pointer"
      :class="
        store.activePanelTab === tab.key
          ? 'bg-[#EAF4F1] text-[#0B5542]'
          : 'text-slatex hover:bg-paper hover:text-ink'
      "
      @click="openTabFromRail(tab.key)"
    >
      <span class="ms-icon !text-[20px]" aria-hidden="true">{{ tab.icon }}</span>
    </button>
    <div class="w-8 border-t border-hairline my-0.5"></div>
    <button
      type="button"
      data-tip="Buka panel daftar"
      aria-label="Buka daftar panel Jelajah"
      class="ps-btn-tip ps-btn-tip--right w-11 py-1.5 rounded-[10px] bg-paper/75 hover:bg-basalt-soft border border-hairline/80 hover:border-basalt/30 text-slatex hover:text-basalt flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer"
      @click="openTabFromRail(store.activePanelTab)"
    >
      <span class="ms-icon !text-[18px] leading-none" aria-hidden="true">chevron_right</span>
      <span class="text-[11px] leading-none font-semibold tracking-tight">Buka</span>
    </button>
  </div>

  <!-- Tablet & Mobile (< 1024px) Floating "Jelajah" Trigger when Detail Sheet is open -->
  <button
    v-if="isCompactViewport && isAnyDetailOpen"
    type="button"
    aria-label="Kembali ke panel Jelajah"
    class="absolute top-[118px] md:top-[120px] left-3 z-25 h-10 px-3.5 rounded-full bg-white border border-hairline hover:border-[#FEBC2C] shadow-float inline-flex items-center gap-2 text-xs font-semibold text-ink transition-colors cursor-pointer"
    @click="
      () => {
        store.setTrayMode('closed')
        store.selectedEarthquake = null
        store.selectedLandslide = null
        mobileSheetSnap = 'half'
      }
    "
  >
    <span class="ms-icon !text-[18px] text-[#B45309]" aria-hidden="true">explore</span>
    <span>Jelajah</span>
  </button>

  <!-- Unified Panel Jelajah: 3-Snap BottomSheet on <1024px | 340px Uniform-Height Floating Panel on >=1024px -->
  <component
    :is="isCompactViewport ? BottomSheet : 'aside'"
    v-if="isCompactViewport ? !isAnyDetailOpen : store.leftSheetOpen"
    v-model="mobileSheetSnap"
    aria-label="Panel Jelajah"
    :bottom-offset="isMobile ? 'calc(56px + env(safe-area-inset-bottom, 0px))' : '0px'"
    :compact-height="isMobile ? '142px' : '136px'"
    :half-height="isMobile ? '46dvh' : '44dvh'"
    :full-height="
      isMobile
        ? 'calc(100dvh - 108px - 56px - env(safe-area-inset-bottom, 0px))'
        : 'calc(100dvh - 108px)'
    "
    z-index-class="z-30"
    :class="
      isCompactViewport
        ? ''
        : 'absolute top-[120px] left-3 z-30 w-[340px] h-[62%] min-h-[320px] max-h-[min(500px,calc(100%-265px))] bg-white/95 backdrop-blur-md border border-zinc-100 rounded-3xl shadow-float flex flex-col overflow-hidden ps-panel-transition'
    "
  >
    <!-- Top Tabs Bar + Collapse / Info Button -->
    <div
      class="px-3 pt-1 border-b border-hairline flex items-center justify-between gap-2 shrink-0"
    >
      <div class="flex items-center gap-1 flex-1 min-w-0">
        <button
          v-for="tab in RAIL_TABS"
          :key="tab.key"
          type="button"
          class="min-h-[44px] lg:min-h-8 px-1.5 py-2 text-[12.5px] border-b-2 transition-colors whitespace-nowrap cursor-pointer"
          :class="
            store.activePanelTab === tab.key
              ? 'font-bold text-ink border-basalt'
              : 'font-medium text-slatex border-transparent hover:text-ink'
          "
          @click="store.setPanelTab(tab.key)"
        >
          {{ tab.label }}
        </button>
      </div>
      <div
        v-if="!isCompactViewport"
        class="pl-2 border-l border-hairline/80 shrink-0 flex items-center pb-0.5"
      >
        <button
          type="button"
          aria-label="Lipat panel Jelajah menjadi rel ikon"
          data-tip="Lipat panel"
          class="ps-btn-tip ps-btn-tip--bottom-right w-8 h-8 rounded-lg bg-paper/75 hover:bg-paper border border-hairline hover:border-slatex/40 text-slatex hover:text-ink flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          @click="store.leftSheetOpen = false"
        >
          <span class="ms-icon !text-[18px]" aria-hidden="true">chevron_left</span>
        </button>
      </div>
      <button
        v-else
        type="button"
        aria-label="Info sumber data dan kontak darurat"
        class="w-11 h-11 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
        @click="store.openAboutModal()"
      >
        <span class="ms-icon !text-[19px]" aria-hidden="true">info</span>
      </button>
    </div>

    <!-- ========================================================= -->
    <!-- TAB 1: GUNUNG API                                         -->
    <!-- ========================================================= -->
    <div v-show="store.activePanelTab === 'gunung'" class="flex-1 flex flex-col min-h-0">
      <div class="px-4 py-3 space-y-2.5 border-b border-hairline shrink-0">
        <div class="flex items-center gap-1.5">
          <div class="relative flex-1 min-w-0">
            <span
              class="ms-icon !text-[18px] text-[#374151] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
              >search</span
            >
            <input
              v-model="volcanoSearchQuery"
              type="text"
              placeholder="Cari gunung api..."
              aria-label="Cari nama gunung api"
              class="w-full h-9 pl-9 pr-8 text-[13px] bg-white border border-[#78716C] rounded-xl focus:outline-none focus:border-basalt"
            />
            <button
              v-if="volcanoSearchQuery"
              type="button"
              aria-label="Hapus kata kunci gunung"
              class="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-paper text-slatex flex items-center justify-center cursor-pointer"
              @click="volcanoSearchQuery = ''"
            >
              <span class="ms-icon !text-[15px]" aria-hidden="true">close</span>
            </button>
          </div>
          <button
            type="button"
            data-tip="Lokasi GPS"
            aria-label="Deteksi lokasi GPS saya"
            :disabled="store.gpsLocating"
            class="ps-btn-tip ps-btn-tip--bottom-right w-9 h-9 rounded-[10px] border border-hairline hover:bg-paper text-ink flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60"
            @click="store.locateMyGpsInDesaTab()"
          >
            <span
              :class="['ms-icon !text-[19px]', store.gpsLocating ? 'animate-spin text-basalt' : '']"
              aria-hidden="true"
            >
              {{ store.gpsLocating ? 'progress_activity' : 'my_location' }}
            </span>
          </button>
          <button
            type="button"
            data-tip="Pilih di peta"
            aria-label="Pilih titik langsung di peta"
            :class="
              store.isPickingMapLocation
                ? 'ps-btn-tip ps-btn-tip--bottom-right w-9 h-9 rounded-[10px] bg-basalt text-zinc-900 border border-basalt flex items-center justify-center shrink-0 cursor-pointer'
                : 'ps-btn-tip ps-btn-tip--bottom-right w-9 h-9 rounded-[10px] border border-hairline hover:bg-paper text-ink flex items-center justify-center shrink-0 cursor-pointer'
            "
            @click="
              store.isPickingMapLocation
                ? store.cancelPickMapLocation()
                : store.startPickMapLocation()
            "
          >
            <span class="ms-icon !text-[19px]" aria-hidden="true">add_location_alt</span>
          </button>
        </div>

        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1 text-[11.5px] font-semibold tabular-nums shrink-0">
            <button
              type="button"
              :class="
                store.volcanoMapFilter === 'all'
                  ? 'min-h-8 px-2.5 py-1 rounded-full bg-basalt text-zinc-900 cursor-pointer whitespace-nowrap inline-flex items-center'
                  : 'min-h-8 px-2.5 py-1 rounded-full bg-paper text-slatex hover:text-ink cursor-pointer whitespace-nowrap inline-flex items-center'
              "
              @click="setVolcanoScope('all')"
            >
              Semua {{ volcanoCounts.total }}
            </button>
            <button
              type="button"
              :class="
                store.volcanoMapFilter === 'active'
                  ? 'min-h-8 px-2.5 py-1 rounded-full bg-basalt text-zinc-900 cursor-pointer whitespace-nowrap inline-flex items-center'
                  : 'min-h-8 px-2.5 py-1 rounded-full bg-paper text-slatex hover:text-ink cursor-pointer whitespace-nowrap inline-flex items-center'
              "
              @click="setVolcanoScope('active')"
            >
              Aktif {{ volcanoCounts.active }}
            </button>
            <button
              type="button"
              :class="
                store.volcanoMapFilter === 'normal'
                  ? 'min-h-8 px-2.5 py-1 rounded-full bg-basalt text-zinc-900 cursor-pointer whitespace-nowrap inline-flex items-center'
                  : 'min-h-8 px-2.5 py-1 rounded-full bg-paper text-slatex hover:text-ink cursor-pointer whitespace-nowrap inline-flex items-center'
              "
              @click="setVolcanoScope('normal')"
            >
              Normal {{ volcanoCounts.normal }}
            </button>
          </div>

          <label
            class="inline-flex items-center gap-1.5 text-[11.5px] text-slatex hover:text-ink cursor-pointer select-none shrink-0 whitespace-nowrap"
            title="Hanya tampilkan gunung api di area peta yang terlihat saat ini"
          >
            <input
              v-model="store.onlyInView"
              type="checkbox"
              class="w-3.5 h-3.5 rounded border-hairline accent-basalt cursor-pointer shrink-0"
            />
            <span class="font-medium tabular-nums">
              Area peta{{ store.onlyInView ? ` (${filteredVolcanoes.length})` : '' }}
            </span>
          </label>
        </div>
      </div>

      <div
        class="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-6 thin-scroll divide-y divide-hairline"
        style="contain: paint"
      >
        <div
          v-if="!filteredVolcanoes.length"
          class="p-4 text-[12.5px] text-slatex text-center leading-relaxed"
        >
          {{
            store.onlyInView
              ? 'Tidak ada gunung api pada area peta yang terlihat saat ini. Geser atau perkecil peta.'
              : 'Tidak ada gunung api yang sesuai filter.'
          }}
        </div>
        <button
          v-for="v in filteredVolcanoes"
          :key="v.ga_code"
          type="button"
          class="w-full text-left px-4 py-2.5 transition-colors flex items-start justify-between gap-2.5 cursor-pointer"
          :class="
            store.selectedVolcanoCode === v.ga_code && store.trayMode !== 'closed'
              ? 'bg-basalt-soft/80'
              : 'hover:bg-paper'
          "
          @click="store.selectVolcano(v.ga_code, true)"
        >
          <div class="min-w-0 flex-1">
            <div class="text-[14px] font-bold text-ink leading-snug whitespace-normal">
              Gunung {{ v.ga_nama_gapi }}
            </div>
            <div
              class="text-[12px] text-slatex leading-snug mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
            >
              <span>{{ v.ga_prov_gapi }}</span>
              <span v-if="v.radiusKm">· Radius {{ v.radiusKm }} km</span>
              <span v-if="reportAge(v)">· {{ reportAge(v) }}</span>
              <span
                v-if="v.hoaxAlerts?.length"
                class="text-[11px] font-bold text-lvl4 bg-[#FEF3F2] px-1.5 py-0.5 rounded"
              >
                Hoaks
              </span>
            </div>
          </div>
          <span
            class="text-[11px] font-bold shrink-0 px-2 py-0.5 rounded-md border tabular-nums mt-0.5"
            :style="{
              color: levelMeta(v.ga_status).hex,
              background: levelMeta(v.ga_status).bg,
              borderColor: levelMeta(v.ga_status).border,
            }"
          >
            {{ levelMeta(v.ga_status).short }}
          </span>
        </button>
      </div>
    </div>

    <!-- ========================================================= -->
    <!-- TAB 2: CEK DESA (TANPA CHIP REKOMENDASI + VISUAL LENGKAP) -->
    <!-- ========================================================= -->
    <div v-show="store.activePanelTab === 'desa'" class="flex-1 flex flex-col min-h-0">
      <div class="px-4 py-3 border-b border-hairline shrink-0">
        <div ref="areaSearchRef" class="relative flex items-center gap-1.5">
          <div class="relative flex-1 min-w-0">
            <span
              class="ms-icon !text-[18px] text-[#374151] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
              >search</span
            >
            <input
              v-model="areaQuery"
              type="text"
              placeholder="Cari desa, kecamatan, atau kota..."
              autocomplete="off"
              aria-label="Cari desa, kecamatan, atau kabupaten seluruh Indonesia"
              class="w-full h-9 pl-9 pr-8 text-[13px] bg-white border border-[#78716C] rounded-xl focus:outline-none focus:border-basalt"
              @input="onAreaSearchInput"
              @focus="showAreaDrop = !!areaQuery.trim()"
              @keydown.enter.prevent="onAreaSearchEnter"
            />
            <button
              v-if="areaQuery"
              type="button"
              aria-label="Hapus pencarian wilayah"
              class="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-paper text-slatex flex items-center justify-center cursor-pointer"
              @click="
                () => {
                  areaQuery = ''
                  nomResults = []
                  showAreaDrop = false
                }
              "
            >
              <span class="ms-icon !text-[15px]" aria-hidden="true">close</span>
            </button>
          </div>
          <button
            type="button"
            data-tip="Lokasi GPS"
            aria-label="Gunakan lokasi GPS saya"
            :disabled="store.gpsLocating"
            class="ps-btn-tip ps-btn-tip--bottom-right w-9 h-9 rounded-[10px] border border-hairline hover:bg-paper text-ink flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60"
            @click="store.locateMyGpsInDesaTab()"
          >
            <span
              :class="['ms-icon !text-[19px]', store.gpsLocating ? 'animate-spin text-basalt' : '']"
              aria-hidden="true"
            >
              {{ store.gpsLocating ? 'progress_activity' : 'my_location' }}
            </span>
          </button>
          <button
            type="button"
            data-tip="Pilih di peta"
            aria-label="Pilih titik langsung di peta"
            :class="
              store.isPickingMapLocation
                ? 'ps-btn-tip ps-btn-tip--bottom-right w-9 h-9 rounded-[10px] bg-basalt text-zinc-900 border border-basalt flex items-center justify-center shrink-0 cursor-pointer'
                : 'ps-btn-tip ps-btn-tip--bottom-right w-9 h-9 rounded-[10px] border border-hairline hover:bg-paper text-ink flex items-center justify-center shrink-0 cursor-pointer'
            "
            @click="
              store.isPickingMapLocation
                ? store.cancelPickMapLocation()
                : store.startPickMapLocation()
            "
          >
            <span class="ms-icon !text-[19px]" aria-hidden="true">add_location_alt</span>
          </button>

          <!-- Nominatim Search Dropdown -->
          <div
            v-if="showAreaDrop"
            class="absolute left-0 right-0 top-10 bg-white border border-hairline rounded-[12px] shadow-float overflow-hidden z-40 max-h-56 overflow-y-auto thin-scroll"
          >
            <template v-if="nomResults.length || areaMatches.volcanoes.length">
              <button
                v-for="item in nomResults"
                :key="'n-' + item.id"
                type="button"
                class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline text-[13px] cursor-pointer"
                @click="pickNominatimArea(item)"
              >
                <strong class="text-ink block truncate">{{ item.name }}</strong>
                <span class="text-[12px] text-slatex block truncate">{{ item.regency }}</span>
              </button>
              <button
                v-for="v in areaMatches.volcanoes"
                :key="'v-' + v.ga_code"
                type="button"
                class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline text-[13px] cursor-pointer"
                @click="
                  () => {
                    showAreaDrop = false
                    store.selectVolcano(v.ga_code, true)
                  }
                "
              >
                <strong class="text-ink block truncate">Gunung {{ v.ga_nama_gapi }}</strong>
                <span class="text-[12px] text-slatex block truncate">{{ v.ga_prov_gapi }}</span>
              </button>
            </template>
            <div v-if="nomLoading" class="px-3 py-2 text-[12px] text-basalt">
              Mencari wilayah Indonesia...
            </div>
            <div
              v-else-if="!nomResults.length && !areaMatches.volcanoes.length"
              class="px-3 py-2.5 text-[12px] text-slatex"
            >
              Ketik minimal 3 huruf nama desa, kecamatan, atau kabupaten.
            </div>
          </div>
        </div>
      </div>

      <!-- Area Result Body with Restored Full SVG Visuals -->
      <div
        class="flex-1 overflow-y-auto thin-scroll px-4 pt-3 pb-6 space-y-3 text-[13px]"
        style="contain: paint"
      >
        <div
          v-if="store.gpsError"
          class="text-[12px] text-lvl4 bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2"
        >
          {{ store.gpsError }}
        </div>

        <template v-if="selectedArea && geo">
          <!-- Header Lokasi + Tombol Reset Rapi -->
          <div class="pb-2.5 border-b border-hairline space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-basalt-soft text-basalt text-[10.5px] font-bold shrink-0"
                >
                  <span class="ms-icon !text-[13px]" aria-hidden="true">
                    {{ selectedArea.sourceType === 'gps' ? 'my_location' : 'location_on' }}
                  </span>
                  <span>{{ areaSourceLabel }}</span>
                </span>
                <span class="font-mono text-[11px] text-slatex tabular-nums truncate">
                  {{ Number(selectedArea.lat).toFixed(4) }},
                  {{ Number(selectedArea.lng).toFixed(4) }}
                </span>
              </div>
              <button
                type="button"
                aria-label="Reset titik lokasi terpilih"
                title="Hapus titik lokasi"
                class="min-h-8 px-2.5 rounded-lg border border-hairline bg-white hover:bg-[#FEF3F2] hover:border-[#FECDCA] text-slatex hover:text-lvl4 text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                @click="store.clearSelectedArea()"
              >
                <span class="ms-icon !text-[14px]" aria-hidden="true">restart_alt</span>
                <span>Reset</span>
              </button>
            </div>
            <div>
              <div class="text-[16px] font-extrabold text-ink leading-snug whitespace-normal">
                {{ selectedArea.name }}
              </div>
              <div
                v-if="showAreaSubtitle"
                class="text-[12px] text-slatex leading-snug whitespace-normal"
              >
                {{ selectedArea.regency }}
              </div>
            </div>
          </div>

          <!-- Visual 1 & 2: Radar Jarak & Radius SVG + Penggaris Jarak vs Radius SVG -->
          <div class="p-3 rounded-xl bg-paper border border-hairline space-y-2.5">
            <div class="flex items-center justify-between gap-2 text-[11px]">
              <span
                class="font-bold px-2 py-0.5 rounded-full"
                :style="{
                  background: geo.inside ? areaMeta.bg : '#FEF3C7',
                  color: geo.inside ? areaMeta.hex : '#B45309',
                }"
              >
                {{
                  geo.R > 0
                    ? geo.inside
                      ? 'Di dalam radius resmi'
                      : 'Di luar radius resmi'
                    : 'Jarak ke gunung terdekat'
                }}
              </span>
              <span
                class="font-bold px-2 py-0.5 rounded-md border"
                :style="{
                  background: areaMeta.bg,
                  color: areaMeta.hex,
                  borderColor: areaMeta.border,
                }"
              >
                {{ areaMeta.short }}
              </span>
            </div>

            <div class="flex items-center gap-3">
              <div class="w-[106px] h-[106px] shrink-0" v-html="radarMarkup"></div>
              <div class="min-w-0 flex-1 space-y-1">
                <div class="text-[22px] font-extrabold text-ink leading-none tabular-nums">
                  {{ fmtNum(geo.D) }} <span class="text-[13px] font-bold text-slatex">km</span>
                </div>
                <p class="text-[12px] text-slatex leading-snug">
                  arah <strong class="text-ink">{{ arahLabel(geo.brg) }}</strong> dari puncak
                  <strong class="text-ink">G. {{ areaVolcano.ga_nama_gapi }}</strong>
                </p>
                <button
                  type="button"
                  class="text-[12px] font-semibold text-basalt hover:underline inline-flex items-center gap-1 cursor-pointer"
                  @click="store.selectVolcano(areaVolcano.ga_code, true)"
                >
                  <span>Buka profil gunung</span>
                  <span class="ms-icon !text-[15px]" aria-hidden="true">chevron_right</span>
                </button>
              </div>
            </div>

            <!-- Visual 2: Penggaris Jarak vs Radius -->
            <div class="pt-2 border-t border-hairline" v-html="rulerMarkup"></div>
          </div>

          <!-- Visual 3: Indikator Zona Resmi PVMBG (/my-location) + Meteran 3 Tingkat -->
          <div class="space-y-2">
            <div class="flex items-center justify-between text-[12px]">
              <span class="font-bold text-ink">Zona Bahaya PVMBG di Titik Ini</span>
              <span v-if="activeAreaHazard?.loading" class="text-basalt text-[11px] font-medium">
                Memeriksa PVMBG...
              </span>
            </div>

            <div :class="['grid gap-1.5', areaTsunamiDisplay ? 'grid-cols-2' : 'grid-cols-3']">
              <button
                type="button"
                class="p-2 rounded-xl border text-left transition-colors cursor-pointer"
                :class="
                  activeHazardDetail === 'krb'
                    ? 'bg-basalt-soft/70 border-basalt'
                    : 'bg-white border-hairline hover:bg-paper'
                "
                @click="activeHazardDetail = 'krb'"
              >
                <div class="text-[11px] font-semibold text-slatex">KRB Gunung</div>
                <div class="text-[12px] font-bold text-ink leading-tight mt-0.5 whitespace-normal">
                  {{ areaKrbDisplay.label }}
                </div>
                <div v-html="sevMeterHtml(areaKrbDisplay.level)"></div>
              </button>

              <button
                type="button"
                class="p-2 rounded-xl border text-left transition-colors cursor-pointer"
                :class="
                  activeHazardDetail === 'longsor'
                    ? 'bg-basalt-soft/70 border-basalt'
                    : 'bg-white border-hairline hover:bg-paper'
                "
                @click="activeHazardDetail = 'longsor'"
              >
                <div class="text-[11px] font-semibold text-slatex">Longsor</div>
                <div class="text-[12px] font-bold text-ink leading-tight mt-0.5 whitespace-normal">
                  {{ areaLandslideDisplay.label }}
                </div>
                <div v-html="sevMeterHtml(areaLandslideDisplay.level)"></div>
              </button>

              <button
                type="button"
                class="p-2 rounded-xl border text-left transition-colors cursor-pointer"
                :class="
                  activeHazardDetail === 'gempa'
                    ? 'bg-basalt-soft/70 border-basalt'
                    : 'bg-white border-hairline hover:bg-paper'
                "
                @click="activeHazardDetail = 'gempa'"
              >
                <div class="text-[11px] font-semibold text-slatex">Gempa MMI</div>
                <div class="text-[12px] font-bold text-ink leading-tight mt-0.5 whitespace-normal">
                  {{ areaQuakeDisplay.label }}
                </div>
                <div v-html="sevMeterHtml(areaQuakeDisplay.level)"></div>
              </button>

              <button
                v-if="areaTsunamiDisplay"
                type="button"
                class="p-2 rounded-xl border text-left transition-colors cursor-pointer"
                :class="
                  activeHazardDetail === 'tsunami'
                    ? 'bg-basalt-soft/70 border-basalt'
                    : 'bg-white border-hairline hover:bg-paper'
                "
                @click="activeHazardDetail = 'tsunami'"
              >
                <div class="text-[11px] font-semibold text-slatex">Tsunami</div>
                <div class="text-[12px] font-bold text-ink leading-tight mt-0.5 whitespace-normal">
                  {{ areaTsunamiDisplay.label }}
                </div>
                <div v-html="sevMeterHtml(areaTsunamiDisplay.level)"></div>
              </button>
            </div>

            <!-- Keterangan Lengkap Asli PVMBG -->
            <div
              v-if="activeHazardRemark"
              class="p-2.5 rounded-xl bg-paper border border-hairline text-[12px] text-ink leading-relaxed"
            >
              {{ activeHazardRemark }}
              <div
                v-if="
                  activeAreaHazard?.data?.volcano_advisory?.remark && activeHazardDetail === 'krb'
                "
                class="mt-1.5 pt-1.5 border-t border-hairline text-lvl3"
              >
                <strong>Catatan Advisory (Bukan KRB):</strong>
                {{ activeAreaHazard.data.volcano_advisory.remark }}
              </div>
            </div>
            <p v-if="activeAreaHazard?.error" class="text-[12px] text-lvl3">
              {{ activeAreaHazard.error }}
            </p>
          </div>

          <!-- Aksi Cepat Cek Desa -->
          <div class="flex items-center gap-2 pt-1">
            <button
              type="button"
              class="flex-1 h-9 rounded-[10px] bg-basalt hover:brightness-95 text-zinc-900 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              @click="store.focusAreaOnMap(selectedArea.id)"
            >
              <span class="ms-icon !text-[17px]" aria-hidden="true">straighten</span>
              <span>Fokus Jarak di Peta</span>
            </button>
            <button
              type="button"
              aria-label="Bagikan informasi wilayah"
              title="Bagikan"
              class="h-9 px-3 rounded-[10px] border border-hairline hover:bg-paper text-ink text-[12px] font-semibold cursor-pointer"
              @click="store.openShareModal(areaVolcano.ga_code)"
            >
              Bagikan
            </button>
          </div>
        </template>

        <!-- Clean Empty State with 2 Direct Action Buttons -->
        <div v-else class="p-4 rounded-xl bg-paper border border-hairline space-y-3 text-center">
          <span class="ms-icon !text-[28px] text-basalt-dark mx-auto" aria-hidden="true">
            location_searching
          </span>
          <div class="space-y-1">
            <div class="font-bold text-ink text-[14px]">Cek Zona Bahaya Lokasi</div>
            <p class="text-[12px] text-slatex leading-relaxed">
              Cari desa atau pilih titik di peta untuk melihat jarak ke gunung terdekat dan status
              KRB resmi PVMBG.
            </p>
          </div>
          <div class="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              class="h-9 px-2.5 rounded-[10px] bg-basalt hover:brightness-95 text-zinc-900 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              @click="store.locateMyGpsInDesaTab()"
            >
              <span class="ms-icon !text-[17px]" aria-hidden="true">my_location</span>
              <span>Gunakan GPS</span>
            </button>
            <button
              type="button"
              class="h-9 px-2.5 rounded-[10px] bg-white border border-hairline hover:bg-basalt-soft/60 text-ink text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              @click="store.startPickMapLocation()"
            >
              <span class="ms-icon !text-[17px] text-basalt-dark" aria-hidden="true"
                >add_location_alt</span
              >
              <span>Pilih di Peta</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ========================================================= -->
    <!-- TAB 3: KEJADIAN 24 JAM                                    -->
    <!-- ========================================================= -->
    <div v-show="store.activePanelTab === 'kejadian'" class="flex-1 flex flex-col min-h-0">
      <div
        class="px-4 py-2.5 border-b border-hairline flex items-center gap-1.5 overflow-x-auto thin-scroll shrink-0"
      >
        <button
          v-for="f in [
            { key: 'all', label: 'Semua' },
            { key: 'ven', label: 'Letusan' },
            { key: 'quake', label: 'Gempa' },
            { key: 'landslide', label: 'Longsor' },
            { key: 'hoax', label: 'Hoaks' },
          ]"
          :key="f.key"
          type="button"
          class="px-2.5 py-1 rounded-full text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
          :class="
            eventFilter === f.key
              ? 'bg-basalt text-zinc-900'
              : 'bg-paper text-slatex hover:text-ink'
          "
          @click="eventFilter = f.key"
        >
          {{ f.label }}
        </button>
      </div>

      <div
        class="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-6 thin-scroll divide-y divide-hairline"
        style="contain: paint"
      >
        <div v-if="!filteredEvents.length" class="p-4 text-[13px] text-slatex text-center">
          Belum ada laporan kejadian pada kategori ini.
        </div>
        <button
          v-for="ev in filteredEvents"
          :key="ev.id"
          type="button"
          class="w-full text-left px-4 py-2.5 hover:bg-paper transition-colors space-y-0.5 cursor-pointer"
          :class="
            (ev.type === 'landslide' && store.selectedLandslide?.id === ev.id) ||
            (ev.type === 'quake' && store.selectedEarthquake?.id === ev.id)
              ? 'bg-basalt-soft/50'
              : ''
          "
          @click="handleEventClick(ev)"
        >
          <div class="flex items-center justify-between gap-2 text-[11.5px]">
            <span
              class="font-bold px-1.5 py-0.5 rounded"
              :style="{ background: ev.bg || '#FEF3C7', color: ev.color || '#B45309' }"
            >
              {{ ev.badge || ev.type || 'Info' }}
            </span>
            <span class="text-slatex tabular-nums truncate">{{ ev.time || ev.date || '' }}</span>
          </div>
          <div class="text-[13.5px] font-bold text-ink leading-snug whitespace-normal pt-0.5">
            {{ ev.shortLocation || ev.area || ev.title }}
          </div>
          <div class="text-[12px] text-slatex leading-snug whitespace-normal line-clamp-2">
            {{ ev.type === 'landslide' ? ev.title : ev.detail || ev.summary || '' }}
          </div>
        </button>
      </div>
    </div>

    <!-- ========================================================= -->
    <!-- TAB 4: GLOSARIUM VISUAL INTERAKTIF (6 DIAGRAM SVG UTUH)   -->
    <!-- ========================================================= -->
    <div v-show="store.activePanelTab === 'glosarium'" class="flex-1 flex flex-col min-h-0">
      <div class="px-4 py-3 border-b border-hairline shrink-0">
        <div class="grid grid-cols-3 gap-1.5 text-[12px] font-semibold">
          <button
            v-for="(g, i) in VISUAL_GLOSSARY"
            :key="g.layerKey"
            type="button"
            class="min-h-8 px-2 py-1.5 rounded-lg border transition-colors text-center truncate cursor-pointer"
            :class="
              store.currentGlossaryIdx === i
                ? 'bg-basalt text-zinc-900 border-basalt'
                : 'bg-paper text-slatex border-hairline hover:text-ink'
            "
            @click="store.currentGlossaryIdx = i"
          >
            {{ g.pill }}
          </button>
        </div>
      </div>

      <div
        class="flex-1 overflow-y-auto thin-scroll px-4 pt-3 pb-6 space-y-3 text-[13px]"
        style="contain: paint"
      >
        <!-- Header & Live Layer Sync Status -->
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="font-bold text-[15px] text-ink leading-snug">{{ activeGlossary.term }}</div>
            <div class="text-[11px] text-slatex mt-0.5">{{ activeGlossary.apiBadge }}</div>
          </div>
          <span
            class="text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0"
            :class="isGlossaryLayerOn ? 'bg-basalt-soft text-basalt-dark' : 'bg-paper text-slatex'"
          >
            {{ isGlossaryLayerOn ? 'Aktif di Peta' : 'Nonaktif' }}
          </span>
        </div>

        <!-- Full Interactive Concept SVG Diagram -->
        <div
          class="rounded-xl border border-hairline bg-paper p-2 overflow-hidden"
          v-html="activeGlossary.svg"
        ></div>

        <!-- Explanation & Actual Example -->
        <p class="text-[13px] text-ink leading-relaxed">{{ activeGlossary.desc }}</p>
        <div
          class="p-2.5 rounded-xl bg-paper border border-hairline text-[12px] text-slatex leading-relaxed"
        >
          <strong class="text-ink">Contoh data:</strong> {{ activeGlossary.example }}
        </div>

        <!-- Sync Layer Toggle Action -->
        <button
          type="button"
          class="w-full min-h-[44px] lg:min-h-0 lg:h-9 rounded-[10px] font-semibold text-[12.5px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          :class="
            isGlossaryLayerOn
              ? 'bg-paper border border-hairline text-ink hover:bg-hairline/40'
              : 'bg-basalt hover:brightness-95 text-zinc-900'
          "
          @click="store.toggleLayer(activeGlossary.layerKey)"
        >
          <span class="ms-icon !text-[18px]" aria-hidden="true">layers</span>
          <span>
            {{
              isGlossaryLayerOn
                ? `Matikan Layer ${activeGlossary.pill} di Peta`
                : `Aktifkan Layer ${activeGlossary.pill} di Peta`
            }}
          </span>
        </button>
      </div>
    </div>

    <!-- Mobile & Tablet Portrait Compact Attribution Footer (Pinned Across All 4 Tabs) -->
    <template v-if="isCompactViewport" #footer>
      <div
        class="relative z-20 px-3.5 py-2 border-t border-hairline bg-white text-[11px] leading-tight text-slatex flex items-center justify-between gap-2 shrink-0"
      >
        <span class="whitespace-normal">
          MAGMA Indonesia, PVMBG · {{ compactTimeText }} · Bukan kanal peringatan resmi PVMBG.
        </span>
        <button
          type="button"
          aria-label="Lihat detail sumber data dan kontak darurat"
          class="min-h-8 px-2 text-basalt-dark font-semibold shrink-0 cursor-pointer inline-flex items-center"
          @click="store.openAboutModal()"
        >
          Info
        </button>
      </div>
    </template>
  </component>
</template>
