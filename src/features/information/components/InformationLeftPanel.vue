<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useInformationStore } from '../store/useInformationStore'
import { searchLocationId } from '@/shared/api/modules/nominatimApi'
import { VISUAL_GLOSSARY } from '../data/fallbackMagmaData'
import {
  areaGeo,
  levelMeta,
  LEVEL_ARTI,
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

// Mobile & Area search state
const mobileQuery = ref('')
const showMobileDrop = ref(false)
const mobileSearchRef = ref(null)

const areaQuery = ref('')
const showAreaDrop = ref(false)
const areaSearchRef = ref(null)
const nomResults = ref([])
const nomLoading = ref(false)
let nomTimer = null
let nomSeq = 0

async function runNominatimSearch(q) {
  const clean = q.trim()
  if (clean.length < 3) {
    nomResults.value = []
    nomLoading.value = false
    return
  }
  const reqId = ++nomSeq
  nomLoading.value = true
  const list = await searchLocationId(clean)
  if (reqId !== nomSeq) return
  nomResults.value = list
  nomLoading.value = false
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
  showAreaDrop.value = true
  runNominatimSearch(clean)
}

function pickNominatimArea(item) {
  showAreaDrop.value = false
  areaQuery.value = item.name
  store.selectSearchLocation(item)
}

const eventFilter = ref('all')

function matchesFilter(q) {
  const s = q.trim().toLowerCase()
  if (!s) return { areas: [], volcanoes: [] }
  return {
    areas: store.areas.filter(
      (a) => a.name.toLowerCase().includes(s) || a.regency.toLowerCase().includes(s),
    ),
    volcanoes: store.volcanoes.filter(
      (v) =>
        v.ga_nama_gapi.toLowerCase().includes(s) || v.ga_kab_gapi.toLowerCase().includes(s),
    ),
  }
}

const mobileMatches = computed(() => matchesFilter(mobileQuery.value))
const areaMatches = computed(() => matchesFilter(areaQuery.value))

// Tab 1: Volcano list
const filteredVolcanoes = computed(() => {
  let list = store.activeLevelFilter
    ? store.volcanoes.filter((v) => v.ga_status === store.activeLevelFilter)
    : store.volcanoes
  if (store.onlyInView && props.mapBounds) {
    list = list.filter((v) => props.mapBounds.contains([v.ga_lat_gapi, v.ga_lon_gapi]))
  }
  return list
})

// Tab 2: Selected area
const selectedArea = computed(() => store.selectedArea)
const geo = computed(() =>
  selectedArea.value ? areaGeo(selectedArea.value, store.volcanoes) : null,
)
const areaVolcano = computed(() => geo.value?.v || store.volcanoes[0])
const areaMeta = computed(() => levelMeta(areaVolcano.value?.ga_status || 1))
const isAreaWatched = computed(() =>
  selectedArea.value ? store.watchedAreas.includes(selectedArea.value.id) : false,
)
const radarMarkup = computed(() =>
  selectedArea.value && geo.value ? areaRadarSvg(selectedArea.value, geo.value) : '',
)
const rulerMarkup = computed(() =>
  selectedArea.value && geo.value ? areaRulerSvg(selectedArea.value, geo.value) : '',
)

const watchedAreaObjects = computed(() =>
  store.watchedAreas.map((id) => store.areas.find((x) => x.id === id)).filter(Boolean),
)

const activeHazardDetail = ref('krb') // 'krb' | 'longsor' | 'gempa' | 'tsunami'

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
  if (!selectedArea.value) return { label: '-', level: 0, isLive: false }
  const live = activeAreaHazard.value?.data
  if (live) {
    if (live.volcano) {
      const indga = Number(live.volcano.indga) || 0
      return {
        label: shortKrbLabel(live.volcano),
        level: Math.min(3, Math.max(1, indga || 2)),
        isLive: true,
      }
    }
    return { label: 'Di Luar KRB', level: 0, isLive: true }
  }
  return {
    label: selectedArea.value.krb.replace('Gunung Api ', ''),
    level: selectedArea.value.krbClass || 0,
    isLive: false,
  }
})

const areaLandslideDisplay = computed(() => {
  if (!selectedArea.value) return { label: '-', level: 0, isLive: false }
  const live = activeAreaHazard.value?.data
  if (live) {
    const label = (live.ground_movement?.unsur || 'Tidak Terpetakan')
      .replace('Kerentanan ', '')
      .trim()
    return { label, level: sevFromText(label), isLive: true }
  }
  const fb = selectedArea.value.groundMove.replace('Kerentanan ', '')
  return { label: fb, level: sevFromText(selectedArea.value.groundMove), isLive: false }
})

const areaQuakeDisplay = computed(() => {
  if (!selectedArea.value) return { label: '-', level: 0, isLive: false }
  const live = activeAreaHazard.value?.data
  if (live) {
    const raw = live.earthquake?.kelas || live.earthquake?.namobj || 'Tidak Terpetakan'
    return { label: shortQuakeLabel(raw), level: sevFromText(raw), isLive: true }
  }
  const fb = shortQuakeLabel(selectedArea.value.quakeMmi)
  return { label: fb, level: sevFromText(selectedArea.value.quakeMmi), isLive: false }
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
    const maxItem = candidates.reduce((best, cur) => (cur.lvl > best.lvl ? cur : best), candidates[0])
    activeHazardDetail.value = maxItem && maxItem.lvl > 1 ? maxItem.key : 'krb'
  },
  { immediate: true },
)

const areaSourceMeta = computed(() => {
  if (!selectedArea.value) return { label: 'Wilayah', dotClass: 'bg-basalt' }
  if (selectedArea.value.sourceType === 'gps') {
    return { label: 'Lokasi GPS', dotClass: 'bg-basalt' }
  }
  if (selectedArea.value.sourceType === 'map') {
    return { label: 'Titik Peta', dotClass: 'bg-lvl3' }
  }
  if (selectedArea.value.sourceType === 'search') {
    return { label: 'Pencarian', dotClass: 'bg-basalt' }
  }
  return { label: 'Wilayah', dotClass: 'bg-slatex' }
})

const showAreaSubtitle = computed(() => {
  if (!selectedArea.value?.regency) return false
  return (
    selectedArea.value.regency.trim().toLowerCase() !==
    String(selectedArea.value.name || '').trim().toLowerCase()
  )
})

// Tab 3: Events
const filteredEvents = computed(() =>
  eventFilter.value === 'all'
    ? store.events
    : store.events.filter((e) => e.type === eventFilter.value),
)

// Tab 4: Glossary
const activeGlossary = computed(
  () => VISUAL_GLOSSARY[store.currentGlossaryIdx] || VISUAL_GLOSSARY[0],
)
const isGlossaryLayerOn = computed(() => !!store.layerState[activeGlossary.value.layerKey])

function onDocClick(e) {
  if (mobileSearchRef.value && !mobileSearchRef.value.contains(e.target)) {
    showMobileDrop.value = false
  }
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
  <aside
    v-show="store.leftSheetOpen"
    class="absolute top-2.5 bottom-2.5 left-2.5 z-30 w-[calc(100%-1.25rem)] max-w-[292px] xl:max-w-[304px] rounded-2xl bg-white/92 backdrop-blur-md border border-white/60 ring-1 ring-black/5 shadow-float flex flex-col overflow-hidden"
  >
    <div class="flex flex-col h-full">
      <!-- 4 Compact Feature Tabs + Collapse Panel -->
      <div
        class="px-2.5 py-2 border-b border-hairline/80 bg-white flex items-center justify-between gap-1.5 shrink-0"
      >
        <div class="grid grid-cols-4 gap-0.5 flex-1 bg-paper p-0.5 rounded-xl text-[10.5px] font-bold">
          <button
            v-for="tab in [
              { key: 'gunung', label: 'Gunung' },
              { key: 'desa', label: 'Cek Desa' },
              { key: 'kejadian', label: '24 Jam' },
              { key: 'glosarium', label: 'Glosarium' },
            ]"
            :key="tab.key"
            type="button"
            :class="
              store.activePanelTab === tab.key
                ? 'py-1.5 px-0.5 rounded-lg bg-white text-basalt shadow-xs flex items-center justify-center transition-all cursor-pointer'
                : 'py-1.5 px-0.5 rounded-lg text-slatex hover:text-ink flex items-center justify-center transition-all cursor-pointer'
            "
            @click="store.setPanelTab(tab.key)"
          >
            {{ tab.label }}
          </button>
        </div>
        <button
          type="button"
          title="Perluas peta"
          aria-label="Sembunyikan panel"
          class="w-8 h-8 shrink-0 rounded-lg bg-paper/70 hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          @click="store.leftSheetOpen = false"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
      </div>

      <!-- TAB 1: GUNUNG API -->
      <div v-show="store.activePanelTab === 'gunung'" class="flex-1 flex flex-col min-h-0">
        <div class="px-3.5 py-2.5 border-b border-hairline bg-white space-y-2.5 shrink-0">
          <!-- Mobile search -->
          <div ref="mobileSearchRef" class="relative md:hidden">
            <svg
              class="w-3.5 h-3.5 text-slatex absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <circle cx="11" cy="11" r="8"></circle>
              <path d="m21 21-4.3-4.3"></path>
            </svg>
            <input
              v-model="mobileQuery"
              type="text"
              placeholder="Cari gunung atau desa..."
              autocomplete="off"
              class="w-full py-1.5 pl-8 pr-3 text-xs bg-paper border border-hairline rounded-lg focus:outline-none focus:border-basalt focus:bg-white"
              @input="showMobileDrop = !!mobileQuery.trim()"
              @focus="showMobileDrop = !!mobileQuery.trim()"
            />
            <div
              v-if="showMobileDrop"
              class="absolute left-0 right-0 top-9 bg-white border border-hairline rounded-xl shadow-float overflow-hidden z-50"
            >
              <template v-if="mobileMatches.areas.length || mobileMatches.volcanoes.length">
                <button
                  v-for="a in mobileMatches.areas"
                  :key="'ma-' + a.id"
                  type="button"
                  class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline flex items-center justify-between text-xs"
                  @click="
                    showMobileDrop = false;
                    store.setPanelTab('desa');
                    store.selectArea(a.id, true)
                  "
                >
                  <div>
                    <strong class="text-ink">{{ a.name }}</strong>
                    <div class="text-[11px] text-slatex">{{ a.regency }}</div>
                  </div>
                  <span class="font-mono text-[10px] font-bold text-basalt">DESA</span>
                </button>
                <button
                  v-for="v in mobileMatches.volcanoes"
                  :key="'mv-' + v.ga_code"
                  type="button"
                  class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline flex items-center justify-between text-xs"
                  @click="
                    showMobileDrop = false;
                    store.selectVolcano(v.ga_code, true)
                  "
                >
                  <div>
                    <strong class="text-ink">Gunung {{ v.ga_nama_gapi }}</strong>
                    <div class="text-[11px] text-slatex">{{ v.ga_prov_gapi }}</div>
                  </div>
                  <span class="font-mono text-[10px] font-bold text-lvl3">L{{ v.ga_status }}</span>
                </button>
              </template>
              <div v-else class="p-3 text-xs text-slatex">
                Tidak ditemukan "{{ mobileQuery.trim() }}".
              </div>
            </div>
          </div>

          <!-- 4 Level Counters -->
          <div class="grid grid-cols-4 gap-1.5">
            <button
              v-for="cnt in [
                { lvl: 4, count: 0, label: 'Awas', text: 'text-lvl4', dot: 'bg-lvl4', ring: 'hover:border-lvl4/40' },
                { lvl: 3, count: 4, label: 'Siaga', text: 'text-lvl3', dot: 'bg-lvl3', ring: 'hover:border-lvl3/40' },
                { lvl: 2, count: 22, label: 'Waspada', text: 'text-lvl2', dot: 'bg-lvl2', ring: 'hover:border-lvl2/40' },
                { lvl: 1, count: 43, label: 'Normal', text: 'text-lvl1', dot: 'bg-lvl1', ring: 'hover:border-lvl1/40' },
              ]"
              :key="cnt.lvl"
              type="button"
              :class="[
                'rounded-xl bg-paper/80 border border-hairline/80 py-1.5 px-1 text-center transition-all cursor-pointer',
                cnt.ring,
                store.activeLevelFilter === cnt.lvl ? 'bg-white ring-2 ring-basalt border-basalt' : '',
              ]"
              @click="store.filterSheetLevel(cnt.lvl)"
            >
              <div :class="['font-mono tabular-nums text-sm font-extrabold leading-none', cnt.text]">
                {{ cnt.count }}
              </div>
              <div class="flex items-center justify-center gap-1 text-[10px] font-semibold text-slatex mt-1">
                <span :class="['w-1.5 h-1.5 rounded-full', cnt.dot]"></span>
                <span>{{ cnt.label }}</span>
              </div>
            </button>
          </div>

          <div class="flex items-center justify-between text-[11px] text-slatex">
            <label class="flex items-center gap-1.5 cursor-pointer">
              <input v-model="store.onlyInView" type="checkbox" class="accent-basalt rounded" />
              <span>Hanya di area peta</span>
            </label>
            <button
              v-if="store.activeLevelFilter !== 0"
              type="button"
              class="font-bold text-basalt hover:underline cursor-pointer"
              @click="store.filterSheetLevel(0)"
            >
              Reset filter
            </button>
          </div>
        </div>

        <!-- Volcano List -->
        <div class="flex-1 overflow-y-auto thin-scroll p-2 space-y-1 bg-white">
          <div v-if="!filteredVolcanoes.length" class="p-6 text-center text-xs text-slatex">
            Tidak ada gunung api pada filter/area peta ini.
          </div>
          <button
            v-for="v in filteredVolcanoes"
            :key="v.ga_code"
            type="button"
            :class="[
              'w-full text-left px-3 py-2.5 rounded-xl transition-all flex items-start gap-2.5 cursor-pointer border',
              store.selectedVolcanoCode === v.ga_code && store.trayMode !== 'closed'
                ? 'bg-basalt-soft/60 border-basalt/25'
                : 'bg-white border-transparent hover:bg-paper/80 hover:border-hairline/60',
            ]"
            @click="store.selectVolcano(v.ga_code, true)"
          >
            <div class="flex-1 min-w-0 space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-[13px] text-ink truncate">
                  Gunung {{ v.ga_nama_gapi }}
                </span>
                <div class="flex items-center gap-1 shrink-0">
                  <span
                    v-if="v.hoaxAlerts && v.hoaxAlerts.length"
                    class="inline-flex items-center px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-lvl4/10 text-lvl4 border border-lvl4/25"
                  >
                    Hoaks
                  </span>
                  <span
                    class="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded"
                    :style="{
                      background: levelMeta(v.ga_status).bg,
                      color: levelMeta(v.ga_status).hex,
                      border: `1px solid ${levelMeta(v.ga_status).border}`,
                    }"
                  >
                    {{ levelMeta(v.ga_status).short }}
                  </span>
                </div>
              </div>
              <div class="flex items-center justify-between gap-2 text-[11px] text-slatex">
                <span class="truncate">{{ v.ga_prov_gapi }}</span>
                <span class="font-mono tabular-nums text-[10.5px] shrink-0">
                  Radius <strong class="text-ink">{{ v.radiusKm }} km</strong>
                </span>
              </div>
            </div>
          </button>
        </div>
      </div>

      <!-- TAB 2: CEK DESA / WILAYAH -->
      <div v-show="store.activePanelTab === 'desa'" class="flex-1 flex flex-col min-h-0">
        <div class="px-3.5 py-3 border-b border-hairline bg-white space-y-2.5 shrink-0">
          <div class="flex items-center gap-1.5">
            <div ref="areaSearchRef" class="relative flex-1 min-w-0">
              <svg
                class="w-3.5 h-3.5 text-slatex absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <circle cx="11" cy="11" r="8"></circle>
                <path d="m21 21-4.3-4.3"></path>
              </svg>
              <input
                v-model="areaQuery"
                type="text"
                placeholder="Ketik desa / kecamatan / kota..."
                autocomplete="off"
                class="w-full h-9 pl-8 pr-7 text-xs bg-paper border border-hairline rounded-lg focus:outline-none focus:border-basalt focus:bg-white"
                @input="onAreaSearchInput"
                @focus="showAreaDrop = !!areaQuery.trim()"
                @keydown.enter.prevent="onAreaSearchEnter"
              />
              <button
                v-if="areaQuery"
                type="button"
                aria-label="Hapus pencarian"
                title="Hapus pencarian"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-slatex hover:text-ink cursor-pointer"
                @click="
                  areaQuery = '';
                  nomResults = [];
                  nomLoading = false;
                  showAreaDrop = false
                "
              >
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
              <div
                v-if="showAreaDrop"
                class="absolute left-0 right-0 top-10 bg-white border border-hairline rounded-xl shadow-float overflow-hidden z-40 max-h-64 overflow-y-auto thin-scroll"
              >
                <template v-if="areaMatches.areas.length || areaMatches.volcanoes.length || nomResults.length">
                  <button
                    v-for="a in areaMatches.areas"
                    :key="'da-' + a.id"
                    type="button"
                    class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline flex items-center justify-between text-xs cursor-pointer"
                    @click="
                      showAreaDrop = false;
                      store.selectArea(a.id, true)
                    "
                  >
                    <div class="min-w-0 pr-2">
                      <strong class="text-ink block truncate">{{ a.name }}</strong>
                      <div class="text-[11px] text-slatex truncate">{{ a.regency }}</div>
                    </div>
                    <span class="font-mono text-[9.5px] font-bold text-basalt shrink-0">DESA</span>
                  </button>
                  <button
                    v-for="item in nomResults"
                    :key="'dn-' + item.id"
                    type="button"
                    class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline flex items-center justify-between text-xs cursor-pointer"
                    @click="pickNominatimArea(item)"
                  >
                    <div class="min-w-0 pr-2">
                      <strong class="text-ink block truncate">{{ item.name }}</strong>
                      <div class="text-[11px] text-slatex truncate">{{ item.regency }}</div>
                    </div>
                    <span class="font-mono text-[9.5px] font-bold text-slatex shrink-0">WILAYAH</span>
                  </button>
                  <button
                    v-for="v in areaMatches.volcanoes"
                    :key="'dv-' + v.ga_code"
                    type="button"
                    class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline flex items-center justify-between text-xs cursor-pointer"
                    @click="
                      showAreaDrop = false;
                      store.selectVolcano(v.ga_code, true)
                    "
                  >
                    <div class="min-w-0 pr-2">
                      <strong class="text-ink block truncate">Gunung {{ v.ga_nama_gapi }}</strong>
                      <div class="text-[11px] text-slatex truncate">{{ v.ga_prov_gapi }}</div>
                    </div>
                    <span class="font-mono text-[9.5px] font-bold text-lvl3 shrink-0">L{{ v.ga_status }}</span>
                  </button>
                </template>
                <div v-if="nomLoading" class="px-3 py-2 text-[11px] text-basalt font-medium bg-paper/60">
                  Mencari wilayah...
                </div>
                <div
                  v-else-if="!areaMatches.areas.length && !areaMatches.volcanoes.length && !nomResults.length"
                  class="p-3 text-xs text-slatex"
                >
                  Tidak ditemukan "{{ areaQuery.trim() }}".
                </div>
              </div>
            </div>

            <button
              type="button"
              title="Gunakan Lokasi GPS Saya"
              aria-label="Gunakan Lokasi GPS Saya"
              :disabled="store.gpsLocating || store.myLocationLoading"
              :class="
                selectedArea?.id === 'custom-map-point' && selectedArea?.sourceType === 'gps'
                  ? 'w-9 h-9 shrink-0 rounded-lg bg-basalt text-white border border-basalt flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60'
                  : 'w-9 h-9 shrink-0 rounded-lg bg-paper border border-hairline text-ink hover:border-basalt hover:text-basalt flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60'
              "
              @click="store.locateMyGpsInDesaTab()"
            >
              <svg
                v-if="store.gpsLocating"
                class="w-4 h-4 animate-spin"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
              <svg
                v-else
                class="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
              </svg>
            </button>

            <button
              type="button"
              title="Pilih Titik Langsung di Peta"
              aria-label="Pilih Titik Langsung di Peta"
              :class="
                store.isPickingMapLocation
                  ? 'w-9 h-9 shrink-0 rounded-lg bg-basalt text-white border border-basalt flex items-center justify-center transition-colors cursor-pointer'
                  : 'w-9 h-9 shrink-0 rounded-lg bg-paper border border-hairline text-ink hover:border-basalt hover:text-basalt flex items-center justify-center transition-colors cursor-pointer'
              "
              @click="
                store.isPickingMapLocation
                  ? store.cancelPickMapLocation()
                  : store.startPickMapLocation()
              "
            >
              <svg
                class="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
                <circle cx="12" cy="11" r="2" />
              </svg>
            </button>
          </div>

          <div class="flex flex-nowrap items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
            <button
              v-for="a in store.areas"
              :key="a.id"
              type="button"
              :class="
                selectedArea?.id === a.id
                  ? 'shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors bg-basalt text-white border-basalt cursor-pointer'
                  : 'shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors bg-paper text-ink border-hairline hover:border-basalt cursor-pointer'
              "
              @click="store.selectArea(a.id, true)"
            >
              {{ a.name.replace(/^(Desa|Kec\.|Kota)\s+/, '') }}
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto thin-scroll px-3.5 py-3 space-y-3 bg-white">
          <div
            v-if="store.gpsLocating"
            class="p-3 rounded-xl bg-basalt-soft/60 border border-basalt/30 text-[11px] font-medium text-basalt"
          >
            Mengambil koordinat GPS Anda dan memeriksa zona PVMBG...
          </div>

          <div
            v-else-if="store.gpsError"
            class="p-3 rounded-xl bg-lvl4/10 border border-lvl4/25 text-[11px] font-medium text-lvl4"
          >
            {{ store.gpsError }}
          </div>

          <div v-if="selectedArea && geo" class="space-y-3">
            <div class="space-y-1">
              <div class="flex items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span
                    class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-paper border border-hairline text-[10px] font-semibold text-ink"
                  >
                    <span :class="['w-1.5 h-1.5 rounded-full', areaSourceMeta.dotClass]"></span>
                    <span>{{ areaSourceMeta.label }}</span>
                  </span>
                  <span
                    v-if="activeAreaHazard?.isLive"
                    class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-basalt-soft border border-basalt/25 font-mono text-[10px] font-bold text-basalt"
                  >
                    LIVE PVMBG
                  </span>
                  <span class="font-mono tabular-nums text-[10px] text-slatex">
                    {{ Number(selectedArea.lat).toFixed(4) }}, {{ Number(selectedArea.lng).toFixed(4) }}
                  </span>
                </div>
                <button
                  type="button"
                  title="Hapus hasil dan reset pilihan"
                  class="inline-flex items-center gap-1 py-1 px-1.5 rounded-md text-[11px] font-semibold text-slatex hover:text-lvl4 hover:bg-paper transition-colors shrink-0 cursor-pointer"
                  @click="store.clearSelectedArea()"
                >
                  <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                  <span>Reset</span>
                </button>
              </div>

              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-extrabold text-base text-ink leading-tight">
                    {{ selectedArea.name }}
                  </div>
                  <div v-if="showAreaSubtitle" class="text-[11px] text-slatex mt-0.5">
                    {{ selectedArea.regency }}
                  </div>
                </div>
                <button
                  v-if="selectedArea.id !== 'custom-map-point'"
                  type="button"
                  :class="
                    isAreaWatched
                      ? 'px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors shrink-0 bg-basalt-soft border-basalt text-basalt cursor-pointer'
                      : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors shrink-0 bg-white border-hairline hover:border-basalt text-ink cursor-pointer'
                  "
                  @click="store.toggleWatchArea(selectedArea.id)"
                >
                  {{ isAreaWatched ? 'Dipantau' : '+ Pantau' }}
                </button>
              </div>
            </div>

            <div class="rounded-xl bg-paper border border-hairline p-2.5 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span
                  v-if="geo.inside"
                  class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                  :style="{
                    background: areaMeta.bg,
                    color: areaMeta.hex,
                    border: `1px solid ${areaMeta.border}`,
                  }"
                >
                  Di dalam radius resmi
                </span>
                <span
                  v-else
                  class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-basalt-soft text-basalt border border-basalt/25"
                >
                  Di luar radius resmi
                </span>
                <span
                  class="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0"
                  :style="{ background: areaMeta.bg, color: areaMeta.hex }"
                >
                  {{ areaMeta.short }}
                </span>
              </div>

              <div class="flex items-center gap-2.5">
                <div
                  class="w-[88px] h-[88px] shrink-0 [&>svg]:w-full [&>svg]:h-full"
                  v-html="radarMarkup"
                ></div>
                <div class="flex-1 min-w-0 text-left">
                  <div class="text-xl font-extrabold tabular-nums text-ink leading-none">
                    {{ fmtNum(geo.D) }} <span class="text-xs font-bold text-slatex">km</span>
                  </div>
                  <div class="text-[11px] text-slatex leading-snug mt-1">
                    arah <strong class="text-ink">{{ arahLabel(geo.brg) }}</strong> dari puncak
                    <strong class="text-ink">G. {{ areaVolcano.ga_nama_gapi }}</strong>
                  </div>
                </div>
              </div>

              <div class="pt-2 border-t border-hairline/60" v-html="rulerMarkup"></div>
            </div>

            <div v-if="activeAreaHazard?.loading" class="text-[10.5px] font-mono text-basalt">
              Memuat data zona geohazard PVMBG...
            </div>

            <!-- 3 atau 4 Kartu Ringkas Klik-Aktif -->
            <div
              :class="
                areaTsunamiDisplay
                  ? 'grid grid-cols-2 gap-2 text-[11px]'
                  : 'grid grid-cols-3 gap-2 text-[11px]'
              "
            >
              <button
                type="button"
                :class="[
                  'p-2 rounded-lg border text-left transition-colors cursor-pointer',
                  activeHazardDetail === 'krb'
                    ? 'bg-basalt-soft/50 border-basalt ring-1 ring-basalt'
                    : 'bg-paper border-hairline hover:border-basalt/60',
                ]"
                @click="activeHazardDetail = 'krb'"
              >
                <div class="text-[10px] font-semibold text-slatex">KRB</div>
                <div class="font-bold text-[11px] text-ink mt-0.5 leading-tight line-clamp-2">
                  {{ areaKrbDisplay.label }}
                </div>
                <div v-html="sevMeterHtml(areaKrbDisplay.level)"></div>
              </button>

              <button
                type="button"
                :class="[
                  'p-2 rounded-lg border text-left transition-colors cursor-pointer',
                  activeHazardDetail === 'longsor'
                    ? 'bg-basalt-soft/50 border-basalt ring-1 ring-basalt'
                    : 'bg-paper border-hairline hover:border-basalt/60',
                ]"
                @click="activeHazardDetail = 'longsor'"
              >
                <div class="text-[10px] font-semibold text-slatex">Longsor</div>
                <div class="font-bold text-[11px] text-ink mt-0.5 leading-tight line-clamp-2">
                  {{ areaLandslideDisplay.label }}
                </div>
                <div v-html="sevMeterHtml(areaLandslideDisplay.level)"></div>
              </button>

              <button
                type="button"
                :class="[
                  'p-2 rounded-lg border text-left transition-colors cursor-pointer',
                  activeHazardDetail === 'gempa'
                    ? 'bg-basalt-soft/50 border-basalt ring-1 ring-basalt'
                    : 'bg-paper border-hairline hover:border-basalt/60',
                ]"
                @click="activeHazardDetail = 'gempa'"
              >
                <div class="text-[10px] font-semibold text-slatex">Gempa</div>
                <div class="font-bold text-[11px] text-ink mt-0.5 leading-tight line-clamp-2">
                  {{ areaQuakeDisplay.label }}
                </div>
                <div v-html="sevMeterHtml(areaQuakeDisplay.level)"></div>
              </button>

              <button
                v-if="areaTsunamiDisplay"
                type="button"
                :class="[
                  'p-2 rounded-lg border text-left transition-colors cursor-pointer',
                  activeHazardDetail === 'tsunami'
                    ? 'bg-basalt-soft/50 border-basalt ring-1 ring-basalt'
                    : 'bg-paper border-hairline hover:border-basalt/60',
                ]"
                @click="activeHazardDetail = 'tsunami'"
              >
                <div class="text-[10px] font-semibold text-slatex">Tsunami</div>
                <div class="font-bold text-[11px] text-ink mt-0.5 leading-tight line-clamp-2">
                  {{ areaTsunamiDisplay.label }}
                </div>
                <div v-html="sevMeterHtml(areaTsunamiDisplay.level)"></div>
              </button>
            </div>

            <!-- 1 Kotak Penjelasan Bersama Lebar Penuh -->
            <div class="p-3 rounded-xl bg-paper border border-hairline text-[11px] space-y-2">
              <template v-if="activeHazardDetail === 'krb'">
                <div class="font-bold text-ink">
                  {{
                    activeAreaHazard?.data?.volcano?.namobj ||
                    (activeAreaHazard?.data
                      ? 'Di Luar KRB Gunung Api'
                      : selectedArea.krb)
                  }}
                </div>
                <p class="text-slatex leading-relaxed">
                  <template v-if="activeAreaHazard?.data">
                    {{
                      activeAreaHazard.data.volcano?.remark ||
                      'Di luar poligon KRB Gunung Api yang terpetakan PVMBG.'
                    }}
                  </template>
                  <template v-else>
                    {{ selectedArea.krb }}
                  </template>
                </p>
                <div
                  v-if="activeAreaHazard?.data?.volcano_advisory?.remark"
                  class="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10.5px] text-amber-900 leading-snug"
                >
                  <strong class="font-semibold">Catatan Advisory (Bukan KRB):</strong>
                  {{ activeAreaHazard.data.volcano_advisory.remark }}
                </div>
              </template>

              <template v-else-if="activeHazardDetail === 'longsor'">
                <div class="font-bold text-ink">
                  Gerakan Tanah ·
                  {{ activeAreaHazard?.data?.ground_movement?.unsur || selectedArea.groundMove }}
                </div>
                <p class="text-slatex leading-relaxed">
                  {{
                    activeAreaHazard?.data?.ground_movement?.keterangan ||
                    'Informasi kerentanan gerakan tanah resmi PVMBG untuk titik lokasi ini.'
                  }}
                </p>
              </template>

              <template v-else-if="activeHazardDetail === 'gempa'">
                <div class="font-bold text-ink">
                  KRB Gempabumi ·
                  {{ activeAreaHazard?.data?.earthquake?.kelas || selectedArea.quakeMmi }}
                </div>
                <p class="text-slatex leading-relaxed">
                  {{
                    activeAreaHazard?.data?.earthquake?.namobj ||
                    selectedArea.quakeMmi
                  }}
                </p>
              </template>

              <template v-else-if="activeHazardDetail === 'tsunami' && areaTsunamiDisplay">
                <div class="font-bold text-ink">
                  KRB Tsunami · {{ areaTsunamiDisplay.label }}
                </div>
                <p class="text-slatex leading-relaxed">
                  Wilayah: {{ areaTsunamiDisplay.wilayah }}
                  <template v-if="areaTsunamiDisplay.tahun">
                    · Tahun {{ areaTsunamiDisplay.tahun }}
                  </template>
                </p>
              </template>

              <div class="pt-1.5 border-t border-hairline font-mono text-[10px] text-slatex">
                Sumber: MAGMA Indonesia, PVMBG (/my-location) · Koordinat tidak disimpan di server
              </div>
            </div>

            <div class="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                class="col-span-2 py-2 rounded-lg bg-basalt hover:bg-basalt-dark text-white text-xs font-semibold transition-colors cursor-pointer"
                @click="store.focusAreaOnMap(selectedArea.id)"
              >
                Lihat Jarak &amp; Radius di Peta →
              </button>
              <button
                type="button"
                class="py-1.5 rounded-lg border border-hairline hover:bg-paper text-xs font-semibold text-ink cursor-pointer"
                @click="store.openShareModal(areaVolcano.ga_code)"
              >
                Bagikan WA
              </button>
              <button
                type="button"
                class="py-1.5 rounded-lg border border-hairline hover:bg-paper text-xs font-semibold text-ink cursor-pointer"
                @click="store.openPrintModal(areaVolcano.ga_code)"
              >
                Cetak A4
              </button>
            </div>
          </div>

          <div
            v-else
            class="p-4 rounded-xl bg-paper border border-dashed border-hairline text-xs text-slatex text-center leading-relaxed"
          >
            Pilih desa/kabupaten di atas, cari wilayah, atau klik titik di peta untuk mengecek
            jarak ke radius resmi &amp; status KRB PVMBG.
          </div>

          <div
            class="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-1.5 text-[11px]"
          >
            <span class="font-semibold text-slatex">Dipantau di pita atas:</span>
            <div class="flex flex-wrap gap-1.5">
              <span v-if="!watchedAreaObjects.length" class="text-slatex">Belum ada.</span>
              <span
                v-for="wa in watchedAreaObjects"
                :key="wa.id"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-paper border border-hairline font-semibold text-ink"
              >
                {{ wa.name }}
                <button
                  type="button"
                  aria-label="Hapus dari pantauan"
                  class="text-slatex hover:text-lvl4 flex items-center justify-center cursor-pointer"
                  @click="store.toggleWatchArea(wa.id)"
                >
                  <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 3: KEJADIAN 24 JAM -->
      <div v-show="store.activePanelTab === 'kejadian'" class="flex-1 flex flex-col min-h-0">
        <div
          class="px-3.5 py-2.5 border-b border-hairline bg-white flex items-center justify-between gap-2 shrink-0"
        >
          <div class="flex items-center gap-1 text-[11px] font-semibold flex-wrap">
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
              :class="
                eventFilter === f.key
                  ? 'px-2 py-1 rounded-md bg-basalt text-white cursor-pointer'
                  : 'px-2 py-1 rounded-md text-slatex hover:bg-paper cursor-pointer'
              "
              @click="eventFilter = f.key"
            >
              {{ f.label }}
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto thin-scroll p-4 pl-6 space-y-4 bg-white">
          <div class="relative border-l-2 border-hairline pl-4 space-y-4">
            <div v-for="ev in filteredEvents" :key="ev.id" class="relative">
              <span
                class="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white"
                :style="{ background: ev.color }"
              ></span>
              <div class="flex items-center justify-between gap-2">
                <span
                  class="font-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded"
                  :style="{ background: ev.bg, color: ev.color }"
                >
                  {{ ev.badge }}
                </span>
                <span class="font-mono text-[10px] text-slatex">{{ ev.time }}</span>
              </div>
              <div class="font-bold text-xs text-ink mt-1">{{ ev.title }}</div>
              <div class="text-[11px] text-slatex mt-0.5">{{ ev.detail }}</div>
              <button
                type="button"
                :class="[
                  'mt-1 text-[11px] font-bold hover:underline cursor-pointer',
                  ev.type === 'hoax' ? 'text-lvl4' : 'text-basalt',
                ]"
                @click="
                  store.flyToLocation(
                    ev.lat,
                    ev.lng,
                    9,
                    ev.volCode,
                    ev.type === 'hoax' ? 'hoax' : 'info',
                  )
                "
              >
                {{ ev.type === 'hoax' ? 'Buka Klarifikasi Hoaks →' : 'Lihat di Peta →' }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 4: GLOSARIUM VISUAL -->
      <div v-show="store.activePanelTab === 'glosarium'" class="flex-1 flex flex-col min-h-0">
        <div class="px-3.5 py-3 border-b border-hairline bg-white shrink-0">
          <div class="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
            <button
              v-for="(g, i) in VISUAL_GLOSSARY"
              :key="g.layerKey"
              type="button"
              :class="
                i === store.currentGlossaryIdx
                  ? 'py-1.5 px-2 rounded-lg bg-basalt text-white border border-basalt transition-colors cursor-pointer'
                  : store.layerState[g.layerKey]
                    ? 'py-1.5 px-2 rounded-lg border border-basalt bg-basalt-soft/60 text-basalt transition-colors cursor-pointer'
                    : 'py-1.5 px-2 rounded-lg border border-hairline bg-paper text-ink hover:border-basalt transition-colors cursor-pointer'
              "
              @click="store.currentGlossaryIdx = i"
            >
              {{ g.pill }}
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto thin-scroll p-3.5 space-y-3 bg-white">
          <div class="border border-hairline rounded-xl overflow-hidden bg-paper p-2 space-y-1.5">
            <div class="flex items-center justify-between px-1">
              <span class="font-mono text-[9px] font-bold uppercase text-slatex">
                Diagram Konsep
              </span>
              <span
                :class="[
                  'font-mono text-[9px] font-semibold',
                  isGlossaryLayerOn ? 'text-basalt' : 'text-slatex',
                ]"
              >
                {{ isGlossaryLayerOn ? '● Aktif di Peta' : '○ Nonaktif di Peta' }}
              </span>
            </div>
            <div v-html="activeGlossary.svg"></div>
          </div>

          <div>
            <h3 class="text-sm font-extrabold text-ink">{{ activeGlossary.term }}</h3>
            <p class="text-xs text-slatex leading-relaxed mt-1">{{ activeGlossary.desc }}</p>
          </div>

          <div class="p-2.5 rounded-lg bg-paper border border-hairline text-[11px] text-slatex">
            <strong class="text-ink">Contoh data saat ini:</strong> {{ activeGlossary.example }}
          </div>

          <button
            type="button"
            :class="[
              'w-full py-2 rounded-lg text-white text-xs font-semibold transition-colors cursor-pointer',
              isGlossaryLayerOn ? 'bg-ink hover:bg-slatex' : 'bg-basalt hover:bg-basalt-dark',
            ]"
            @click="store.toggleLayer(activeGlossary.layerKey)"
          >
            {{
              isGlossaryLayerOn
                ? `✓ Filter ${activeGlossary.pill} Aktif di Peta · Matikan`
                : `Aktifkan Filter ${activeGlossary.pill} di Peta →`
            }}
          </button>
        </div>
      </div>
    </div>
  </aside>
</template>
