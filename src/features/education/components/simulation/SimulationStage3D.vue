<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import gsap from 'gsap'
import glossaryData from '../../data/glossaryTerms.json'
import EduIcon from '../EduIcon.vue'
import CompassRose from './CompassRose.vue'
import RincianDrawer from './RincianDrawer.vue'
import SimulationDisclaimerModal from './SimulationDisclaimerModal.vue'
import BottomSheet from '@/features/information/components/BottomSheet.vue'
import { useBreakpoint } from '@/features/information/composables/useBreakpoint'
import { useInformationStore } from '@/features/information/store/useInformationStore'
import { useEducationStore } from '../../store/useEducationStore'
import {
  formatRelativeAge,
  getDomainCooldownMs,
  loadHazardSimulationData,
  loadLandslideDetail,
} from '../../services/magmaSimulationCache'
import {
  MULTI_HAZARD_GLOSSARY_MATCHERS,
  informationVolcanoToVarReport,
  mapVarReportTo3DState,
} from '../../three/mappers/volcanoVarMapper'
import { mapLandslideTo3DState } from '../../three/mappers/landslideMapper'
import { mapEarthquakeTo3DState } from '../../three/mappers/earthquakeMapper'
import HazardEvidenceCard from './HazardEvidenceCard.vue'

function prefersReducedMotionLocal() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

const HAZARD_TABS = [
  { key: 'volcano', label: 'Gunung Api', shortLabel: 'Gunung', icon: 'volcano' },
  { key: 'landslide', label: 'Gerakan Tanah', shortLabel: 'Longsor', icon: 'landslide' },
  { key: 'earthquake', label: 'Gempa & Tsunami', shortLabel: 'Gempa', icon: 'tsunami' },
]

const MODE_FILTERS = {
  volcano: [
    { key: 'all', label: 'Semua' },
    { key: 'high', label: 'Siaga/Awas' },
    { key: 'waspada', label: 'Waspada' },
    { key: 'normal', label: 'Normal' },
  ],
  landslide: [
    { key: 'all', label: 'Semua' },
    { key: 'incident', label: 'Kejadian' },
    { key: 'relocation', label: 'Kajian Relokasi' },
  ],
  earthquake: [
    { key: 'all', label: 'Semua' },
    { key: 'strong', label: 'M ≥ 5.5' },
    { key: 'tsunami', label: 'Potensi Tsunami' },
  ],
}

const route = useRoute()
const router = useRouter()
const informationStore = useInformationStore()
const educationStore = useEducationStore()
const { isMobile } = useBreakpoint()

const containerRef = ref(null)
const isWebGLReady = ref(true)

<<<<<<< HEAD
const SIM_PREFS_KEY = 'geopulse_sim_prefs_v1'

function loadSimPrefs() {
  try {
    const raw = window?.localStorage?.getItem(SIM_PREFS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function saveSimPrefs(mode, ids) {
  try {
    window?.localStorage?.setItem(
      SIM_PREFS_KEY,
      JSON.stringify({ activeMode: mode, selectedIds: ids }),
    )
  } catch {
    // Abaikan error quota/private mode
  }
}

const savedPrefs = loadSimPrefs()
const initialMode = ['volcano', 'landslide', 'earthquake'].includes(savedPrefs?.activeMode)
  ? savedPrefs.activeMode
  : 'volcano'

// Mode bahaya aktif: 'volcano' | 'landslide' | 'earthquake' (persisten di localStorage)
const activeMode = ref(initialMode)
=======
// Mobile (<768px) BottomSheet state & tabs: Ringkasan | Skenario | Gunung | Rincian
const mobileSheetSnap = ref('half')
const mobileSheetTab = ref('ringkasan')
const MOBILE_SHEET_TABS = [
  { key: 'ringkasan', label: 'Ringkasan' },
  { key: 'bahaya', label: 'Bahaya' },
  { key: 'gunung', label: 'Gunung' },
  { key: 'rincian', label: 'Rincian' },
]

function setMobileTab(tabKey) {
  mobileSheetTab.value = tabKey
  if (mobileSheetSnap.value === 'compact') {
    mobileSheetSnap.value = 'half'
  }
}

function getLevelRomanColor(level) {
  if (level === 4) return 'text-[#B42318]'
  if (level === 3) return 'text-[#B54708]'
  if (level === 2) return 'text-[#92400E]'
  return 'text-[#067647]'
}

// Mode bahaya aktif: 'volcano' | 'landslide' | 'earthquake'
const activeMode = ref('volcano')
>>>>>>> 2c38b44 (update baruuuu)
const searchQuery = ref('')
const activeFilter = ref('all')

// State UI
const expandedVolcanoRec = ref(false)
const SIM_DISCLAIMER_STORAGE_KEY = 'petaSiagaSimDisclaimerSeen_v1'
const showAboutModal = ref(false)
const isFocusMode = ref(false)

function hasSeenSimulationDisclaimer() {
  try {
    return window?.localStorage?.getItem(SIM_DISCLAIMER_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function markSimulationDisclaimerSeen() {
  try {
    window?.localStorage?.setItem(SIM_DISCLAIMER_STORAGE_KEY, '1')
  } catch {
    // Abaikan error storage / private browsing
  }
}

function openAboutModal() {
  showAboutModal.value = true
}

function closeAboutModal() {
  showAboutModal.value = false
  markSimulationDisclaimerSeen()
}

// Panel Laporan Resmi Lengkap di dalam halaman Edukasi (?rincian=laporan|var pada rute yang sama)
const VALID_RINCIAN_TABS = new Set(['var', 'laporan'])
let rincianOpenedViaPush = false

const activeRincianTab = computed(() => {
  const raw = Array.isArray(route.query.rincian) ? route.query.rincian[0] : route.query.rincian
  const clean = String(raw || '').toLowerCase()
  return VALID_RINCIAN_TABS.has(clean) ? clean : null
})

const isRincianOpen = computed(() => Boolean(activeRincianTab.value))

function openRincianDrawer(tab = 'laporan') {
  const targetTab = VALID_RINCIAN_TABS.has(tab) ? tab : 'laporan'
  const nextQuery = { ...route.query, rincian: targetTab }
  if (!activeRincianTab.value) {
    rincianOpenedViaPush = true
    router.push({ query: nextQuery })
  } else {
    router.replace({ query: nextQuery })
  }
}

function closeRincianDrawer() {
  if (!activeRincianTab.value) return
  if (rincianOpenedViaPush) {
    rincianOpenedViaPush = false
    router.back()
    return
  }
  const nextQuery = { ...route.query }
  delete nextQuery.rincian
  router.replace({ query: nextQuery })
}

// Modal Lightbox Foto / Peta Resmi Layar Penuh
const photoLightbox = ref(null) // { url: string, caption: string } | null

function openPhotoLightbox(url, caption = '') {
  if (!url) return
  photoLightbox.value = { url, caption }
}

function closePhotoLightbox() {
  photoLightbox.value = null
}

// Kompas real-time, kualitas 3-tingkat (tinggi/sedang/hemat) & rotasi otomatis cerdas
const cameraAzimuthRad = ref(0)
const autoRotateEnabled = ref(!prefersReducedMotionLocal())
const qualityTier = ref(typeof window !== 'undefined' && window.innerWidth < 768 ? 'sedang' : 'tinggi')
const isAutoDegraded = ref(false)
const AUTO_ROTATE_SPEED = 0.35
const AUTO_ROTATE_IDLE_RESUME_MS = 4000

const windArrowRotationDeg = computed(() => {
  const azDeg = ((Number(cameraAzimuthRad.value) || 0) * 180) / Math.PI
  const windDeg = Number(activeVolcanoState.value?.windDeg ?? 0)
  return azDeg + windDeg
})

// Data 3 domain & metadata cache masing-masing
const domainLists = ref({
  volcano: [],
  landslide: [],
  earthquake: [],
})
const domainCacheMeta = ref({
  volcano: { timestamp: Date.now(), source: 'Mode Simulasi / Cache Lokal', isFallback: false },
  landslide: { timestamp: Date.now(), source: 'Mode Simulasi / Cache Lokal', isFallback: false },
  earthquake: { timestamp: Date.now(), source: 'Mode Simulasi / Cache Lokal', isFallback: false },
})
const selectedIds = ref({
  volcano: String(savedPrefs?.selectedIds?.volcano || ''),
  landslide: String(savedPrefs?.selectedIds?.landslide || ''),
  earthquake: String(savedPrefs?.selectedIds?.earthquake || ''),
})
const landslideDetail = ref(null)
const isLoadingDetail = ref(false)

const isSyncing = ref(false)
const cooldownMs = ref(0)
const nowTick = ref(Date.now())

// Interaksi pin 3D, foto, & popover glosarium
const activePinId = ref(null)
const activeGlossaryTerm = ref(null)
const photoFailed = ref(false)

// Auto-hide sidebars & responsivitas
const isCompactViewport = () => typeof window !== 'undefined' && window.innerWidth < 768
const isPanelsHidden = ref(isCompactViewport())
const showRightPanel = ref(!isCompactViewport())
const isSheetCollapsed = ref(false)

const glossaryMap = new Map((glossaryData?.terms || []).map((term) => [term.id, term]))

// ===== Parsed lists per domain =====
const parsedVolcanoes = computed(() =>
  (domainLists.value.volcano || []).map((report) => ({
    id: String(report?.gunung_api?.code || report?.gunung_api?.kode || ''),
    report,
    state: mapVarReportTo3DState(report),
  })),
)

const parsedLandslides = computed(() =>
  (domainLists.value.landslide || []).map((item) => ({
    id: String(item?.id || ''),
    item,
    state: mapLandslideTo3DState(item, null),
  })),
)

const parsedEarthquakes = computed(() =>
  (domainLists.value.earthquake || []).map((item) => ({
    id: String(item?.id || ''),
    item,
    state: mapEarthquakeTo3DState(item),
  })),
)

// ===== Filtered lists per mode =====
const filteredVolcanoes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return parsedVolcanoes.value.filter(({ state }) => {
    if (activeFilter.value === 'high' && state.statusLevel < 3) return false
    if (activeFilter.value === 'waspada' && state.statusLevel !== 2) return false
    if (activeFilter.value === 'normal' && state.statusLevel !== 1) return false
    if (!q) return true
    return (
      state.name.toLowerCase().includes(q) ||
      state.location.toLowerCase().includes(q) ||
      state.code.toLowerCase().includes(q) ||
      state.statusLabel.toLowerCase().includes(q)
    )
  })
})

const filteredLandslides = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return parsedLandslides.value.filter(({ state }) => {
    if (activeFilter.value === 'incident' && state.reportType !== 'incident') return false
    if (activeFilter.value === 'relocation' && state.reportType !== 'relocation') return false
    if (!q) return true
    return (
      state.title.toLowerCase().includes(q) ||
      state.location.toLowerCase().includes(q) ||
      state.vulnerabilityLabel.toLowerCase().includes(q)
    )
  })
})

const filteredEarthquakes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return parsedEarthquakes.value.filter(({ state }) => {
    if (activeFilter.value === 'strong' && state.magnitude < 5.5) return false
    if (activeFilter.value === 'tsunami' && !state.isTsunami) return false
    if (!q) return true
    return (
      state.title.toLowerCase().includes(q) ||
      state.location.toLowerCase().includes(q) ||
      state.nearestCity.toLowerCase().includes(q)
    )
  })
})

// ===== Active parsed state per mode =====
const activeVolcanoState = computed(() => {
  const list = parsedVolcanoes.value
  if (!list.length) return mapVarReportTo3DState(null)
  const targetCode = String(selectedIds.value.volcano || '').toUpperCase()
  const found =
    list.find((e) => e.state.code === targetCode) ||
    list.find((e) => e.state.code === 'SMR') ||
    list[0]
  return found.state
})

// Satu sumber data langsung dari `activeVolcanoState` (yang dikirim ke 3D, tanpa hitung ulang / nilai bawaan)
const hasOfficialWind = computed(() => {
  const lbl = String(activeVolcanoState.value?.windDirectionLabel || '').trim()
  return Boolean(lbl && lbl.toLowerCase() !== 'variatif' && lbl.toLowerCase() !== 'timur (tenang)')
})

const officialWindDisplay = computed(() =>
  hasOfficialWind.value ? activeVolcanoState.value.windDirectionLabel : 'Tidak tersedia di laporan',
)

const hasExplicitAshHeightInVar = computed(() =>
  /\d[\d.,]*\s*(?:meter|m\b)/i.test(String(activeVolcanoState.value?.visualText || '')),
)

const miniDiagramData = computed(() => {
  const v = activeVolcanoState.value
  const cx = 130
  const cy = 56
  const angle = Number(v.windAngleRad) || 0
  const len = 34
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const x2 = Number((cx + dx * len).toFixed(1))
  const y2 = Number((cy + dy * len).toFixed(1))
  // Kepala panah menghadap arah vektor angin (sama persis dengan diorama 3D)
  const backX = x2 - dx * 7
  const backY = y2 - dy * 7
  const perpX = -dy * 4
  const perpY = dx * 4
  const arrowHead = `${x2},${y2} ${(backX + perpX).toFixed(1)},${(backY + perpY).toFixed(1)} ${(backX - perpX).toFixed(1)},${(backY - perpY).toFixed(1)}`
  const labelX = Math.max(48, Math.min(206, Math.round(cx + dx * 46)))
  const labelY = Math.max(14, Math.min(96, Math.round(cy + dy * 42)))

  return {
    cx,
    cy,
    x2,
    y2,
    arrowHead,
    labelX,
    labelY,
    ringColor: v.themeColor || '#B54708',
    hasRadius: Boolean(v.hasExplicitRadius),
    radiusKm: v.officialRadiusKm,
    hasWind: hasOfficialWind.value,
    windLabel: officialWindDisplay.value,
  }
})

const activeLandslideState = computed(() => {
  const list = parsedLandslides.value
  if (!list.length) return mapLandslideTo3DState(null)
  const found = list.find((e) => e.id === selectedIds.value.landslide) || list[0]
  return mapLandslideTo3DState(found.item, landslideDetail.value)
})

const activeEarthquakeState = computed(() => {
  const list = parsedEarthquakes.value
  if (!list.length) return mapEarthquakeTo3DState(null)
  const found = list.find((e) => e.id === selectedIds.value.earthquake) || list[0]
  return found.state
})

const activeState = computed(() => {
  if (activeMode.value === 'landslide') return activeLandslideState.value
  if (activeMode.value === 'earthquake') return activeEarthquakeState.value
  return activeVolcanoState.value
})

const EVIDENCE_STATIC_NOTES = {
  volcano: 'Dapur magma, bangunan, dan pohon adalah ilustrasi anatomi edukasi.',
  landslide: 'Potongan lapisan tanah, bangunan, dan pepohonan adalah ilustrasi anatomi edukasi.',
  earthquake: 'Patahan lempeng, pesisir, dan bangunan adalah ilustrasi anatomi edukasi.',
}

const evidenceStaticNote = computed(() => EVIDENCE_STATIC_NOTES[activeMode.value] || '')

function handleEvidenceRowAction(row) {
  if (row?.id === 'radius') {
    openRincianDrawer(activeMode.value === 'volcano' ? 'var' : 'laporan')
  }
}

const evidenceRows = computed(() => {
  if (activeMode.value === 'volcano') {
    const base = activeVolcanoState.value
    const ev = base.evidence || {}
    const plumeStatus = base.hasPlume ? `Aktif (${base.ashHeightLabel || 'ilustrasi'})` : 'Tidak aktif'
    const hazardActive = Boolean(base.activePhenomena?.pyroclasticFlow || base.activePhenomena?.lavaIncandescence)
    const windStatus = base.hasWindData ? base.windDirectionLabel : 'Tidak tercatat'
    const seismicStatus = base.totalSeismicCount > 0 ? `Aktif · ${base.totalSeismicCount}×` : 'Statis'
    return [
      {
        id: 'plume',
        part: 'Asap kawah',
        tone: base.hasPlume ? 'on' : 'off',
        status: plumeStatus,
        quote: ev.plumeSource || 'Asap kawah tidak teramati di laporan.',
      },
      {
        id: 'hazard',
        part: 'Lava / awan panas',
        tone: hazardActive ? 'on' : 'off',
        status: hazardActive ? 'Aktif' : 'Tidak aktif',
        quote:
          base.hazardQuotes?.pyro ||
          base.hazardQuotes?.lava ||
          'Tidak tercatat di laporan.',
      },
      {
        id: 'wind',
        part: 'Arah angin',
        tone: base.hasWindData ? 'on' : 'off',
        status: windStatus,
        quote: ev.windSource || 'Arah angin tidak tercatat di laporan.',
      },
      {
        id: 'radius',
        part: 'Cincin radius',
        tone: base.hasExplicitRadius ? 'on' : 'off',
        status: base.hasExplicitRadius ? `${base.officialRadiusKm} km` : 'Tidak tercatat',
        quote: base.hasExplicitRadius
          ? `Radius rekomendasi ${base.officialRadiusKm} km dari puncak sesuai laporan VAR resmi`
          : 'Angka radius tidak tercantum di rekomendasi PVMBG.',
        actionLabel: base.hasExplicitRadius ? 'Lihat teks lengkap →' : '',
      },
      {
        id: 'seismic',
        part: 'Seismik bawah tanah',
        tone: base.activePhenomena?.seismicPulse ? 'on' : 'off',
        status: seismicStatus,
        quote: base.seismicSummaryText || 'Tidak ada kejadian gempa tercatat di laporan.',
      },
    ]
  }

  if (activeMode.value === 'landslide') {
    const base = activeLandslideState.value
    return [
      {
        id: 'slope',
        part: 'Kondisi lereng',
        tone: base.slopeMotion === 'moving' ? 'on' : 'off',
        status: base.slopeMotionLabel,
        quote: base.reportQuote || 'Judul laporan tidak tersedia.',
      },
      {
        id: 'vuln',
        part: 'Kerentanan zona',
        tone: 'neutral',
        status: base.statusLabel,
        quote: base.vulnerabilityQuote || 'Keterangan wilayah tidak tersedia di laporan.',
      },
    ]
  }

  const base = activeEarthquakeState.value
  return [
    {
      id: 'hypo',
      part: 'Hiposenter',
      tone: 'on',
      status: `${base.depthCategory} · ${base.depthKm} km`,
      quote: `Kedalaman resmi ${base.depthKm} km`,
    },
    {
      id: 'shake',
      part: 'Getaran permukaan',
      tone: 'on',
      status: `${base.shakeClass} · M ${base.magnitude}`,
      quote: 'Ilustrasi umum MMI, bukan prakiraan kerusakan.',
    },
    {
      id: 'sea',
      part: 'Permukaan laut',
      tone: base.isTsunami ? 'on' : 'off',
      status: base.isTsunami ? 'Ombak' : 'Laut tenang',
      quote: base.tsunamiStatusQuote
        ? `"${base.tsunamiStatusQuote}"`
        : 'Tidak tercatat berpotensi tsunami.',
    },
  ]
})

const dedupVolcanoListRegion = (state) => {
  const reg = String(state?.regency || '').trim()
  const loc = String(state?.location || '').trim()
  if (!reg) return loc
  if (!loc || reg.toLowerCase().includes(loc.toLowerCase())) return reg
  return `${reg}, ${loc}`
}

function formatIndoDateShort(rawDate = '') {
  const s = String(rawDate || '').trim()
  if (!s || s === '-') return ''
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[\sT](\d{2}):(\d{2}))?/)
  if (isoMatch) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
    const year = isoMatch[1]
    const mon = months[Math.max(0, Math.min(11, Number(isoMatch[2]) - 1))]
    const day = String(Number(isoMatch[3]))
    const hhmm = isoMatch[4] && isoMatch[5] ? `, ${isoMatch[4]}.${isoMatch[5]} WIB` : ''
    return `${day} ${mon} ${year}${hhmm}`
  }
  return s
}

function isReportOlderThan24h(rawDate = '') {
  const s = String(rawDate || '').trim()
  if (!s || s === '-') return false
  const normalized = s.includes('T') ? s : s.replace(' ', 'T')
  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) return false
  return Date.now() - parsed.getTime() > 24 * 60 * 60 * 1000
}

const volcanoMetaLine = computed(() => {
  const v = activeVolcanoState.value
  const elev = v.elevationMeters ? `${v.elevationMeters.toLocaleString('id-ID')} mdpl` : ''
  const varTag = v.noticeNumber ? `VAR #${v.noticeNumber}` : ''
  return [v.location, elev, varTag].filter(Boolean).join(' · ')
})

const officialReportTimeLabel = computed(() => {
  if (activeMode.value === 'volcano') {
    const v = activeVolcanoState.value
    const dateNice = formatIndoDateShort(v.reportDate)
    const period = v.reportPeriod && v.reportPeriod !== 'Laporan Berkala PVMBG' ? v.reportPeriod : ''
    const combined = [dateNice, period].filter(Boolean).join(' · ')
    return `Laporan VAR: ${combined || 'Data berkala PVMBG'}`
  }
  if (activeMode.value === 'earthquake') {
    const eq = activeEarthquakeState.value
    const nice = formatIndoDateShort(eq.datetimeLabel) || eq.datetimeLabel || '-'
    const tag = isReportOlderThan24h(eq.datetimeLabel) ? ' · laporan historis' : ''
    return `Waktu kejadian: ${nice}${tag}`
  }
  const ls = activeLandslideState.value
  const nice = formatIndoDateShort(ls.datetimeLabel) || ls.datetimeLabel || '-'
  const tag = isReportOlderThan24h(ls.datetimeLabel) ? ' · laporan berkala' : ''
  return `Tanggal laporan: ${nice}${tag}`
})

const appSyncStatusLabel = computed(() => {
  const src = String(currentCacheMeta.value?.source || '')
  const modeTag = currentCacheMeta.value?.isFallback
    ? 'Snapshot Lokal'
    : /cache/i.test(src)
      ? 'Cache'
      : 'Live'
  return `Diperbarui aplikasi: ${updatedWibLabel.value} (${modeTag})`
})

const activeRightPhoto = computed(() => {
  if (photoFailed.value) return null
  if (activeMode.value === 'volcano' && activeVolcanoState.value.photoUrl) {
    return {
      url: activeVolcanoState.value.photoUrl,
      caption: `Visual resmi Gunung ${activeVolcanoState.value.name} · ${activeVolcanoState.value.reportDate || ''}`.replace(/\s·\s$/, ''),
      alt: `Foto pengamatan visual Gunung ${activeVolcanoState.value.name}`,
    }
  }
  if (activeMode.value === 'landslide' && activeLandslideState.value.thumbnailUrl) {
    return {
      url: activeLandslideState.value.thumbnailUrl,
      caption: `Foto / Peta Lokasi · ${activeLandslideState.value.location}`,
      alt: activeLandslideState.value.title,
    }
  }
  if (activeMode.value === 'earthquake' && activeEarthquakeState.value.thumbnailUrl) {
    return {
      url: activeEarthquakeState.value.thumbnailUrl,
      caption: `Peta Episenter · ${activeEarthquakeState.value.location}`,
      alt: activeEarthquakeState.value.title,
    }
  }
  return null
})

const fullReportButtonLabel = computed(() => {
  if (activeMode.value === 'landslide') return 'Baca Laporan Gerakan Tanah Lengkap →'
  if (activeMode.value === 'earthquake') return 'Baca Analisis Geologi Lengkap →'
  return 'Baca Laporan VAR Lengkap →'
})

// ===== Klik badge 3D -> gulir halus & sorot baris bukti (2000 ms) =====
const highlightEvidenceId = ref('')
let highlightEvidenceTimer = 0

function focusEvidence(evidenceId) {
  if (!evidenceId) return
  isFocusMode.value = false
  showRightPanel.value = true
  if (isMobile.value) mobileSheetTab.value = 'ringkasan'
  nextTick(() => {
    window.setTimeout(() => {
      const candidates = Array.from(document.querySelectorAll(`[data-evidence-id="${evidenceId}"]`))
      const target = candidates.find((el) => el.offsetParent !== null) || candidates[0]
      if (!target) return
      target.scrollIntoView({
        behavior: prefersReducedMotionLocal() ? 'auto' : 'smooth',
        block: 'center',
      })
      highlightEvidenceId.value = evidenceId
      window.clearTimeout(highlightEvidenceTimer)
      highlightEvidenceTimer = window.setTimeout(() => {
        highlightEvidenceId.value = ''
      }, 2000)
    }, 120)
  })
}

// Auto-scroll & highlight tetap bersih tanpa reset manual


const currentCacheMeta = computed(
  () =>
    domainCacheMeta.value[activeMode.value] || {
      timestamp: Date.now(),
      source: 'Cache Lokal',
      isFallback: false,
    },
)

const updatedWibLabel = computed(() => {
  const ts = currentCacheMeta.value?.timestamp
  if (!ts) return '—'
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return '—'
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
})

const officialStatusTextClass = computed(() => {
  const lvl = activeVolcanoState.value?.statusLevel || 1
  if (lvl === 4) return 'text-[#B42318]'
  if (lvl === 3) return 'text-[#B54708]'
  if (lvl === 2) return 'text-[#92400E]'
  return 'text-[#067647]'
})

const desktopCenterInsetClass = computed(() => {
  const left = isFocusMode.value
    ? 'md:left-3'
    : isPanelsHidden.value
      ? 'md:left-[3.75rem]'
      : 'md:left-[308px] xl:left-[316px] 2xl:left-[340px]'
  const right = isFocusMode.value
    ? 'md:right-3'
    : !showRightPanel.value
      ? 'md:right-[3.75rem]'
      : 'md:right-[360px]'
  return `${left} ${right}`
})

const isVolcanoRecLong = computed(
  () => String(activeVolcanoState.value.rekomendasiRaw || '').trim().length > 210,
)

const cacheAgeLabel = computed(() => {
  void nowTick.value
  return formatRelativeAge(currentCacheMeta.value?.timestamp)
})

const cooldownLabel = computed(() => {
  if (cooldownMs.value <= 0) return ''
  const secs = Math.ceil(cooldownMs.value / 1000)
  const mins = Math.floor(secs / 60)
  const rem = secs % 60
  return mins > 0 ? `${mins}m ${String(rem).padStart(2, '0')}d` : `${rem}d`
})

const currentFilters = computed(() => MODE_FILTERS[activeMode.value] || [])

// ===== Safe Glossary Tokenizer (Zero v-html) =====
function tokenizeGlossaryText(text) {
  if (!text) return []
  const matches = []
  for (const matcher of MULTI_HAZARD_GLOSSARY_MATCHERS) {
    if (!glossaryMap.has(matcher.id)) continue
    const re = new RegExp(matcher.regex.source, 'gi')
    let m = re.exec(text)
    while (m !== null) {
      matches.push({ start: m.index, end: m.index + m[0].length, text: m[0], termId: matcher.id })
      m = re.exec(text)
    }
  }
  if (!matches.length) return [{ text, termId: null }]

  matches.sort((a, b) => a.start - b.start || b.end - a.end)
  const nonOverlapping = []
  let cursor = 0
  for (const item of matches) {
    if (item.start >= cursor) {
      nonOverlapping.push(item)
      cursor = item.end
    }
  }

  const segments = []
  let pos = 0
  for (const item of nonOverlapping) {
    if (item.start > pos) segments.push({ text: text.slice(pos, item.start), termId: null })
    segments.push({ text: item.text, termId: item.termId })
    pos = item.end
  }
  if (pos < text.length) segments.push({ text: text.slice(pos), termId: null })
  return segments
}

const volcanoVisualSegments = computed(() =>
  tokenizeGlossaryText(activeVolcanoState.value.visualText),
)
const volcanoExtraSegments = computed(() =>
  tokenizeGlossaryText(activeVolcanoState.value.visualExtra),
)
const volcanoGempaSegments = computed(() =>
  (activeVolcanoState.value.gempaLines || []).map((line) => tokenizeGlossaryText(line)),
)
const landslideDescSegments = computed(() =>
  tokenizeGlossaryText(activeLandslideState.value.deskripsi),
)
const landslideVulnSegments = computed(() =>
  tokenizeGlossaryText(activeLandslideState.value.kerentananText),
)
const earthquakeDescSegments = computed(() =>
  tokenizeGlossaryText(activeEarthquakeState.value.deskripsi),
)

function openGlossaryPopover(termId) {
  if (!termId) return
  const found = glossaryMap.get(termId)
  if (!found) return
  activeGlossaryTerm.value = activeGlossaryTerm.value?.id === found.id ? null : found
}

// ===== Dynamic 3D Pins per Mode =====
function buildPinsForMode(mode, state) {
  if (mode === 'landslide') {
<<<<<<< HEAD
    if (!state.isActiveSlide || state.vulnerabilityLevel === 'LOW') {
      return [
        {
          id: 'ls-stable',
          title: `Zona Stabil / Aman (${state.slopeLabel})`,
          pinPos: { x: 5.4, y: 3.1, z: 1.4 },
          normal: { x: 0.7, y: 0.5, z: 0.5 },
          camPos: { x: 7.6, y: 7.4, z: 18.2 },
          targetPos: { x: 4.8, y: 1.2, z: 1.4 },
        },
      ]
    }
    return [
      {
        id: 'ls-source',
        title: `Area Sumber (${state.slopeLabel})`,
        pinPos: { x: 5.1, y: 4.2, z: 0.3 },
        normal: { x: 0.7, y: 0.5, z: 0.5 },
        camPos: { x: 8.4, y: 7.2, z: 13.5 },
        targetPos: { x: 4.8, y: 2.6, z: 0.4 },
      },
      {
        id: 'ls-plane',
        title: `Bidang Longsor • ${state.reportTypeLabel}`,
        pinPos: { x: 5.4, y: 3.0, z: 1.2 },
=======
    const vulnLabel = state.statusLabel ? `Kerentanan ${state.statusLabel}` : 'Kerentanan Terpetakan'
    const kindLabel = state.reportType === 'relocation' ? 'Kajian Relokasi' : 'Kejadian Longsor'
    return [
      {
        id: 'ls-vuln',
        title: vulnLabel,
        evidenceId: 'vuln',
        pinPos: { x: 5.4, y: 2.2, z: 1.3 },
>>>>>>> 2c38b44 (update baruuuu)
        normal: { x: 0.7, y: 0.5, z: 0.5 },
        camPos: { x: 8.0, y: 6.4, z: 14.5 },
        targetPos: { x: 4.8, y: 2.0, z: 1.1 },
      },
      {
<<<<<<< HEAD
        id: 'ls-foot',
        title: state.vulnerabilityLabel,
        pinPos: { x: 5.8, y: 1.75, z: 2.4 },
=======
        id: 'ls-kind',
        title: kindLabel,
        evidenceId: 'slope',
        pinPos: { x: 5.8, y: 1.25, z: 2.4 },
>>>>>>> 2c38b44 (update baruuuu)
        normal: { x: 0.7, y: 0.5, z: 0.5 },
        camPos: { x: 7.8, y: 5.8, z: 15.2 },
        targetPos: { x: 5.0, y: 1.2, z: 2.0 },
      },
    ]
  }

  if (mode === 'earthquake') {
    const hypoY = Number.isFinite(state.hypocenterY) ? state.hypocenterY : -2.45
    const tsunamiBadge = state.isTsunami
      ? `M ${state.magnitude} · Potensi tsunami`
      : `M ${state.magnitude} · Tidak berpotensi tsunami`
    const pins = [
      {
        id: 'eq-hypo',
        title: `Hiposenter ${state.depthKm} km`,
        evidenceId: 'hypo',
        pinPos: { x: 8.2, y: hypoY + 0.55, z: 8.2 },
        normal: { x: 0, y: 0, z: 1 },
        camPos: { x: 8.6, y: -0.4, z: 16.5 },
        targetPos: { x: 8.2, y: hypoY, z: 7.8 },
      },
      {
        id: 'eq-coast',
<<<<<<< HEAD
        title: state.tsunamiStatusLabel,
        // Geser 1.2 unit lebih ke dalam pantai agar label tidak menabrak tepi kanan layar HP
        pinPos: { x: 8.2, y: 2.2, z: 1.8 },
=======
        title: tsunamiBadge,
        evidenceId: 'sea',
        pinPos: { x: 9.4, y: 2.2, z: 1.8 },
>>>>>>> 2c38b44 (update baruuuu)
        normal: { x: 0.7, y: 0.5, z: 0.5 },
        camPos: { x: 16.0, y: 6.2, z: 9.8 },
        targetPos: { x: 8.4, y: 0.8, z: 1.6 },
      },
    ]
    if (state.hasLiquefaction) {
      pins.push({
        id: 'eq-liq',
        title: 'Zona ambles',
        evidenceId: 'shake',
        pinPos: { x: -8.4, y: 1.6, z: 3.4 },
        normal: { x: -0.7, y: 0.5, z: 0.5 },
        camPos: { x: -13.5, y: 6.4, z: 11.4 },
        targetPos: { x: -8.4, y: 0.4, z: 3.4 },
      })
    }
    return pins
  }

  // Default: volcano (seluruh label 3D ringkas tanpa terpotong, puncak gunung bersih)
  const pins = []

  if (state.hasExplicitRadius && state.officialRadiusKm != null) {
    const ringEdge = Math.min(7.8, Math.max(3.8, (Number(state.dangerRadiusKm) || 3) * 1.15))
    pins.push({
      id: 'radius',
      evidenceId: 'radius',
      title: `Radius resmi ${state.officialRadiusKm} km`,
      pinPos: { x: ringEdge, y: 0.9, z: 2.4 },
      normal: { x: 0.7, y: 0.5, z: 0.5 },
      camPos: { x: 9.5, y: 6.8, z: 11.5 },
      targetPos: { x: 0, y: 1.2, z: 0 },
    })
  }

  if (state.activePhenomena?.pyroclasticFlow) {
    pins.push({
      id: 'pyro',
      evidenceId: 'hazard',
      title: 'Awan panas / guguran',
      pinPos: { x: -3.3, y: 3.3, z: 2.0 },
      normal: { x: -0.7, y: 0.5, z: 0.5 },
      camPos: { x: -8.6, y: 7.2, z: 9.2 },
      targetPos: { x: -3.2, y: 2.6, z: 1.9 },
    })
  }
  if (state.activePhenomena?.laharFlow) {
    pins.push({
      id: 'lahar',
      evidenceId: 'hazard',
      title: 'Aliran lahar',
      pinPos: { x: -5.9, y: 1.2, z: 4.9 },
      normal: { x: -0.6, y: 0.6, z: 0.5 },
      camPos: { x: -10.8, y: 5.4, z: 11.2 },
      targetPos: { x: -5.8, y: 0.6, z: 4.8 },
    })
  }
  if (state.activePhenomena?.seismicPulse) {
    const entries = Array.isArray(state.seismicSummaryEntries) ? state.seismicSummaryEntries : []
    let tectonicCount = 0
    let volcanicCount = 0
    for (const entry of entries) {
      const cnt = Number(entry?.count) || 0
      if (cnt <= 0) continue
      if (/tektonik/i.test(String(entry?.type || ''))) {
        tectonicCount += cnt
      } else {
        volcanicCount += cnt
      }
    }

    // Aktivitas vulkanik/tremor/hembusan dijangkarkan di dapur magma (penampang bawah gunung)
    if (volcanicCount > 0) {
      pins.push({
        id: 'seismic-volcanic',
        evidenceId: 'seismic',
        title: `Vulkanik ${volcanicCount}×`,
        pinPos: { x: 0, y: -2.15, z: 8.2 },
        normal: { x: 0, y: 0, z: 1 },
        camPos: { x: 0.8, y: 1.8, z: 14.8 },
        targetPos: { x: 0, y: -1.8, z: 7.6 },
      })
    }

    // Aktivitas tektonik dijangkarkan tepat di titik gelombang seismik penampang kanan bawah
    if (tectonicCount > 0) {
      pins.push({
        id: 'seismic-tectonic',
        evidenceId: 'seismic',
        title: `Tektonik ${tectonicCount}×`,
        pinPos: { x: 8.2, y: -1.75, z: 8.25 },
        normal: { x: 0, y: 0, z: 1 },
        camPos: { x: 8.4, y: 0.4, z: 16.0 },
        targetPos: { x: 8.2, y: -2.1, z: 7.8 },
      })
    }
  }
  return pins
}

// Fallback chip sudut kiri atas stage bila ada kegempaan VAR tanpa titik fisik terklasifikasi
const fallbackSeismicChipLabel = computed(() => {
  if (activeMode.value !== 'volcano') return ''
  const v = activeVolcanoState.value
  if (!v?.activePhenomena?.seismicPulse) return ''
  const entries = Array.isArray(v.seismicSummaryEntries) ? v.seismicSummaryEntries : []
  const categorizedTotal = entries.reduce((sum, item) => sum + (Number(item?.count) || 0), 0)
  if (categorizedTotal > 0) return ''
  return v.totalSeismicCount > 0
    ? `Seismik VAR: ${v.totalSeismicCount} kejadian`
    : 'Seismik VAR tercatat'
})

// ===== Panel & Mode Actions =====
function openLeftPanel() {
  isFocusMode.value = false
  isPanelsHidden.value = false
  if (isCompactViewport()) showRightPanel.value = false
}

function minimizeLeftPanel() {
  isPanelsHidden.value = true
}

function openRightPanel() {
  isFocusMode.value = false
  showRightPanel.value = true
  if (isCompactViewport()) isPanelsHidden.value = true
}

function toggleFocusMode() {
  if (isFocusMode.value) {
    isFocusMode.value = false
    if (!isCompactViewport()) {
      isPanelsHidden.value = false
      showRightPanel.value = true
    }
  } else {
    isFocusMode.value = true
    isPanelsHidden.value = true
    showRightPanel.value = false
  }
}

function toggleRightPanelCompact() {
<<<<<<< HEAD
  if (showRightPanel.value && !isSheetCollapsed.value) {
=======
  isFocusMode.value = false
  if (showRightPanel.value) {
>>>>>>> 2c38b44 (update baruuuu)
    showRightPanel.value = false
  } else {
    showRightPanel.value = true
    isSheetCollapsed.value = false
    if (isCompactViewport()) isPanelsHidden.value = true
  }
}

function goBackToMap() {
  const activeCode =
    activeMode.value === 'volcano' &&
    activeVolcanoState.value?.code &&
    activeVolcanoState.value.code !== 'SIM'
      ? activeVolcanoState.value.code
      : ''
  router.push({
    name: 'information',
    query: activeCode ? { volcano: activeCode } : {},
  })
}

async function switchHazardMode(mode) {
  if (activeMode.value === mode) return
  activeMode.value = mode
  expandedVolcanoRec.value = false
  searchQuery.value = ''
  activeFilter.value = 'all'
  activePinId.value = null
  activeGlossaryTerm.value = null
  photoFailed.value = false
  landslideDetail.value = null

  if (!domainLists.value[mode]?.length) {
    await hydrateDomain(mode, false)
  } else {
    cooldownMs.value = getDomainCooldownMs(mode)
  }

  flyToModeOverview(mode)
  applyActiveModeToDiorama(false)
}

function selectVolcano(code) {
  selectedIds.value.volcano = String(code || '').toUpperCase()
  expandedVolcanoRec.value = false
  activePinId.value = null
  activeGlossaryTerm.value = null
  showRightPanel.value = true
<<<<<<< HEAD
  isSheetCollapsed.value = false
  if (isCompactViewport()) isPanelsHidden.value = true
=======
  if (isMobile.value) mobileSheetTab.value = 'ringkasan'
  else if (isCompactViewport()) isPanelsHidden.value = true
>>>>>>> 2c38b44 (update baruuuu)
  flyToModeOverview('volcano')
}

async function selectLandslide(id) {
  selectedIds.value.landslide = id
  activePinId.value = null
  activeGlossaryTerm.value = null
  landslideDetail.value = null
  showRightPanel.value = true
  isSheetCollapsed.value = false
  if (isCompactViewport()) isPanelsHidden.value = true
  flyToModeOverview('landslide')

  isLoadingDetail.value = true
  try {
    const detail = await loadLandslideDetail(id)
    if (selectedIds.value.landslide === id && detail) {
      landslideDetail.value = detail
    }
  } finally {
    isLoadingDetail.value = false
  }
}

function selectEarthquake(id) {
  selectedIds.value.earthquake = id
  activePinId.value = null
  activeGlossaryTerm.value = null
  showRightPanel.value = true
  isSheetCollapsed.value = false
  if (isCompactViewport()) isPanelsHidden.value = true
  flyToModeOverview('earthquake')
}

/**
 * Suntikkan daftar gunung langsung dari `useInformationStore` / `useEducationStore`
 * agar perpindahan `/informasi` -> `/edukasi/simulasi` memicu 0 request API baru.
 */
function hydrateVolcanoFromInformationStore(preferredCode = '') {
  const ctx = educationStore.initialVolcanoContext
  const hasInfoCache =
    Array.isArray(informationStore.volcanoes) &&
    informationStore.volcanoes.length > 0 &&
    (informationStore.isLiveData || Boolean(informationStore.lastFetchedAt) || Boolean(ctx))

  if (!hasInfoCache && !ctx?.volcano) return false

  const converted = hasInfoCache
    ? informationStore.volcanoes.map(informationVolcanoToVarReport).filter(Boolean)
    : []

  if (ctx?.volcano) {
    const ctxCode = String(ctx.volcano.ga_code || '').toUpperCase()
    const alreadyInList = converted.some((item) => item?.gunung_api?.code === ctxCode)
    if (!alreadyInList) {
      const convertedCtx = informationVolcanoToVarReport(ctx.volcano)
      if (convertedCtx) converted.unshift(convertedCtx)
    }
  }

  if (!converted.length) return false

  domainLists.value.volcano = converted
  const isFallback = informationStore.dataSource === 'fallback' && !informationStore.isLiveData
  domainCacheMeta.value.volcano = {
    timestamp: informationStore.lastFetchedAt || ctx?.timestamp || Date.now(),
    source: isFallback
      ? 'Snapshot Lokal PVMBG (Bukan Data Terkini)'
      : 'MAGMA Indonesia, PVMBG (Cache Peta Siaga)',
    isFallback,
  }
  cooldownMs.value = getDomainCooldownMs('volcano')

  const cleanTarget = String(preferredCode || ctx?.code || '').trim().toUpperCase()
  const matched = cleanTarget
    ? converted.find((item) => item?.gunung_api?.code === cleanTarget)
    : null
  if (matched) {
    selectedIds.value.volcano = matched.gunung_api.code
  } else if (!selectedIds.value.volcano) {
    const hasSmr = converted.some((v) => v?.gunung_api?.code === 'SMR')
    selectedIds.value.volcano = hasSmr ? 'SMR' : converted[0]?.gunung_api?.code || ''
  }
  return true
}

/**
 * Konversi item gempa dari `useInformationStore.earthquakes` ke struktur
 * yang dibaca oleh `mapEarthquakeTo3DState` (0 request API baru).
 */
function informationEarthquakeToSimItem(eq) {
  if (!eq || !eq.id) return null
  return {
    id: String(eq.id),
    magnitude: eq.magnitude ?? 5.0,
    kedalaman: eq.depthKm ?? 10,
    berpotensi_tsunami: Boolean(eq.tsunamiPotential),
    judul: String(eq.title || `Gempa M ${eq.magnitude ?? '—'} · ${eq.area || eq.lokasi || 'Indonesia'}`),
    lokasi: String(eq.area || eq.lokasi || eq.keterangan || 'Indonesia'),
    kota_terdekat: String(eq.keterangan || eq.area || eq.lokasi || '-'),
    local_datetime: String(eq.datetime || eq.time || '-'),
    time_zone: '',
    deskripsi: String(eq.geologicalAnalysis || eq.tsunamiStatus || ''),
    rekomendasi: String(eq.recommendations || ''),
    latitude: Number(eq.lat) || 0,
    longitude: Number(eq.lng) || 0,
  }
}

/**
 * Konversi item gerakan tanah dari `useInformationStore.events` (+ detail cache bila ada)
 * ke struktur yang dibaca oleh `mapLandslideTo3DState` (0 request API baru).
 */
function informationLandslideToSimItem(ls, detail = null) {
  if (!ls) return null
  const resolvedId = String(ls.rawId || ls.id || '').trim()
  if (!resolvedId) return null
  return {
    id: resolvedId,
    judul: String(detail?.title || ls.title || 'Laporan Gerakan Tanah'),
    deskripsi: String(detail?.description || ls.description || ls.summary || ''),
    kerentanan: String(ls.geologicalCondition || ls.vulnerability || ''),
    rekomendasi: String(detail?.recommendations || ls.recommendations || ls.recommendation || ''),
    provinsi: String(ls.province || ''),
    kabupaten_kota: String(ls.region || ls.shortLocation || ''),
    kecamatan: String(ls.district || ''),
    local_datetime: String(ls.datetime || ls.shortDate || ls.date || ls.time || '-'),
    time_zone: '',
    latitude: Number(ls.lat) || 0,
    longitude: Number(ls.lng) || 0,
    pelapor: String(detail?.author || ls.author || ls.reporter || 'PVMBG'),
    thumbnail: String((detail?.photos && detail.photos[0]) || (Array.isArray(ls.photos) && ls.photos[0]) || ls.photoUrl || ''),
  }
}

function hydrateEarthquakeFromInformationStore(preferredId = '') {
  const ctx = educationStore.initialEarthquakeContext
  const hasInfoCache =
    Array.isArray(informationStore.earthquakes) &&
    informationStore.earthquakes.length > 0 &&
    (informationStore.isLiveData || Boolean(informationStore.lastFetchedAt) || Boolean(ctx))

  if (!hasInfoCache && !ctx?.earthquake) return false

  const converted = hasInfoCache
    ? informationStore.earthquakes.map(informationEarthquakeToSimItem).filter(Boolean)
    : []

  if (ctx?.earthquake) {
    const ctxId = String(ctx.earthquake.id)
    if (!converted.some((item) => String(item.id) === ctxId)) {
      const convertedCtx = informationEarthquakeToSimItem(ctx.earthquake)
      if (convertedCtx) converted.unshift(convertedCtx)
    }
  }

  if (!converted.length) return false

  domainLists.value.earthquake = converted
  const isFallback = informationStore.dataSource === 'fallback' && !informationStore.isLiveData
  domainCacheMeta.value.earthquake = {
    timestamp: informationStore.lastFetchedAt || ctx?.timestamp || Date.now(),
    source: isFallback
      ? 'Snapshot Lokal PVMBG (Bukan Data Terkini)'
      : 'MAGMA Indonesia, PVMBG (Cache Peta Siaga)',
    isFallback,
  }
  cooldownMs.value = getDomainCooldownMs('earthquake')

  const cleanId = String(preferredId || ctx?.id || '').trim()
  const matched = cleanId ? converted.find((item) => String(item.id) === cleanId) : null
  if (matched) {
    selectedIds.value.earthquake = String(matched.id)
  } else if (!selectedIds.value.earthquake) {
    selectedIds.value.earthquake = String(converted[0]?.id || '')
  }
  return true
}

function hydrateLandslideFromInformationStore(preferredId = '') {
  const ctx = educationStore.initialLandslideContext
  const rawLandslides = Array.isArray(informationStore.events)
    ? informationStore.events.filter((e) => e.type === 'landslide')
    : []
  const hasInfoCache =
    rawLandslides.length > 0 &&
    (informationStore.isLiveData || Boolean(informationStore.lastFetchedAt) || Boolean(ctx))

  if (!hasInfoCache && !ctx?.landslide) return false

  const converted = hasInfoCache
    ? rawLandslides
        .map((ls) => {
          const cachedDetail = ls.rawId ? informationStore.landslideDetailCache?.[ls.rawId]?.data : null
          return informationLandslideToSimItem(ls, cachedDetail)
        })
        .filter(Boolean)
    : []

  if (ctx?.landslide) {
    const ctxId = String(ctx.id || ctx.landslide.rawId || ctx.landslide.id || '').trim()
    const idx = converted.findIndex((item) => String(item.id) === ctxId)
    const convertedCtx = informationLandslideToSimItem(ctx.landslide, ctx.detail || null)
    if (convertedCtx) {
      if (idx >= 0) converted[idx] = convertedCtx
      else converted.unshift(convertedCtx)
    }
  }

  if (!converted.length) return false

  domainLists.value.landslide = converted
  const isFallback = informationStore.dataSource === 'fallback' && !informationStore.isLiveData
  domainCacheMeta.value.landslide = {
    timestamp: informationStore.lastFetchedAt || ctx?.timestamp || Date.now(),
    source: isFallback
      ? 'Snapshot Lokal PVMBG (Bukan Data Terkini)'
      : 'MAGMA Indonesia, PVMBG (Cache Peta Siaga)',
    isFallback,
  }
  cooldownMs.value = getDomainCooldownMs('landslide')

  const cleanId = String(preferredId || ctx?.id || '').trim()
  const matched = cleanId ? converted.find((item) => String(item.id) === cleanId) : null
  if (matched) {
    selectedIds.value.landslide = String(matched.id)
  } else if (!selectedIds.value.landslide) {
    selectedIds.value.landslide = String(converted[0]?.id || '')
  }
  return true
}

async function hydrateDomain(domain, forceRefresh = false, preferredKey = '') {
  if (isSyncing.value) return
  if (!forceRefresh) {
    if (domain === 'volcano' && hydrateVolcanoFromInformationStore(preferredKey)) return
    if (domain === 'earthquake' && hydrateEarthquakeFromInformationStore(preferredKey)) return
    if (domain === 'landslide' && hydrateLandslideFromInformationStore(preferredKey)) return
  }

  isSyncing.value = true
  try {
    const res = await loadHazardSimulationData(domain, { forceRefresh })
    domainLists.value[domain] = res?.data || []
    domainCacheMeta.value[domain] = {
      timestamp: res?.timestamp || Date.now(),
      source: res?.source || 'Mode Simulasi / Cache Lokal',
      isFallback: Boolean(res?.isFallback),
    }
    cooldownMs.value = res?.cooldownRemainingMs || getDomainCooldownMs(domain)

    if (domain === 'volcano' && domainLists.value.volcano.length) {
      const cleanTarget = String(preferredKey || selectedIds.value.volcano || '')
        .trim()
        .toUpperCase()
      const matched = cleanTarget
        ? domainLists.value.volcano.find(
            (v) => String(v?.gunung_api?.code || v?.gunung_api?.kode || '').toUpperCase() === cleanTarget,
          )
        : null
      if (matched) {
        selectedIds.value.volcano = String(
          matched.gunung_api?.code || matched.gunung_api?.kode || '',
        ).toUpperCase()
      } else if (!selectedIds.value.volcano) {
        const hasSmr = domainLists.value.volcano.some(
          (v) => String(v?.gunung_api?.code || v?.gunung_api?.kode || '').toUpperCase() === 'SMR',
        )
        selectedIds.value.volcano = hasSmr
          ? 'SMR'
          : String(
              domainLists.value.volcano[0]?.gunung_api?.code ||
                domainLists.value.volcano[0]?.gunung_api?.kode ||
                '',
            ).toUpperCase()
      }
    } else if (domainLists.value[domain].length) {
      const cleanId = String(preferredKey || selectedIds.value[domain] || '').trim()
      const matched = cleanId
        ? domainLists.value[domain].find((item) => String(item?.id || '') === cleanId)
        : null
      if (matched) {
        selectedIds.value[domain] = String(matched.id)
      } else if (!selectedIds.value[domain]) {
        selectedIds.value[domain] = String(domainLists.value[domain][0]?.id || '')
      }
    }
  } finally {
    isSyncing.value = false
  }
}

// ===== Three.js Scene & GSAP Integration (Dynamic import() hanya di rute simulator) =====
let THREEMod = null
let CSS2DObjectCtor = null
let cameraDirectorMod = null
let updateOcclusionFn = null
let sceneManager = null
let diorama = null
let pinEntries = []
let occlusionFrame = 0
let tickTimerId = 0
let idleResumeTimerId = 0
let lastReportedAzimuth = Number.NaN
let isDisposed = false

function toggleEcoMode() {
  const defaultTier = isCompactViewport() ? 'sedang' : 'tinggi'
  const nextTier = qualityTier.value === 'hemat' ? defaultTier : 'hemat'
  qualityTier.value = nextTier
  isAutoDegraded.value = false
  sceneManager?.setQualityTier?.(nextTier)
  diorama?.setQualityTier?.(nextTier)
}

function clearIdleResumeTimer() {
  if (idleResumeTimerId) {
    window.clearTimeout(idleResumeTimerId)
    idleResumeTimerId = 0
  }
}

function scheduleIdleAutoRotateResume() {
  clearIdleResumeTimer()
  if (!autoRotateEnabled.value || prefersReducedMotionLocal()) return
  idleResumeTimerId = window.setTimeout(() => {
    idleResumeTimerId = 0
    if (sceneManager?.controls && autoRotateEnabled.value && !prefersReducedMotionLocal()) {
      sceneManager.controls.autoRotateSpeed = AUTO_ROTATE_SPEED
      sceneManager.controls.autoRotate = true
    }
  }, AUTO_ROTATE_IDLE_RESUME_MS)
}

function syncCameraAzimuth() {
  if (!sceneManager?.controls) return
  const next = sceneManager.controls.getAzimuthalAngle()
  if (!Number.isFinite(next)) return
  if (Number.isNaN(lastReportedAzimuth) || Math.abs(next - lastReportedAzimuth) > 0.004) {
    lastReportedAzimuth = next
    cameraAzimuthRad.value = next
  }
}

function onControlsStart() {
  clearIdleResumeTimer()
  if (sceneManager?.controls) {
    sceneManager.controls.autoRotate = false
  }
}

function onControlsEnd() {
  scheduleIdleAutoRotateResume()
}

function onControlsChange() {
  syncCameraAzimuth()
}

function toggleAutoRotate() {
  const next = !autoRotateEnabled.value
  autoRotateEnabled.value = next
  clearIdleResumeTimer()
  if (sceneManager?.controls) {
    sceneManager.controls.autoRotateSpeed = AUTO_ROTATE_SPEED
    sceneManager.controls.autoRotate = next
  }
}

function handleFlyToNorth() {
  if (!sceneManager || !cameraDirectorMod) return
  clearIdleResumeTimer()
  cameraDirectorMod.flyToNorth(sceneManager.camera, sceneManager.controls, {
    resumeAutoRotate: autoRotateEnabled.value && !prefersReducedMotionLocal(),
  })
}

const animatedVolcanoParams = {
  magmaGlow: 1.5,
  plumeHeight: 0.8,
  plumeOpacity: 0.7,
  dangerRadiusKm: 3,
  windAngleRad: 0,
}

function clearDynamicPins() {
  for (const entry of pinEntries) {
    entry.button?.removeEventListener?.('click', entry.onClick)
    diorama?.group.remove(entry.object)
    entry.wrapper.remove()
  }
  pinEntries = []
}

function rebuildDynamicPins(mode, state) {
  if (!diorama || !THREEMod || !CSS2DObjectCtor) return
  clearDynamicPins()

  const pins = buildPinsForMode(mode, state)
  const dotColor = state.dotClass || 'bg-sky-500'

  for (const pin of pins) {
    const wrapper = document.createElement('div')
    wrapper.style.pointerEvents = 'none'

<<<<<<< HEAD
    const button = document.createElement('button')
    button.type = 'button'
    button.style.pointerEvents = 'auto'
    button.style.transition =
      'opacity 0.25s ease, transform 0.25s ease, background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease'
    button.className =
      'flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-slate-300 bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-slate-800 shadow-sm hover:scale-105 hover:border-sky-600 hover:bg-sky-600 hover:text-white sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[11px]'

    const dot = document.createElement('span')
    dot.className = `inline-block h-1.5 w-1.5 shrink-0 rounded-full sm:h-2 sm:w-2 ${dotColor}`

    const label = document.createElement('span')
    label.className = 'max-w-[115px] truncate sm:max-w-none'
=======
    const clickable = Boolean(pin.evidenceId)
    const badge = document.createElement('div')
    badge.style.pointerEvents = clickable ? 'auto' : 'none'
    badge.style.transition = 'opacity 0.22s ease, transform 0.22s ease'
    badge.className = clickable
      ? 'flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/95 bg-white/92 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 shadow-sm backdrop-blur-xs hover:border-[#0F6E56] hover:bg-white'
      : 'pointer-events-none flex items-center gap-1.5 rounded-full border border-slate-200/95 bg-white/92 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 shadow-sm backdrop-blur-xs'
    if (clickable) {
      badge.title = 'Klik untuk lihat bukti data di panel kanan'
      badge.setAttribute('role', 'button')
      badge.setAttribute('tabindex', '0')
    }

    const dot = document.createElement('span')
    dot.className = `inline-block h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`

    const label = document.createElement('span')
    label.className = 'whitespace-nowrap tabular-nums'
>>>>>>> 2c38b44 (update baruuuu)
    label.textContent = pin.title

    badge.appendChild(dot)
    badge.appendChild(label)
    wrapper.appendChild(badge)

    const onBadgeClick = (e) => {
      e.stopPropagation()
      activePinId.value = pin.id
      focusEvidence(pin.evidenceId)
    }
    if (clickable) {
      badge.addEventListener('click', onBadgeClick)
      badge.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault()
          onBadgeClick(ev)
        }
      })
    }

    const obj = new CSS2DObjectCtor(wrapper)
    obj.position.set(pin.pinPos.x, pin.pinPos.y, pin.pinPos.z)
    obj.userData = { id: pin.id }
    diorama.group.add(obj)

    pinEntries.push({
      id: pin.id,
      object: obj,
      wrapper,
      button: badge,
      nonInteractive: !clickable,
      onClick: onBadgeClick,
      normal: new THREEMod.Vector3(pin.normal.x, pin.normal.y, pin.normal.z).normalize(),
    })
  }
}

function pushVolcanoStateToDiorama(baseState) {
  if (!diorama || !baseState) return
  diorama.applyHazardState('volcano', {
    ...baseState,
    magmaGlowIntensity: animatedVolcanoParams.magmaGlow,
    ashColumnHeight: baseState.hasPlume ? animatedVolcanoParams.plumeHeight : 0,
    ashDensity: baseState.hasPlume ? animatedVolcanoParams.plumeOpacity : 0,
    dangerRadiusKm: animatedVolcanoParams.dangerRadiusKm,
    windDirectionAngle: animatedVolcanoParams.windAngleRad,
  })
  if (sceneManager?.lights) {
    const g = animatedVolcanoParams.magmaGlow
    if (sceneManager.lights.craterLight) {
      sceneManager.lights.craterLight.intensity = baseState.activeHazards?.hasLavaGlow ? 10 * g : 0
    }
    if (sceneManager.lights.magmaLight) sceneManager.lights.magmaLight.intensity = 12 * g
  }
}

function applyActiveModeToDiorama(instant = false) {
  if (!diorama) return
  const mode = activeMode.value
  const state = activeState.value
  if (!state) return

  rebuildDynamicPins(mode, state)
  sceneManager?.setAtmosphere?.({
    weatherType: state.weatherType || 'clear',
    statusLevel: state.statusLevel || 1,
    instant,
  })

  gsap.killTweensOf(animatedVolcanoParams)

  if (mode === 'volcano') {
    if (instant) {
      animatedVolcanoParams.magmaGlow = state.magmaGlow
      animatedVolcanoParams.plumeHeight = state.plumeHeight
      animatedVolcanoParams.plumeOpacity = state.plumeOpacity
      animatedVolcanoParams.dangerRadiusKm = state.dangerRadiusKm
      animatedVolcanoParams.windAngleRad = state.windAngleRad
      pushVolcanoStateToDiorama(state)
    } else {
      gsap.to(animatedVolcanoParams, {
        magmaGlow: state.magmaGlow,
        plumeHeight: state.plumeHeight,
        plumeOpacity: state.plumeOpacity,
        dangerRadiusKm: state.dangerRadiusKm,
        windAngleRad: state.windAngleRad,
        duration: 0.9,
        ease: 'power2.out',
        onUpdate: () => pushVolcanoStateToDiorama(state),
      })
    }
    return
  }

  // Mode Gerakan Tanah atau Gempa & Tsunami
  if (sceneManager?.lights) {
    if (sceneManager.lights.craterLight) sceneManager.lights.craterLight.intensity = 4
    if (sceneManager.lights.magmaLight) sceneManager.lights.magmaLight.intensity = 6
  }
  diorama.applyHazardState(mode, state)
}

function flyToModeOverview(mode) {
  if (!sceneManager || !cameraDirectorMod) return
  clearIdleResumeTimer()
  const preset = cameraDirectorMod.HAZARD_MODE_CAMERAS[mode] || cameraDirectorMod.DEFAULT_OVERVIEW_CAMERA
  cameraDirectorMod.flyToTarget(sceneManager.camera, sceneManager.controls, preset.camPos, preset.targetPos, {
    resumeAutoRotate: autoRotateEnabled.value && !prefersReducedMotionLocal(),
  })
}

function handleResetCamera() {
  activePinId.value = null
  if (!sceneManager || !cameraDirectorMod) return
  clearIdleResumeTimer()
  const preset =
    cameraDirectorMod.HAZARD_MODE_CAMERAS[activeMode.value] || cameraDirectorMod.DEFAULT_OVERVIEW_CAMERA
  cameraDirectorMod.flyToTarget(sceneManager.camera, sceneManager.controls, preset.camPos, preset.targetPos, {
    resumeAutoRotate: autoRotateEnabled.value && !prefersReducedMotionLocal(),
  })
}

function handleKeydown(e) {
  if (e.key === 'Escape') {
    if (photoLightbox.value) {
      closePhotoLightbox()
      return
    }
    if (isRincianOpen.value || showAboutModal.value) return
    if (activeGlossaryTerm.value) activeGlossaryTerm.value = null
    else handleResetCamera()
  }
}

watch(
  [activeMode, selectedIds],
  () => {
    saveSimPrefs(activeMode.value, selectedIds.value)
  },
  { deep: true },
)

watch(activeState, () => {
  photoFailed.value = false
  applyActiveModeToDiorama(false)
})

watch(
  () => [route.query.hazard, route.query.code, route.query.id],
  async ([rawHazard, rawCode, rawId]) => {
    const hazard = String(Array.isArray(rawHazard) ? rawHazard[0] : rawHazard || '').toLowerCase()
    const code = String(Array.isArray(rawCode) ? rawCode[0] : rawCode || '')
      .trim()
      .toUpperCase()
    const itemId = String(Array.isArray(rawId) ? rawId[0] : rawId || '').trim()

    if (hazard === 'volcano' || hazard === 'landslide' || hazard === 'earthquake') {
      if (activeMode.value !== hazard) {
        await switchHazardMode(hazard)
      }
    }
    if (code && activeMode.value === 'volcano') {
      expandedVolcanoRec.value = false
      const exists = domainLists.value.volcano.some(
        (v) => String(v?.gunung_api?.code || v?.gunung_api?.kode || '').toUpperCase() === code,
      )
      if (!exists) {
        await hydrateDomain('volcano', false, code)
      }
      selectedIds.value.volcano = code
      showRightPanel.value = true
    } else if (itemId && (activeMode.value === 'earthquake' || activeMode.value === 'landslide')) {
      const domain = activeMode.value
      const exists = domainLists.value[domain].some((item) => String(item?.id || '') === itemId)
      if (!exists) {
        await hydrateDomain(domain, false, itemId)
      }
      selectedIds.value[domain] = itemId
      showRightPanel.value = true
    }
  },
)

onMounted(async () => {
<<<<<<< HEAD
  await hydrateDomain(activeMode.value, false)
=======
  const rawHazard = Array.isArray(route.query.hazard) ? route.query.hazard[0] : route.query.hazard
  const rawCode = Array.isArray(route.query.code) ? route.query.code[0] : route.query.code
  const rawId = Array.isArray(route.query.id) ? route.query.id[0] : route.query.id
  const initHazard = String(rawHazard || '').toLowerCase()
  const initCode = String(rawCode || '').trim().toUpperCase()
  const initId = String(rawId || '').trim()

  if (initHazard === 'landslide' || initHazard === 'earthquake' || initHazard === 'volcano') {
    activeMode.value = initHazard
  }

  const initPreferredKey = activeMode.value === 'volcano' ? initCode : initId
  await hydrateDomain(activeMode.value, false, initPreferredKey)

  // Tampilkan modal "Tentang simulasi ini" otomatis sekali saat kunjungan pertama ke Simulator
  if (!hasSeenSimulationDisclaimer() && !activeRincianTab.value) {
    showAboutModal.value = true
  }

  if ((initCode || initId) && !isCompactViewport()) {
    showRightPanel.value = true
  }
>>>>>>> 2c38b44 (update baruuuu)

  tickTimerId = window.setInterval(() => {
    nowTick.value = Date.now()
    cooldownMs.value = getDomainCooldownMs(activeMode.value)
  }, 15000)

  if (!containerRef.value || isDisposed) return
  try {
    // Import dinamis Three.js, efek diorama & scene manager hanya saat rute simulator aktif
    const [threeMod, css2dMod, sceneMgrMod, dioramaMod, camDirMod] = await Promise.all([
      import('three'),
      import('three/examples/jsm/renderers/CSS2DRenderer.js'),
      import('../../three/createSceneManager'),
      import('../../three/buildGeologyDiorama'),
      import('../../three/cameraDirector'),
    ])
    if (isDisposed || !containerRef.value) return

    THREEMod = threeMod
    CSS2DObjectCtor = css2dMod.CSS2DObject
    cameraDirectorMod = camDirMod
    updateOcclusionFn = sceneMgrMod.updateOcclusion

    const compact = containerRef.value.clientWidth < 768
    sceneManager = sceneMgrMod.createSceneManager(containerRef.value, {
      initialQuality: qualityTier.value,
      onQualityChange: (nextTier, autoDegraded) => {
        qualityTier.value = nextTier
        if (autoDegraded) isAutoDegraded.value = true
        diorama?.setQualityTier?.(nextTier)
      },
    })
    diorama = dioramaMod.buildGeologyDiorama({ isMobile: compact })
    diorama.setQualityTier(qualityTier.value)
    sceneManager.scene.add(diorama.group)

<<<<<<< HEAD
    const rawInit = HAZARD_MODE_CAMERAS[activeMode.value] || HAZARD_MODE_CAMERAS.volcano
    const { cam: initCamPos, target: initTargetPos } = adjustForMobileViewport(
      rawInit.camPos,
      rawInit.targetPos,
    )
    sceneManager.camera.position.set(initCamPos.x, initCamPos.y, initCamPos.z)
    sceneManager.controls.target.set(initTargetPos.x, initTargetPos.y, initTargetPos.z)
    sceneManager.controls.autoRotate = true
    sceneManager.controls.autoRotateSpeed = 0.35
    sceneManager.controls.update()

    sceneManager.controls.addEventListener('start', () => {
      if (!isPanelsHidden.value) isPanelsHidden.value = true
      if (isCompactViewport()) {
        if (showRightPanel.value) isSheetCollapsed.value = true
      } else if (showRightPanel.value) {
        showRightPanel.value = false
      }
    })
=======
    const initCam =
      cameraDirectorMod.HAZARD_MODE_CAMERAS[activeMode.value] ||
      cameraDirectorMod.HAZARD_MODE_CAMERAS.volcano
    sceneManager.camera.position.set(initCam.camPos.x, initCam.camPos.y, initCam.camPos.z)
    sceneManager.controls.target.set(initCam.targetPos.x, initCam.targetPos.y, initCam.targetPos.z)
    sceneManager.controls.autoRotate = autoRotateEnabled.value && !prefersReducedMotionLocal()
    sceneManager.controls.autoRotateSpeed = AUTO_ROTATE_SPEED
    sceneManager.controls.update()

    sceneManager.controls.addEventListener('start', onControlsStart)
    sceneManager.controls.addEventListener('end', onControlsEnd)
    sceneManager.controls.addEventListener('change', onControlsChange)
>>>>>>> 2c38b44 (update baruuuu)

    syncCameraAzimuth()
    applyActiveModeToDiorama(true)

    sceneManager.start((_delta, elapsed) => {
      diorama?.update(elapsed, null)
      syncCameraAzimuth()
      occlusionFrame++
      if (occlusionFrame % 3 === 0 && updateOcclusionFn) {
        updateOcclusionFn(sceneManager.camera, diorama.terrainMesh, pinEntries, activePinId.value)
      }
    })
  } catch (err) {
    console.error('[SimulationStage3D] WebGL gagal diinisialisasi:', err)
    isWebGLReady.value = false
  }

  window.addEventListener('keydown', handleKeydown)
})

function cleanupWebGLResources() {
  if (isDisposed) return
  isDisposed = true
  clearIdleResumeTimer()
  if (tickTimerId) {
    window.clearInterval(tickTimerId)
    tickTimerId = 0
  }
  window.removeEventListener('keydown', handleKeydown)
  window.clearTimeout(highlightEvidenceTimer)
  gsap.killTweensOf(animatedVolcanoParams)
  clearDynamicPins()
  if (sceneManager) {
    sceneManager.controls?.removeEventListener('start', onControlsStart)
    sceneManager.controls?.removeEventListener('end', onControlsEnd)
    sceneManager.controls?.removeEventListener('change', onControlsChange)
    cameraDirectorMod?.killCameraTweens?.(sceneManager.camera, sceneManager.controls)
  }
  diorama?.dispose()
  sceneManager?.dispose()
  diorama = null
  sceneManager = null
}

onBeforeUnmount(() => {
  cleanupWebGLResources()
})
</script>

<template>
  <section
    class="relative h-full w-full overflow-hidden bg-[#e0f2fe] text-slate-900 select-none"
    aria-label="Simulator Multi-Bahaya Geologi 3D Berbasis MAGMA Open API v2"
  >
    <!-- Lapisan 1: Kanvas 3D Penuh -->
    <div ref="containerRef" class="absolute inset-0 h-full w-full" />

    <!-- Fallback jika WebGL tidak tersedia -->
    <div
      v-if="!isWebGLReady"
      class="absolute inset-0 z-10 flex items-center justify-center bg-slate-50/95 p-6 text-center"
    >
      <div class="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-lg">
        <h2 class="text-base font-bold text-slate-900">Tampilan 3D Tidak Tersedia</h2>
        <p class="mt-2 text-sm text-slate-600">
          Browser Anda tidak mendukung WebGL. Data laporan resmi PVMBG tetap dapat dibaca melalui
          panel informasi.
        </p>
      </div>
    </div>

<<<<<<< HEAD
    <!-- Lapisan 2A (Desktop md+): Tombol Minimize / Buka Panel di Kiri Atas -->
    <button
      type="button"
      aria-label="Buka Panel Simulator Multi-Bahaya"
      class="absolute top-4 left-4 z-30 hidden cursor-pointer items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-2 text-xs font-bold text-slate-900 shadow-lg backdrop-blur-md transition-all duration-300 ease-out hover:bg-white hover:shadow-xl active:scale-95 md:inline-flex"
      :class="
        isPanelsHidden
          ? 'pointer-events-auto scale-100 opacity-100'
          : 'pointer-events-none scale-75 opacity-0'
      "
      @click="openLeftPanel"
    >
      <EduIcon name="dock_to_right" class="text-[18px] text-emerald-700" />
      <span>Buka Panel</span>
    </button>

    <!-- Lapisan 2B (Desktop md+): Top Floating Control Bar di Tengah Atas -->
    <div
      class="pointer-events-none absolute top-3.5 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-2 md:flex"
=======
    <!-- Lapisan 2A: Rel Kecil Panel Kiri saat Dilipat (Desktop & Tablet >= 768px) -->
    <div
      v-if="isPanelsHidden && !isFocusMode"
      role="navigation"
      aria-label="Rel panel kiri Simulator"
      class="absolute top-4 left-4 z-25 hidden w-12 flex-col items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 py-2 shadow-lg backdrop-blur-md md:flex"
    >
      <button
        type="button"
        aria-label="Buka panel kiri"
        title="Buka panel kiri"
        class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
        @click="openLeftPanel"
      >
        <EduIcon name="chevron_right" class="text-[20px]" />
      </button>
      <div class="my-0.5 h-px w-7 bg-slate-200"></div>
      <button
        v-for="tab in HAZARD_TABS"
        :key="`rail-${tab.key}`"
        type="button"
        :aria-label="`Buka daftar ${tab.label}`"
        :title="tab.label"
        class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
        :class="
          activeMode === tab.key
            ? 'bg-[#EAF4F1] text-[#0F6E56]'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
        "
        @click="switchHazardMode(tab.key); openLeftPanel()"
      >
        <EduIcon :name="tab.icon" class="text-[18px]" />
      </button>
    </div>

    <!-- Lapisan 2A-R: Rel Kecil Panel Kanan saat Dilipat (Desktop & Tablet >= 768px) -->
    <div
      v-if="!showRightPanel && !isFocusMode"
      class="absolute top-4 right-4 z-25 hidden flex-col items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-lg backdrop-blur-md md:flex"
    >
      <button
        type="button"
        aria-label="Buka panel rincian data PVMBG"
        title="Buka panel rincian"
        class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
        @click="openRightPanel"
      >
        <EduIcon name="chevron_left" class="text-[20px]" />
      </button>
      <button
        type="button"
        aria-label="Lihat laporan PVMBG"
        title="Ringkasan & Laporan PVMBG"
        class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#EAF4F1] text-[#0F6E56] transition hover:bg-[#d8ece6] focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
        @click="openRightPanel"
      >
        <EduIcon name="description" class="text-[18px]" />
      </button>
    </div>

    <!-- Lapisan 2B: Chip Identitas Gunung Permanen di Tengah Atas (Selalu Terkunci di Ruang Bebas Antar-Panel) -->
    <div
      class="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-35 flex flex-col items-center gap-1.5 transition-all duration-300 sm:top-3.5"
      :class="desktopCenterInsetClass"
>>>>>>> 2c38b44 (update baruuuu)
    >
      <div
        class="pointer-events-auto flex w-full max-w-full items-center justify-between gap-1.5 rounded-2xl border border-slate-200/95 bg-white/96 px-1.5 py-1.5 shadow-lg backdrop-blur-md md:w-auto md:gap-2 md:px-2"
      >
        <!-- Tombol Kembali ke Peta -->
        <button
          type="button"
<<<<<<< HEAD
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
          title="Reset Kamera (Esc)"
          @click="handleResetCamera"
        >
          <EduIcon name="center_focus_strong" class="text-[16px]" />
          <span class="hidden sm:inline">Reset Kamera</span>
        </button>
=======
          aria-label="Kembali ke Peta Siaga"
          title="Kembali ke Peta Siaga"
          class="inline-flex h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 transition hover:border-[#0F6E56]/40 hover:bg-[#EAF4F1] hover:text-[#0F6E56] focus-visible:outline-2 focus-visible:outline-[#0F6E56] md:h-9 md:px-2.5 2xl:px-3"
          @click="goBackToMap"
        >
          <EduIcon name="arrow_back" class="text-[17px]" />
          <span class="hidden sm:inline 2xl:hidden">Peta</span>
          <span class="hidden 2xl:inline">Kembali ke Peta</span>
        </button>

        <!-- Identitas Gunung + Level Resmi + Label Kepatuhan (Selalu Terlihat saat Zoom) -->
        <div class="min-w-0 flex-1 px-1 text-left md:flex-initial md:px-2 md:text-center">
          <div class="flex items-center gap-1.5 truncate text-xs font-extrabold text-slate-900 md:justify-center md:text-[13px]">
            <template v-if="activeMode === 'volcano'">
              <span class="truncate">{{ activeVolcanoState.name }}</span>
              <span class="text-slate-300" aria-hidden="true">·</span>
              <span :class="['shrink-0 font-bold', officialStatusTextClass]">
                Level {{ activeVolcanoState.romanLevel }} resmi
              </span>
            </template>
            <template v-else-if="activeMode === 'landslide'">
              <span class="truncate">{{ activeLandslideState.shortTitle }}</span>
              <span class="text-slate-300" aria-hidden="true">·</span>
              <span class="shrink-0 font-bold text-amber-800">{{ activeLandslideState.statusLabel }}</span>
            </template>
            <template v-else>
              <span class="truncate">{{ activeEarthquakeState.location }}</span>
              <span class="text-slate-300" aria-hidden="true">·</span>
              <span class="shrink-0 font-bold text-rose-700">M {{ activeEarthquakeState.magnitude }}</span>
            </template>
          </div>
          <p class="truncate text-[10.5px] font-medium text-slate-600">
            Ilustrasi edukasi 3D · bukan prediksi erupsi
          </p>
        </div>

        <!-- Tombol Info (Tentang Simulasi), Fokus & Reset Kamera -->
        <div class="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Tentang simulasi ini"
            title="Tentang simulasi ini"
            class="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#0F6E56] md:h-9 md:w-9"
            @click="openAboutModal"
          >
            <EduIcon name="info" class="text-[18px]" />
          </button>

          <button
            type="button"
            :aria-pressed="isFocusMode"
            :aria-label="isFocusMode ? 'Tampilkan kembali panel kiri dan kanan' : 'Mode fokus sembunyikan kedua panel'"
            :title="isFocusMode ? 'Keluar mode fokus' : 'Mode fokus (sembunyikan panel)'"
            class="hidden h-9 w-9 cursor-pointer items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-[#0F6E56] md:inline-flex 2xl:w-auto 2xl:px-2.5"
            :class="
              isFocusMode
                ? 'border-[#0F6E56] bg-[#0F6E56] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            "
            @click="toggleFocusMode"
          >
            <EduIcon :name="isFocusMode ? 'fullscreen_exit' : 'fullscreen'" class="text-[17px]" />
            <span class="hidden 2xl:inline">{{ isFocusMode ? 'Panel' : 'Fokus' }}</span>
          </button>

          <button
            type="button"
            aria-label="Reset kamera ke sudut awal"
            title="Reset kamera (Esc)"
            class="inline-flex h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F6E56] md:h-9 md:px-2.5 2xl:px-3"
            @click="handleResetCamera"
          >
            <EduIcon name="center_focus_strong" class="text-[17px]" />
            <span class="hidden xl:inline 2xl:hidden">Reset</span>
            <span class="hidden 2xl:inline">Reset kamera</span>
          </button>
        </div>
>>>>>>> 2c38b44 (update baruuuu)
      </div>
    </div>

    <!-- Lapisan 2C (Mobile <768px): Kompas, Putar Otomatis & Efek Hemat di Kanan Atas -->
    <div class="absolute top-[4.75rem] right-3 z-25 flex flex-col items-center gap-2 md:hidden">
      <CompassRose :azimuth-rad="cameraAzimuthRad" size="sm" @reset-north="handleFlyToNorth" />
      <button
        type="button"
        :aria-pressed="autoRotateEnabled"
        :aria-label="autoRotateEnabled ? 'Matikan putar otomatis diorama' : 'Aktifkan putar otomatis diorama'"
        :title="autoRotateEnabled ? 'Putar otomatis: Aktif' : 'Putar otomatis: Mati'"
        class="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border shadow-lg backdrop-blur-md transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56] active:scale-95"
        :class="
          autoRotateEnabled
            ? 'border-[#0F6E56]/40 bg-[#EAF4F1]/95 text-[#0F6E56]'
            : 'border-slate-200/95 bg-white/95 text-slate-600'
        "
        @click="toggleAutoRotate"
      >
        <EduIcon name="360" class="text-[20px]" />
      </button>
      <button
        type="button"
        :aria-pressed="qualityTier === 'hemat'"
        :aria-label="qualityTier === 'hemat' ? 'Matikan mode efek hemat' : 'Aktifkan mode efek hemat'"
        :title="qualityTier === 'hemat' ? 'Efek hemat: Aktif' : 'Efek hemat: Nonaktif'"
        class="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border shadow-lg backdrop-blur-md transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56] active:scale-95"
        :class="
          qualityTier === 'hemat'
            ? 'border-amber-400/70 bg-amber-50/95 text-amber-900'
            : 'border-slate-200/95 bg-white/95 text-slate-600'
        "
        @click="toggleEcoMode"
      >
        <EduIcon name="eco" class="text-[20px]" />
      </button>
    </div>

    <!-- Fallback Chip Seismik VAR di Sudut Kiri Atas Stage (Hanya bila tidak ada titik 3D spesifik) -->
    <div
      v-if="fallbackSeismicChipLabel"
      class="pointer-events-none absolute top-[4.85rem] left-3 z-20 hidden max-w-[190px] items-center gap-1.5 rounded-full border border-slate-200/95 bg-white/92 px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-sm backdrop-blur-xs transition-all duration-300 md:inline-flex"
      :class="
        isFocusMode
          ? 'md:left-4'
          : isPanelsHidden
            ? 'md:left-[4.5rem]'
            : 'md:left-[19.5rem] xl:left-[20rem] 2xl:left-[21.5rem]'
      "
    >
      <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="activeVolcanoState.dotClass || 'bg-amber-600'"></span>
      <span class="truncate tabular-nums">{{ fallbackSeismicChipLabel }}</span>
    </div>

    <!-- Lapisan 2D (Desktop/Tablet >=768px): 1 Wadah Flex Bawah Responsif Anti-Tabrakan -->
    <div
      class="pointer-events-none absolute right-3 bottom-3 left-3 z-25 hidden flex-wrap items-center justify-between gap-2 transition-all duration-300 md:flex"
      :class="desktopCenterInsetClass"
    >
      <div class="pointer-events-auto flex items-center gap-1.5">
        <CompassRose :azimuth-rad="cameraAzimuthRad" size="sm" @reset-north="handleFlyToNorth" />
        <button
          type="button"
          :aria-pressed="autoRotateEnabled"
          :aria-label="autoRotateEnabled ? 'Matikan putar otomatis diorama' : 'Aktifkan putar otomatis diorama'"
          :title="autoRotateEnabled ? 'Putar otomatis: Aktif' : 'Putar otomatis: Mati'"
          class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold shadow-md backdrop-blur-md transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56] active:scale-95 2xl:px-3"
          :class="
            autoRotateEnabled
              ? 'border-[#0F6E56]/35 bg-white/95 text-[#0F6E56] hover:bg-[#EAF4F1]'
              : 'border-slate-200/95 bg-white/95 text-slate-600 hover:bg-slate-50'
          "
          @click="toggleAutoRotate"
        >
          <EduIcon name="360" class="text-[16px]" />
          <span class="2xl:hidden">Putar{{ autoRotateEnabled ? '' : ' mati' }}</span>
          <span class="hidden 2xl:inline">Putar otomatis: {{ autoRotateEnabled ? 'Aktif' : 'Mati' }}</span>
        </button>
        <button
          type="button"
          :aria-pressed="qualityTier === 'hemat'"
          :aria-label="qualityTier === 'hemat' ? 'Matikan efek hemat' : 'Aktifkan efek hemat untuk performa lebih ringan'"
          :title="isAutoDegraded ? 'Diturunkan otomatis agar tetap mulus' : 'Atur kualitas efek 3D'"
          class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold shadow-md backdrop-blur-md transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56] active:scale-95 2xl:px-3"
          :class="
            qualityTier === 'hemat'
              ? 'border-amber-400/70 bg-amber-50/95 text-amber-900 hover:bg-amber-100'
              : 'border-slate-200/95 bg-white/95 text-slate-600 hover:bg-slate-50'
          "
          @click="toggleEcoMode"
        >
          <EduIcon name="eco" class="text-[15px]" />
          <span class="2xl:hidden">Hemat</span>
          <span class="hidden 2xl:inline">Efek hemat</span>
        </button>
      </div>

      <!-- Pil Info Ringkas: Angin & Radius Resmi (Otomatis wrap rapi jika ruang sempit, tidak pernah menumpuk) -->
      <div
        v-if="activeMode === 'volcano'"
        class="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-md backdrop-blur-md"
      >
        <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
          <svg
            viewBox="0 0 24 24"
            class="h-3.5 w-3.5 shrink-0 text-[#0F6E56]"
            aria-hidden="true"
            :style="{ transform: `rotate(${windArrowRotationDeg}deg)` }"
          >
            <path
              d="M12 3l4.5 9h-3v9h-3v-9h-3L12 3z"
              fill="currentColor"
            />
          </svg>
          <span>
            Angin:
            <strong class="text-slate-900">{{ activeVolcanoState.windDirectionLabel }}</strong>
          </span>
        </span>
        <span class="text-slate-300" aria-hidden="true">·</span>
        <span class="whitespace-nowrap font-semibold text-slate-800">{{ activeVolcanoState.dangerRadiusLabel }}</span>
      </div>
    </div>

    <!-- Lapisan 3: Sidebar Kiri Mengambang (Desktop/Tablet >= 768px) -->
    <aside
<<<<<<< HEAD
      class="fixed inset-y-0 left-0 z-50 flex w-[85vw] max-w-xs flex-col overflow-hidden bg-white shadow-2xl transition-all duration-300 ease-out md:absolute md:top-4 md:bottom-4 md:left-4 md:z-20 md:w-76 md:max-w-none md:origin-top-left md:rounded-2xl md:border md:border-slate-200/90 md:bg-white/92 md:shadow-xl md:backdrop-blur-md xl:w-84"
      :class="
        isPanelsHidden
          ? 'pointer-events-none -translate-x-full opacity-0 md:translate-x-0 md:scale-[0.2]'
          : 'pointer-events-auto translate-x-0 opacity-100 md:scale-100'
=======
      class="absolute top-4 bottom-4 left-4 z-20 hidden w-72 origin-top-left flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xl backdrop-blur-md transition-all duration-300 ease-out md:flex xl:w-[296px] 2xl:w-80"
      :class="
        isPanelsHidden || isFocusMode
          ? 'pointer-events-none scale-[0.2] opacity-0'
          : 'pointer-events-auto scale-100 opacity-100'
>>>>>>> 2c38b44 (update baruuuu)
      "
    >
      <!-- Header & 3-Segment Hazard Switcher -->
      <div class="border-b border-slate-200/80 px-3.5 pt-3.5 pb-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <EduIcon
              :name="
                activeMode === 'landslide'
                  ? 'landslide'
                  : activeMode === 'earthquake'
                    ? 'tsunami'
                    : 'volcano'
              "
              class="text-[20px]"
              :class="
                activeMode === 'landslide'
                  ? 'text-amber-600'
                  : activeMode === 'earthquake'
                    ? 'text-sky-600'
                    : 'text-orange-600'
              "
            />
            <div>
<<<<<<< HEAD
              <h1 class="text-sm font-bold tracking-tight text-slate-900">
                Simulator Multi-Bahaya
              </h1>
              <p class="text-[10px] text-slate-500">MAGMA Open API v2 • PVMBG</p>
=======
              <h1 class="text-sm font-bold tracking-tight text-slate-900">Simulator Multi-Bahaya</h1>
              <p class="text-[10px] text-slate-500">MAGMA Indonesia • PVMBG</p>
>>>>>>> 2c38b44 (update baruuuu)
            </div>
          </div>

          <button
            type="button"
            title="Lipat panel kiri"
            aria-label="Lipat panel kiri"
            class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
            @click="minimizeLeftPanel"
          >
            <EduIcon name="chevron_left" class="text-[18px]" />
          </button>
        </div>

        <!-- 3-Segment Hazard Switcher -->
        <div
          class="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100/90 p-1"
          role="tablist"
          aria-label="Pilih Domain Bahaya Geologi"
        >
          <button
            v-for="tab in HAZARD_TABS"
            :key="tab.key"
            type="button"
            role="tab"
            :aria-selected="activeMode === tab.key"
            class="flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-1.5 text-[10px] font-bold transition"
            :class="
              activeMode === tab.key
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            "
            @click="switchHazardMode(tab.key)"
          >
            <EduIcon :name="tab.icon" class="text-[17px]" />
            <span class="text-center leading-tight">{{ tab.label }}</span>
          </button>
        </div>

        <!-- Pencarian Cepat -->
        <div class="relative mt-2.5">
          <EduIcon
            name="search"
            class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-slate-400"
          />
          <input
            v-model="searchQuery"
            type="text"
            :placeholder="
              activeMode === 'volcano'
                ? 'Cari nama gunung atau wilayah...'
                : activeMode === 'landslide'
                  ? 'Cari lokasi gerakan tanah...'
                  : 'Cari lokasi gempa atau wilayah...'
            "
            class="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
          />
          <button
            v-if="searchQuery"
            type="button"
            aria-label="Hapus pencarian"
            class="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            @click="searchQuery = ''"
          >
            <EduIcon name="close" class="text-[14px]" />
          </button>
        </div>

        <!-- Filter Cepat Kontekstual -->
        <div class="mt-2 flex flex-wrap gap-1">
          <button
            v-for="flt in currentFilters"
            :key="flt.key"
            type="button"
            class="cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-semibold transition"
            :class="
              activeFilter === flt.key
                ? 'bg-sky-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            "
            @click="activeFilter = flt.key"
          >
            {{ flt.label }}
          </button>
        </div>
      </div>

      <!-- Daftar Item Kontekstual per Mode -->
      <div class="flex-1 space-y-1.5 overflow-y-auto px-3 py-2.5">
        <!-- Mode 1: Daftar Gunung Api (2 Baris Bersih: Nama + Level Romawi; Wilayah) -->
        <template v-if="activeMode === 'volcano'">
          <button
            v-for="{ state } in filteredVolcanoes"
            :key="state.code"
            type="button"
            class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
            :class="
              activeVolcanoState.code === state.code
                ? 'border-[#0F6E56]/35 bg-[#EAF4F1]/80'
                : 'border-transparent bg-transparent hover:border-slate-200 hover:bg-slate-50'
            "
            @click="selectVolcano(state.code)"
          >
            <div class="min-w-0">
              <div class="whitespace-normal text-xs font-bold leading-snug text-slate-900">{{ state.name }}</div>
              <p class="mt-0.5 whitespace-normal text-[11px] leading-snug text-slate-500">
                {{ dedupVolcanoListRegion(state) }}
              </p>
            </div>
            <span
              class="shrink-0 font-mono text-xs font-extrabold tabular-nums"
              :class="getLevelRomanColor(state.statusLevel)"
              :title="state.statusRaw"
            >
              {{ state.romanLevel }}
            </span>
          </button>
          <p v-if="!filteredVolcanoes.length" class="py-6 text-center text-xs text-slate-500">
            Gunung api tidak ditemukan.
          </p>
        </template>

        <!-- Mode 2: Daftar Gerakan Tanah -->
        <template v-else-if="activeMode === 'landslide'">
          <button
            v-for="{ id, state } in filteredLandslides"
            :key="id"
            type="button"
            class="flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition"
            :class="
              activeLandslideState.id === id
                ? 'border-sky-400 bg-sky-50/90 shadow-xs'
                : 'border-transparent bg-slate-50/80 hover:border-slate-200 hover:bg-white'
            "
            @click="selectLandslide(id)"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="h-2 w-2 shrink-0 rounded-full" :class="state.dotClass" />
<<<<<<< HEAD
                <span class="truncate text-xs font-bold text-slate-900">{{
                  state.shortTitle
                }}</span>
=======
                <span class="whitespace-normal text-xs font-bold leading-snug text-slate-900">{{ state.shortTitle }}</span>
>>>>>>> 2c38b44 (update baruuuu)
              </div>
              <p class="mt-0.5 whitespace-normal pl-3.5 text-[10px] leading-snug text-slate-500">
                {{ state.location }}
              </p>
              <p class="mt-0.5 whitespace-normal pl-3.5 text-[10px] leading-snug text-slate-400">
                {{ state.reportTypeLabel }} • {{ state.slopeLabel }}
              </p>
            </div>
            <span
              class="shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold"
              :class="state.badgeClass"
            >
              {{ state.statusLabel }}
            </span>
          </button>
          <p v-if="!filteredLandslides.length" class="py-6 text-center text-xs text-slate-500">
            Laporan gerakan tanah tidak ditemukan.
          </p>
        </template>

        <!-- Mode 3: Daftar Gempa Bumi & Tsunami -->
        <template v-else>
          <button
            v-for="{ id, state } in filteredEarthquakes"
            :key="id"
            type="button"
            class="flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition"
            :class="
              activeEarthquakeState.id === id
                ? 'border-sky-400 bg-sky-50/90 shadow-xs'
                : 'border-transparent bg-slate-50/80 hover:border-slate-200 hover:bg-white'
            "
            @click="selectEarthquake(id)"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="h-2 w-2 shrink-0 rounded-full" :class="state.dotClass" />
                <span class="whitespace-normal text-xs font-bold leading-snug text-slate-900">{{ state.location }}</span>
              </div>
              <p class="mt-0.5 whitespace-normal pl-3.5 text-[10px] leading-snug text-slate-500">
                Kedalaman {{ state.depthKm }} km ({{ state.depthCategory }})
              </p>
              <p class="mt-0.5 whitespace-normal pl-3.5 text-[10px] leading-snug text-slate-400">
                {{ state.datetimeLabel }}
              </p>
            </div>
            <span
              class="shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold"
              :class="state.badgeClass"
            >
              M {{ state.magnitude }}
            </span>
          </button>
          <p v-if="!filteredEarthquakes.length" class="py-6 text-center text-xs text-slate-500">
            Kejadian gempa bumi tidak ditemukan.
          </p>
        </template>
      </div>

      <!-- Footer Indikator Cache Browser (TTL 6j) & Sinkronisasi -->
      <div class="border-t border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2">
            <EduIcon name="database" class="text-[16px] text-slate-500" />
            <div class="min-w-0">
<<<<<<< HEAD
              <p class="truncate text-[10px] font-semibold text-slate-700">
                {{ currentCacheMeta.source }}
              </p>
              <p class="truncate text-[10px] text-slate-500">
=======
              <p class="whitespace-normal text-[10px] font-semibold leading-snug text-slate-700">{{ currentCacheMeta.source }}</p>
              <p class="whitespace-normal text-[10px] leading-snug text-slate-500">
>>>>>>> 2c38b44 (update baruuuu)
                Cache browser (TTL 6j) • {{ cacheAgeLabel }}
              </p>
            </div>
          </div>
          <button
            type="button"
            :disabled="isSyncing || cooldownMs > 0"
            class="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-55"
            @click="hydrateDomain(activeMode, true)"
          >
            <EduIcon name="sync" class="text-[14px]" :class="{ 'animate-spin': isSyncing }" />
            <span v-if="isSyncing">Menyinkronkan...</span>
            <span v-else-if="cooldownMs > 0">Tunggu {{ cooldownLabel }}</span>
            <span v-else>Perbarui</span>
          </button>
        </div>
      </div>
    </aside>

<<<<<<< HEAD
    <!-- Lapisan 4A: Mobile Collapsed Mini-Bar (< md saat Bottom Sheet dilipat, h-14) -->
    <div
      v-if="showRightPanel && isSheetCollapsed"
      class="fixed inset-x-3 bottom-3 z-40 flex h-14 items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-3.5 shadow-xl backdrop-blur-md md:hidden"
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        @click="isSheetCollapsed = false"
      >
        <span class="h-2 w-2 shrink-0 rounded-full" :class="activeState.dotClass" />
        <span class="truncate text-xs font-bold text-slate-900">
          {{
            activeMode === 'volcano'
              ? `Gunung ${activeVolcanoState.name}`
              : activeMode === 'landslide'
                ? activeLandslideState.shortTitle
                : `M ${activeEarthquakeState.magnitude} • ${activeEarthquakeState.location}`
          }}
        </span>
      </button>
      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-slate-100 text-slate-700"
          aria-label="Perluas laporan"
          @click="isSheetCollapsed = false"
        >
          <EduIcon name="expand_less" class="text-[18px]" />
        </button>
        <button
          type="button"
          class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
          aria-label="Tutup laporan"
          @click="showRightPanel = false"
        >
          <EduIcon name="close" class="text-[18px]" />
        </button>
      </div>
    </div>

    <!-- Lapisan 4B: Sidebar Kanan — Mobile: Collapsible Bottom Sheet (max-h-38dvh) | Desktop: Kanan -->
    <aside
      class="fixed inset-x-0 bottom-0 z-40 flex max-h-[38dvh] flex-col overflow-hidden rounded-t-2xl border-t border-slate-200 bg-white/95 shadow-2xl backdrop-blur-md transition-all duration-300 md:absolute md:inset-x-auto md:top-4 md:right-4 md:bottom-auto md:z-20 md:max-h-[calc(100%-2rem)] md:w-80 md:rounded-2xl md:border md:border-slate-200/90 md:shadow-xl xl:w-96"
      :class="
        !showRightPanel
          ? 'pointer-events-none translate-y-full opacity-0 md:translate-y-0 md:translate-x-6'
          : isSheetCollapsed
            ? 'pointer-events-none translate-y-full opacity-0 md:pointer-events-auto md:translate-y-0 md:translate-x-0 md:opacity-100'
            : 'pointer-events-auto translate-y-0 opacity-100 md:translate-x-0'
      "
    >
      <!-- Drag Handle Bar Mobile -->
      <button
        type="button"
        class="flex w-full shrink-0 cursor-pointer justify-center pt-2 pb-1 md:hidden"
        aria-label="Lipat panel laporan"
        @click="isSheetCollapsed = true"
      >
        <span class="h-1 w-10 rounded-full bg-slate-300" />
      </button>

      <!-- ==================== HEADER SIDEBAR KANAN ==================== -->
      <div class="border-b border-slate-200/80 px-4 pt-2 pb-3 md:pt-3.5">
=======
    <!-- Lapisan 4: Sidebar Kanan Mengambang — Panel Ringkas PVMBG (Maks. 340px Desktop/Tablet >= 768px) -->
    <aside
      class="absolute top-4 right-4 z-20 hidden max-h-[calc(100%-2rem)] w-[340px] max-w-[340px] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/96 shadow-xl backdrop-blur-md transition-all duration-300 md:flex"
      :class="
        !showRightPanel || isFocusMode
          ? 'pointer-events-none translate-x-6 opacity-0'
          : 'pointer-events-auto translate-x-0 opacity-100'
      "
    >
      <!-- ==================== HEADER SIDEBAR KANAN (RINGKAS & BERSIH) ==================== -->
      <div class="border-b border-slate-200/80 px-4 pt-3.5 pb-3">
>>>>>>> 2c38b44 (update baruuuu)
        <div class="flex items-start justify-between gap-2">
          <!-- Baris 1 & 2: Pill Status Resmi + Pill Klikabel Ilustrasi 3D (i) + Judul -->
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <template v-if="activeMode === 'volcano'">
                <span
                  class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                  :class="activeVolcanoState.badgeClass"
                >
                  <span class="h-1.5 w-1.5 rounded-full" :class="activeVolcanoState.dotClass" />
                  {{ activeVolcanoState.statusRaw }}
                </span>
              </template>
              <template v-else-if="activeMode === 'landslide'">
                <span
                  class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                  :class="activeLandslideState.badgeClass"
                >
                  <span class="h-1.5 w-1.5 rounded-full" :class="activeLandslideState.dotClass" />
                  {{ activeLandslideState.vulnerabilityLabel }}
                </span>
              </template>
              <template v-else>
                <span
                  class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                  :class="activeEarthquakeState.badgeClass"
                >
                  <span class="h-1.5 w-1.5 rounded-full" :class="activeEarthquakeState.dotClass" />
                  M {{ activeEarthquakeState.magnitude }}
                </span>
                <span
                  class="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold"
                  :class="
                    activeEarthquakeState.isTsunami
                      ? 'border-red-300 bg-red-50 text-red-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  "
                >
                  {{ activeEarthquakeState.tsunamiStatusLabel }}
                </span>
              </template>

              <button
                type="button"
                aria-label="Tentang simulasi ilustrasi 3D"
                title="Baca keterangan Ilustrasi Edukasi 3D"
                class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900 transition hover:border-amber-300 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
                @click="openAboutModal"
              >
                <span>Ilustrasi 3D</span>
                <EduIcon name="info" class="text-[12px] text-amber-800" />
              </button>
            </div>

            <h2
              v-if="activeMode === 'volcano'"
              class="mt-1.5 whitespace-normal text-base font-extrabold leading-snug text-slate-900"
            >
              Gunung {{ activeVolcanoState.name }}
              <span class="font-mono text-xs font-semibold text-slate-500">({{ activeVolcanoState.code }})</span>
            </h2>
<<<<<<< HEAD
            <p class="truncate text-[11px] tabular-nums text-slate-500">
              {{ activeVolcanoState.location }}
              <template v-if="activeVolcanoState.elevationMeters">
                · {{ activeVolcanoState.elevationMeters.toLocaleString('id-ID') }} mdpl
              </template>
            </p>
          </div>

          <!-- Header Mode 2: Gerakan Tanah -->
          <div v-else-if="activeMode === 'landslide'" class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                :class="activeLandslideState.badgeClass"
              >
                <span class="h-1.5 w-1.5 rounded-full" :class="activeLandslideState.dotClass" />
                {{ activeLandslideState.vulnerabilityLabel }}
              </span>
              <span
                class="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
              >
                {{ activeLandslideState.reportTypeLabel }}
              </span>
            </div>
            <h2 class="mt-1.5 line-clamp-2 text-sm font-bold leading-snug text-slate-900">
=======
            <h2
              v-else-if="activeMode === 'landslide'"
              class="mt-1.5 whitespace-normal text-sm font-extrabold leading-snug text-slate-900"
            >
>>>>>>> 2c38b44 (update baruuuu)
              {{ activeLandslideState.title }}
            </h2>
            <h2
              v-else
              class="mt-1.5 whitespace-normal text-sm font-extrabold leading-snug text-slate-900"
            >
              {{ activeEarthquakeState.title }}
            </h2>
          </div>

<<<<<<< HEAD
          <div class="flex shrink-0 items-center gap-1">
            <button
              type="button"
              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 md:hidden"
              aria-label="Lipat panel laporan"
              @click="isSheetCollapsed = true"
            >
              <EduIcon name="expand_more" class="text-[20px]" />
            </button>
            <button
              type="button"
              class="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Tutup panel laporan"
              @click="showRightPanel = false"
            >
              <EduIcon name="close" class="text-[18px]" />
            </button>
          </div>
=======
          <button
            type="button"
            class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
            aria-label="Lipat panel rincian"
            title="Lipat panel kanan"
            @click="showRightPanel = false"
          >
            <EduIcon name="chevron_right" class="text-[18px]" />
          </button>
>>>>>>> 2c38b44 (update baruuuu)
        </div>

        <!-- Baris 3: Metadata Lokasi + Waktu Laporan Resmi vs Waktu Aplikasi -->
        <p
          v-if="activeMode === 'volcano'"
          class="mt-1 text-[11px] leading-snug tabular-nums text-slate-500"
        >
          {{ volcanoMetaLine }}
        </p>
        <p
          v-else-if="activeMode === 'landslide'"
          class="mt-1 text-[11px] leading-snug tabular-nums text-slate-500"
        >
          {{ activeLandslideState.location }}
        </p>
        <p
          v-else
          class="mt-1 text-[11px] leading-snug tabular-nums text-slate-500"
        >
          {{ activeEarthquakeState.nearestCity }}
        </p>

        <div class="mt-2 rounded-lg border border-slate-200/80 bg-slate-50/90 px-2.5 py-1.5 text-[10.5px] leading-snug tabular-nums">
          <p class="font-semibold text-slate-800 whitespace-normal">
            {{ officialReportTimeLabel }}
          </p>
          <p class="mt-0.5 text-[10px] text-slate-500 whitespace-normal">
            {{ appSyncStatusLabel }}
          </p>
        </div>
      </div>

      <!-- ==================== ISI SCROLLABLE SIDEBAR KANAN (4 BLOK RINGKAS) ==================== -->
      <div class="flex-1 space-y-3 overflow-x-hidden overflow-y-auto px-4 py-3 text-xs">
        <!-- Popover Inline Definisi Glosarium (berlaku untuk semua mode) -->
        <div
          v-if="activeGlossaryTerm"
          class="rounded-xl border border-sky-200 bg-sky-50/95 p-3 shadow-xs"
        >
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="text-[10px] font-bold tracking-wider text-sky-700 uppercase">
                Glosarium Kebencanaan
              </span>
              <h3 class="text-xs font-bold text-slate-900">{{ activeGlossaryTerm.title }}</h3>
            </div>
            <button
              type="button"
              class="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-sky-100 hover:text-slate-700"
              aria-label="Tutup definisi"
              @click="activeGlossaryTerm = null"
            >
              <EduIcon name="close" class="text-[15px]" />
            </button>
          </div>
          <p class="mt-1.5 text-[11px] leading-relaxed text-slate-700">
            {{ activeGlossaryTerm.definition }}
          </p>
          <p v-if="activeGlossaryTerm.reference" class="mt-1.5 text-[10px] italic text-slate-500">
            Sumber: {{ activeGlossaryTerm.reference }}
          </p>
        </div>

        <!-- BLOK 2: Kartu Metrik Utama (Ringkas 2-3 Kolom sesuai Bencana) -->
        <div
          v-if="activeMode === 'volcano'"
          class="grid gap-1.5"
          :class="activeVolcanoState.hasVona ? 'grid-cols-2' : 'grid-cols-3'"
        >
          <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
            <p class="text-[10px] text-slate-500">Radius Resmi</p>
            <p class="mt-0.5 whitespace-normal break-words font-bold leading-snug tabular-nums text-slate-900">
              {{ activeVolcanoState.hasExplicitRadius ? `${activeVolcanoState.officialRadiusKm} km` : 'Tidak tercatat' }}
            </p>
          </div>
          <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
            <p class="text-[10px] text-slate-500">Arah Angin</p>
            <p class="mt-0.5 whitespace-normal break-words font-bold leading-snug text-slate-900">
              {{ officialWindDisplay }}
            </p>
          </div>
          <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
            <p class="text-[10px] text-slate-500">Kegempaan</p>
            <p class="mt-0.5 whitespace-normal break-words font-bold leading-snug tabular-nums text-slate-900">
              {{ activeVolcanoState.totalSeismicCount > 0 ? `${activeVolcanoState.totalSeismicCount} kejadian` : 'Nihil' }}
            </p>
          </div>
          <div v-if="activeVolcanoState.hasVona" class="rounded-xl border border-orange-200 bg-orange-50/70 px-2.5 py-2">
            <p class="text-[10px] text-orange-800">VONA</p>
            <p class="mt-0.5 whitespace-normal break-words font-bold leading-snug text-orange-950">
              {{ activeVolcanoState.vonaCode || 'Aktif' }}
            </p>
          </div>
        </div>

        <div v-else-if="activeMode === 'landslide'" class="grid grid-cols-2 gap-1.5">
          <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
            <p class="text-[10px] text-slate-500">Kerentanan</p>
            <p class="mt-0.5 whitespace-normal break-words font-bold leading-snug text-slate-900">{{ activeLandslideState.statusLabel }}</p>
          </div>
          <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
            <p class="text-[10px] text-slate-500">Jenis Laporan</p>
            <p class="mt-0.5 whitespace-normal break-words font-bold leading-snug text-slate-900">{{ activeLandslideState.reportTypeLabel }}</p>
          </div>
        </div>

        <div v-else class="grid grid-cols-3 gap-1.5">
          <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
            <p class="text-[10px] text-slate-500">Magnitudo</p>
            <p class="mt-0.5 whitespace-normal break-words font-bold leading-snug tabular-nums text-slate-900">M {{ activeEarthquakeState.magnitude }}</p>
          </div>
          <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
            <p class="text-[10px] text-slate-500">Kedalaman</p>
            <p class="mt-0.5 whitespace-normal break-words font-bold leading-snug tabular-nums text-slate-900">
              {{ activeEarthquakeState.depthKm }} km · {{ activeEarthquakeState.depthCategory }}
            </p>
          </div>
          <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
            <p class="text-[10px] text-slate-500">Tsunami</p>
            <p class="mt-0.5 whitespace-normal break-words font-bold leading-snug text-slate-900">
              {{ activeEarthquakeState.isTsunami ? 'Berpotensi' : 'Tidak berpotensi' }}
            </p>
          </div>
        </div>

        <!-- BLOK 3: Kartu Visual 3D Saat Ini (100% Baca-Saja Sesuai Data Resmi) -->
        <HazardEvidenceCard
          :rows="evidenceRows"
          :static-note="evidenceStaticNote"
          :highlight-id="highlightEvidenceId"
          @row-action="handleEvidenceRowAction"
        />

        <!-- BLOK 4: Kartu Foto / Peta Resmi (Klik untuk Lightbox) + 1 Tombol Aksi Utama -->
        <button
          v-if="activeRightPhoto"
          type="button"
          class="group relative block w-full cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
          @click="openPhotoLightbox(activeRightPhoto.url, activeRightPhoto.caption)"
        >
          <img
            :src="activeRightPhoto.url"
            :alt="activeRightPhoto.alt"
            referrerpolicy="no-referrer"
            class="aspect-video max-h-44 w-full object-cover transition duration-200 group-hover:scale-[1.02]"
            @error="photoFailed = true"
          />
          <span
            class="absolute right-2 bottom-9 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[10.5px] font-semibold text-white opacity-90 transition group-hover:opacity-100"
          >
            <EduIcon name="zoom_in" class="text-[14px]" />
            <span>Perbesar</span>
          </span>
          <div class="border-t border-slate-200/80 bg-slate-50 px-2.5 py-1.5 whitespace-normal text-[10.5px] leading-snug text-slate-600">
            {{ activeRightPhoto.caption }}
          </div>
        </button>

        <button
          type="button"
          class="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0F6E56] px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0B5542] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
          @click="openRincianDrawer(activeMode === 'volcano' ? 'var' : 'laporan')"
        >
          <EduIcon name="description" class="text-[16px]" />
          <span>{{ fullReportButtonLabel }}</span>
        </button>
      </div>

      <!-- Footer Sticky 2 Baris Utuh (Anti-Terpotong) -->
      <div class="shrink-0 space-y-0.5 border-t border-slate-200/80 bg-slate-50/95 px-4 py-2 text-[10px] leading-snug text-slate-600">
        <p class="whitespace-normal tabular-nums">
          <strong class="text-slate-800">Sumber: MAGMA Indonesia, PVMBG</strong>
          <template v-if="activeMode === 'volcano' && activeVolcanoState.noticeNumber">
            · <span class="font-mono">VAR #{{ activeVolcanoState.noticeNumber }}</span>
          </template>
          · {{ updatedWibLabel }}
          <span v-if="currentCacheMeta.isFallback" class="font-semibold text-amber-800"> (Snapshot Lokal)</span>
        </p>
        <p class="whitespace-normal text-slate-500">
          Aplikasi ini bukan kanal peringatan resmi PVMBG.
        </p>
      </div>
    </aside>

    <!-- Lapisan 4B: Bottom Sheet Mobile (<768px) — Tab Ringkasan | Skenario | Gunung | Rincian -->
    <BottomSheet
      v-if="isMobile"
      v-model="mobileSheetSnap"
      aria-label="Panel informasi simulator 3D mobile"
      bottom-offset="calc(56px + env(safe-area-inset-bottom, 0px))"
      compact-height="112px"
      half-height="44dvh"
      full-height="calc(100dvh - 84px - 56px - env(safe-area-inset-bottom, 0px))"
      z-index-class="z-30"
    >
      <!-- Tab Bar (>=44px touch targets) -->
      <div
        role="tablist"
        aria-label="Bagian informasi simulasi mobile"
        class="grid grid-cols-4 border-b border-slate-200 px-2 shrink-0"
      >
        <button
          v-for="tab in MOBILE_SHEET_TABS"
          :key="`mob-${tab.key}`"
          type="button"
          role="tab"
          :aria-selected="mobileSheetTab === tab.key"
          class="min-h-[44px] cursor-pointer border-b-2 px-1 text-xs transition focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
          :class="
            mobileSheetTab === tab.key
              ? 'border-[#0F6E56] font-bold text-[#0F6E56]'
              : 'border-transparent font-medium text-slate-600'
          "
          @click="setMobileTab(tab.key)"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- Konten Scrollable Bottom Sheet Mobile -->
      <div class="flex-1 overflow-y-auto px-4 py-3 text-xs space-y-3">
        <!-- Popover Glosarium Inline (Mobile) -->
        <div
          v-if="activeGlossaryTerm"
          class="rounded-xl border border-sky-200 bg-sky-50 p-3 shadow-xs"
        >
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="text-[10px] font-bold tracking-wider text-sky-800 uppercase">
                Glosarium Kebencanaan
              </span>
              <h3 class="text-xs font-bold text-slate-900">{{ activeGlossaryTerm.title }}</h3>
            </div>
            <button
              type="button"
              aria-label="Tutup definisi glosarium"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-600 hover:bg-sky-100"
              @click="activeGlossaryTerm = null"
            >
              <EduIcon name="close" class="text-[16px]" />
            </button>
          </div>
          <p class="mt-1 text-[11.5px] leading-relaxed text-slate-700">
            {{ activeGlossaryTerm.definition }}
          </p>
        </div>

<<<<<<< HEAD
          <!-- Bagian Tertulis: Parameter Data API MAGMA yang Disimulasikan -->
          <div class="rounded-xl border border-slate-200/90 bg-white overflow-hidden">
            <div class="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-3 py-2">
              <p class="inline-flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide text-slate-700 uppercase">
                <EduIcon name="data_object" class="text-[15px] text-[#0F6E56]" />
                <span>Parameter Data API MAGMA yang Disimulasikan</span>
              </p>
            </div>

            <dl class="divide-y divide-slate-100 text-[11px]">
              <!-- 1. Tingkat Aktivitas -->
              <div class="px-3 py-2">
                <div class="flex items-baseline justify-between gap-2">
                  <dt class="font-semibold text-slate-500">Tingkat Aktivitas</dt>
                  <dd class="text-right font-bold text-slate-900">
                    {{ activeVolcanoState.statusRaw }}
                  </dd>
                </div>
                <p class="mt-0.5 text-[10px] text-slate-500">
                  → Menentukan skenario visual 3D
                  <template v-if="isManualExploration">
                    <span class="font-semibold text-indigo-700">(sedang diuji manual di L{{ manualOverrideLevel }})</span>
                  </template>
                </p>
                <p class="mt-0.5 truncate font-bold text-slate-800">
                  {{ activeVolcanoState.ashHeightLabel }}
                </p>
              </div>

              <!-- 2. Radius Resmi -->
              <div class="px-3 py-2">
                <div class="flex items-baseline justify-between gap-2">
                  <dt class="font-semibold text-slate-500">Radius Resmi</dt>
                  <dd class="text-right font-bold tabular-nums text-slate-900">
                    {{
                      activeVolcanoState.hasExplicitRadius
                        ? `${activeVolcanoState.officialRadiusKm} km`
                        : 'Sesuai rekomendasi PVMBG'
                    }}
                  </dd>
                </div>
                <p class="mt-0.5 text-[10px] text-slate-500">
                  → Ditampilkan sebagai cincin batas di model 3D
                </p>
              </div>

              <!-- 3. Arah Angin & VONA -->
              <div class="px-3 py-2">
                <div class="flex items-baseline justify-between gap-2">
                  <dt class="font-semibold text-slate-500">Arah Angin &amp; VONA</dt>
                  <dd class="text-right font-bold text-slate-900">
                    {{ activeVolcanoState.windDirectionLabel }} · {{ activeVolcanoState.vonaStatusLabel }}
                  </dd>
                </div>
                <p class="mt-0.5 text-[10px] text-slate-500">
                  → Menentukan arah embusan asap 3D (bukan prediksi jarak abu)
                </p>
              </div>

              <!-- 4. Visual Kawah (VAR) -->
              <div class="px-3 py-2">
                <div class="flex items-center justify-between gap-2">
                  <dt class="font-semibold text-slate-500">Visual Kawah (VAR)</dt>
                  <span class="text-[10px] font-semibold text-slate-700">{{ activeVolcanoState.ashHeightLabel }}</span>
                </div>
                <dd class="mt-1 leading-relaxed text-slate-700">
                  <template v-if="volcanoVisualSegments.length">
                    <template v-for="(seg, idx) in volcanoVisualSegments" :key="`v-${idx}`">
                      <button
                        v-if="seg.termId"
                        type="button"
                        class="inline cursor-pointer rounded bg-sky-50 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2 transition hover:bg-sky-100"
                        @click="openGlossaryPopover(seg.termId)"
                      >
                        {{ seg.text }}
                      </button>
                      <span v-else>{{ seg.text }}</span>
                    </template>
                  </template>
                  <span v-else class="italic text-slate-400">Belum ada catatan visual kawah pada VAR terbaru.</span>
                </dd>
                <p
                  v-if="activeVolcanoState.visualExtra"
                  class="mt-1.5 rounded-lg border border-orange-200/80 bg-orange-50/70 px-2 py-1 text-[10.5px] leading-relaxed text-orange-900"
                >
                  <template v-for="(seg, idx) in volcanoExtraSegments" :key="`ve-${idx}`">
                    <button
                      v-if="seg.termId"
                      type="button"
                      class="inline cursor-pointer rounded bg-white/80 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2"
                      @click="openGlossaryPopover(seg.termId)"
                    >
                      {{ seg.text }}
                    </button>
                    <span v-else>{{ seg.text }}</span>
                  </template>
                </p>
              </div>

              <!-- 5. Kegempaan Tercatat (VAR) -->
              <div class="px-3 py-2">
                <div class="flex items-baseline justify-between gap-2">
                  <dt class="font-semibold text-slate-500">Kegempaan Tercatat (VAR)</dt>
                  <span
                    class="rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold"
                    :class="
                      activeVolcanoState.activePhenomena.seismicPulse
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                    "
                  >
                    {{ activeVolcanoState.activePhenomena.seismicPulse ? 'Seismik Aktif' : 'Seismik Tenang' }}
                  </span>
                </div>
                <dd class="mt-0.5 font-semibold tabular-nums text-slate-800">
                  {{
                    activeVolcanoState.seismicSummaryText ||
                    (volcanoGempaSegments.length ? 'Terekam pada laporan VAR' : 'Belum ada catatan kegempaan')
                  }}
                </dd>
                <p class="mt-0.5 text-[10px] text-slate-500">
                  → Memetakan indikator aktivitas seismik pada simulasi 3D
                </p>
              </div>
            </dl>
          </div>

          <!-- Ringkasan Cuaca & Fenomena Tercatat -->
          <div class="space-y-1.5">
            <p
              v-if="activeVolcanoState.klimatoText || activeVolcanoState.weatherShort"
              class="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600"
            >
              <strong class="text-slate-800">Cuaca &amp; Klimatologi:</strong>
              {{
                activeVolcanoState.klimatoText ||
                [activeVolcanoState.weatherShort, activeVolcanoState.tempShort].filter(Boolean).join(' · ')
              }}
            </p>

            <div class="flex flex-wrap gap-1.5">
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                :class="
                  activeVolcanoState.activePhenomena.pyroclasticFlow
                    ? 'border-orange-300 bg-orange-50 text-orange-800'
                    : 'border-slate-200 bg-slate-50 text-slate-400'
                "
              >
                <EduIcon name="local_fire_department" class="text-[13px]" />
                <span
                  >Awan Panas:
                  {{ activeVolcanoState.activePhenomena.pyroclasticFlow ? 'Aktif' : 'Nihil' }}</span
                >
              </span>
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                :class="
                  activeVolcanoState.activePhenomena.laharFlow
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-slate-50 text-slate-400'
                "
              >
                <EduIcon name="flood" class="text-[13px]" />
                <span
                  >Lahar Hujan:
                  {{ activeVolcanoState.activePhenomena.laharFlow ? 'Waspada' : 'Rendah' }}</span
                >
              </span>
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                :class="
                  activeVolcanoState.activePhenomena.seismicPulse
                    ? 'border-rose-300 bg-rose-50 text-rose-800'
                    : 'border-slate-200 bg-slate-50 text-slate-400'
                "
              >
                <EduIcon name="vital_signs" class="text-[13px]" />
                <span
                  >Seismik:
                  {{ activeVolcanoState.activePhenomena.seismicPulse ? 'Aktif' : 'Tenang' }}</span
                >
              </span>
            </div>
          </div>

          <!-- Pengamatan Visual -->
          <div>
            <div class="flex items-center justify-between">
              <p
                class="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
              >
                <EduIcon name="visibility" class="text-[14px]" />
                <span>Pengamatan Visual</span>
              </p>
              <span class="text-[10px] text-sky-600">Klik istilah bergaris bawah</span>
            </div>
            <p class="mt-1 leading-relaxed text-slate-700">
              <template v-for="(seg, idx) in volcanoVisualSegments" :key="`v-${idx}`">
                <button
                  v-if="seg.termId"
                  type="button"
                  class="inline cursor-pointer rounded bg-sky-50 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2 transition hover:bg-sky-100"
                  @click="openGlossaryPopover(seg.termId)"
                >
                  {{ seg.text }}
                </button>
                <span v-else>{{ seg.text }}</span>
              </template>
            </p>
            <p
              v-if="activeVolcanoState.visualExtra"
              class="mt-1.5 rounded-lg border border-orange-200/80 bg-orange-50/70 px-2.5 py-1.5 text-[11px] leading-relaxed text-orange-900"
            >
              <template v-for="(seg, idx) in volcanoExtraSegments" :key="`ve-${idx}`">
                <button
                  v-if="seg.termId"
                  type="button"
                  class="inline cursor-pointer rounded bg-white/80 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2"
                  @click="openGlossaryPopover(seg.termId)"
                >
                  {{ seg.text }}
                </button>
                <span v-else>{{ seg.text }}</span>
              </template>
            </p>
          </div>

          <!-- Data Kegempaan -->
          <div v-if="volcanoGempaSegments.length">
            <p
              class="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
            >
              <EduIcon name="vital_signs" class="text-[14px]" />
              <span>Data Kegempaan</span>
            </p>
            <ul class="mt-1.5 space-y-1">
              <li
                v-for="(segs, lineIdx) in volcanoGempaSegments"
                :key="`gl-${lineIdx}`"
                class="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700"
              >
                <template v-for="(seg, idx) in segs" :key="`g-${lineIdx}-${idx}`">
                  <button
                    v-if="seg.termId"
                    type="button"
                    class="inline cursor-pointer rounded bg-sky-50 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2 transition hover:bg-sky-100"
                    @click="openGlossaryPopover(seg.termId)"
                  >
                    {{ seg.text }}
                  </button>
                  <span v-else>{{ seg.text }}</span>
                </template>
              </li>
            </ul>
          </div>

          <!-- Rekomendasi -->
          <div v-if="activeVolcanoState.recommendationsList.length">
            <p
              class="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
            >
              <EduIcon name="shield" class="text-[14px]" />
              <span>Rekomendasi Resmi PVMBG</span>
=======
        <!-- TAB 1: RINGKASAN -->
        <template v-if="mobileSheetTab === 'ringkasan'">
          <div class="mb-2.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 text-[10.5px] leading-snug tabular-nums">
            <p class="font-semibold text-slate-800 whitespace-normal">
              {{ officialReportTimeLabel }}
            </p>
            <p class="mt-0.5 text-[10px] text-slate-500 whitespace-normal">
              {{ appSyncStatusLabel }}
>>>>>>> 2c38b44 (update baruuuu)
            </p>
          </div>

          <HazardEvidenceCard
            class="mb-3"
            :rows="evidenceRows"
            :static-note="evidenceStaticNote"
            :highlight-id="highlightEvidenceId"
            @row-action="handleEvidenceRowAction"
          />

          <button
            v-if="activeRightPhoto"
            type="button"
            class="group relative mb-3 block w-full cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left"
            @click="openPhotoLightbox(activeRightPhoto.url, activeRightPhoto.caption)"
          >
            <img
              :src="activeRightPhoto.url"
              :alt="activeRightPhoto.alt"
              referrerpolicy="no-referrer"
              class="aspect-video max-h-40 w-full object-cover"
              @error="photoFailed = true"
            />
<<<<<<< HEAD
          </div>

          <div class="grid grid-cols-3 gap-1.5">
            <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
              <p class="inline-flex items-center gap-1 text-[10px] text-slate-500">
                <EduIcon name="landscape" class="text-[13px] text-amber-600" />
                <span>Lereng</span>
              </p>
              <p class="mt-0.5 truncate font-bold text-slate-800">
                {{ activeLandslideState.slopeLabel }}
              </p>
            </div>
            <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
              <p class="inline-flex items-center gap-1 text-[10px] text-slate-500">
                <EduIcon name="rainy" class="text-[13px] text-sky-500" />
                <span>Pemicu Hujan</span>
              </p>
              <p class="mt-0.5 truncate font-bold text-slate-800">
                {{ activeLandslideState.isRainTriggered ? 'Dominan' : 'Rendah' }}
              </p>
            </div>
            <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
              <p class="inline-flex items-center gap-1 text-[10px] text-slate-500">
                <EduIcon name="warning" class="text-[13px] text-orange-500" />
                <span>ZKGT</span>
              </p>
              <p class="mt-0.5 truncate font-bold text-slate-800">
                {{ activeLandslideState.statusLabel }}
              </p>
            </div>
          </div>

          <div>
            <p
              class="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
            >
              <EduIcon name="visibility" class="text-[14px]" />
              <span>Kondisi Morfologi & Geologi</span>
            </p>
            <p v-if="isLoadingDetail" class="mt-1 text-[11px] italic text-slate-400">
              Memuat detail laporan lengkap...
            </p>
            <p class="mt-1 leading-relaxed text-slate-700">
              <template v-for="(seg, idx) in landslideDescSegments" :key="`ld-${idx}`">
                <button
                  v-if="seg.termId"
                  type="button"
                  class="inline cursor-pointer rounded bg-sky-50 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2"
                  @click="openGlossaryPopover(seg.termId)"
                >
                  {{ seg.text }}
                </button>
                <span v-else>{{ seg.text }}</span>
              </template>
            </p>
          </div>

          <div v-if="activeLandslideState.kerentananText">
            <p
              class="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
            >
              <EduIcon name="crisis_alert" class="text-[14px]" />
              <span>Zona Kerentanan (ZKGT)</span>
            </p>
            <p
              class="mt-1 rounded-lg bg-amber-50/70 px-2.5 py-2 text-[11px] leading-relaxed text-slate-700"
            >
              <template v-for="(seg, idx) in landslideVulnSegments" :key="`lv-${idx}`">
                <button
                  v-if="seg.termId"
                  type="button"
                  class="inline cursor-pointer rounded bg-white/80 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2"
                  @click="openGlossaryPopover(seg.termId)"
                >
                  {{ seg.text }}
                </button>
                <span v-else>{{ seg.text }}</span>
              </template>
            </p>
          </div>

          <div v-if="activeLandslideState.recommendationsList.length">
            <p
              class="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
            >
              <EduIcon name="shield" class="text-[14px]" />
              <span>Rekomendasi Teknis PVMBG</span>
            </p>
            <ul class="mt-1.5 space-y-1.5">
              <li
                v-for="(rec, idx) in activeLandslideState.recommendationsList"
                :key="`lr-${idx}`"
                class="flex gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700"
              >
                <span class="font-bold text-slate-400">{{ idx + 1 }}.</span>
                <span>{{ rec }}</span>
              </li>
            </ul>
          </div>
=======
            <span class="absolute right-2 bottom-8 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[10.5px] font-semibold text-white">
              <EduIcon name="zoom_in" class="text-[14px]" />
              <span>Perbesar</span>
            </span>
            <div class="border-t border-slate-200/80 bg-slate-50 px-2.5 py-1.5 whitespace-normal text-[10.5px] leading-snug text-slate-600">
              {{ activeRightPhoto.caption }}
            </div>
          </button>

          <button
            type="button"
            class="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0F6E56] px-3.5 text-xs font-bold text-white"
            @click="openRincianDrawer(activeMode === 'volcano' ? 'var' : 'laporan')"
          >
            <EduIcon name="description" class="text-[16px]" />
            <span>{{ fullReportButtonLabel }}</span>
          </button>
>>>>>>> 2c38b44 (update baruuuu)
        </template>

        <!-- TAB 2: BAHAYA -->
        <template v-else-if="mobileSheetTab === 'bahaya'">
          <div class="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              v-for="tab in HAZARD_TABS"
              :key="`mob-hz-${tab.key}`"
              type="button"
              class="flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10.5px] font-bold transition"
              :class="
                activeMode === tab.key
                  ? 'bg-white text-[#0F6E56] shadow-xs'
                  : 'text-slate-600'
              "
              @click="switchHazardMode(tab.key)"
            >
              <EduIcon :name="tab.icon" class="text-[17px]" />
              <span class="text-center leading-tight">{{ tab.label }}</span>
            </button>
          </div>
          <p class="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Mode {{ activeMode === 'landslide' ? 'Gerakan Tanah' : activeMode === 'earthquake' ? 'Gempa & Tsunami' : 'Gunung Api' }} mengikuti data laporan resmi terakhir PVMBG secara langsung.
          </p>
        </template>

<<<<<<< HEAD
          <div class="grid grid-cols-3 gap-1.5">
            <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
              <p class="inline-flex items-center gap-1 text-[10px] text-slate-500">
                <EduIcon name="vital_signs" class="text-[13px] text-rose-500" />
                <span>Magnitudo</span>
              </p>
              <p class="mt-0.5 truncate font-bold text-slate-800">
                M {{ activeEarthquakeState.magnitude }}
              </p>
            </div>
            <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
              <p class="inline-flex items-center gap-1 text-[10px] text-slate-500">
                <EduIcon name="south" class="text-[13px] text-sky-600" />
                <span>Kedalaman</span>
              </p>
              <p class="mt-0.5 truncate font-bold text-slate-800">
                {{ activeEarthquakeState.depthKm }} km
              </p>
            </div>
            <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
              <p class="inline-flex items-center gap-1 text-[10px] text-slate-500">
                <EduIcon name="tsunami" class="text-[13px] text-sky-600" />
                <span>Intensitas</span>
              </p>
              <p class="mt-0.5 truncate font-bold text-slate-800">
                {{ activeEarthquakeState.intensityLabel }}
              </p>
            </div>
=======
        <!-- TAB 3: GUNUNG / DAFTAR -->
        <template v-else-if="mobileSheetTab === 'gunung'">
          <div class="relative">
            <EduIcon
              name="search"
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-slate-400"
            />
            <input
              v-model="searchQuery"
              type="text"
              :placeholder="
                activeMode === 'volcano'
                  ? 'Cari nama gunung atau wilayah...'
                  : activeMode === 'landslide'
                    ? 'Cari lokasi gerakan tanah...'
                    : 'Cari lokasi gempa...'
              "
              class="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F6E56] focus:outline-none"
            />
>>>>>>> 2c38b44 (update baruuuu)
          </div>

          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="flt in currentFilters"
              :key="`mob-flt-${flt.key}`"
              type="button"
              class="min-h-[36px] cursor-pointer rounded-full px-3 text-[11px] font-semibold"
              :class="
                activeFilter === flt.key
                  ? 'bg-[#0F6E56] text-white'
                  : 'bg-slate-100 text-slate-700'
              "
              @click="activeFilter = flt.key"
            >
<<<<<<< HEAD
              <EduIcon name="water_damage" class="text-[13px]" />
              <span
                >Likuefaksi / Ambles:
                {{
                  activeEarthquakeState.hasLiquefaction ? 'Berpotensi' : 'Tidak Terindikasi'
                }}</span
              >
            </span>
            <span
              class="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600"
            >
              {{ activeEarthquakeState.latitude.toFixed(2) }},
              {{ activeEarthquakeState.longitude.toFixed(2) }}
            </span>
          </div>

          <div>
            <p
              class="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
            >
              <EduIcon name="visibility" class="text-[14px]" />
              <span>Analisis Geologi Kejadian</span>
            </p>
            <p class="mt-1 leading-relaxed text-slate-700">
              <template v-for="(seg, idx) in earthquakeDescSegments" :key="`ed-${idx}`">
                <button
                  v-if="seg.termId"
                  type="button"
                  class="inline cursor-pointer rounded bg-sky-50 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2"
                  @click="openGlossaryPopover(seg.termId)"
                >
                  {{ seg.text }}
                </button>
                <span v-else>{{ seg.text }}</span>
              </template>
            </p>
          </div>

          <div v-if="activeEarthquakeState.recommendationsList.length">
            <p
              class="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
            >
              <EduIcon name="shield" class="text-[14px]" />
              <span>Rekomendasi Pasca-Gempa PVMBG</span>
            </p>
            <ul class="mt-1.5 space-y-1.5">
              <li
                v-for="(rec, idx) in activeEarthquakeState.recommendationsList"
                :key="`er-${idx}`"
                class="flex gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700"
              >
                <span class="font-bold text-slate-400">{{ idx + 1 }}.</span>
                <span>{{ rec }}</span>
              </li>
            </ul>
=======
              {{ flt.label }}
            </button>
          </div>

          <div v-if="activeMode === 'volcano'" class="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            <button
              v-for="{ state } in filteredVolcanoes"
              :key="`mob-v-${state.code}`"
              type="button"
              class="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left"
              :class="activeVolcanoState.code === state.code ? 'bg-[#EAF4F1]/75' : ''"
              @click="selectVolcano(state.code)"
            >
              <div class="min-w-0">
                <div class="whitespace-normal text-xs font-bold leading-snug text-slate-900">{{ state.name }}</div>
                <div class="whitespace-normal text-[11px] leading-snug text-slate-500">
                  {{ dedupVolcanoListRegion(state) }}
                </div>
              </div>
              <span class="shrink-0 font-mono text-xs font-extrabold" :class="getLevelRomanColor(state.statusLevel)">
                {{ state.romanLevel }}
              </span>
            </button>
          </div>

          <div v-else-if="activeMode === 'landslide'" class="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            <button
              v-for="{ id, state } in filteredLandslides"
              :key="`mob-ls-${id}`"
              type="button"
              class="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left"
              :class="activeLandslideState.id === id ? 'bg-[#EAF4F1]/75' : ''"
              @click="selectLandslide(id); mobileSheetTab = 'ringkasan'"
            >
              <div class="min-w-0">
                <div class="whitespace-normal text-xs font-bold leading-snug text-slate-900">{{ state.shortTitle }}</div>
                <div class="whitespace-normal text-[11px] leading-snug text-slate-500">{{ state.location }}</div>
              </div>
              <span class="shrink-0 text-[11px] font-bold text-amber-800">{{ state.statusLabel }}</span>
            </button>
          </div>

          <div v-else class="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            <button
              v-for="{ id, state } in filteredEarthquakes"
              :key="`mob-eq-${id}`"
              type="button"
              class="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left"
              :class="activeEarthquakeState.id === id ? 'bg-[#EAF4F1]/75' : ''"
              @click="selectEarthquake(id); mobileSheetTab = 'ringkasan'"
            >
              <div class="min-w-0">
                <div class="whitespace-normal text-xs font-bold leading-snug text-slate-900">{{ state.location }}</div>
                <div class="whitespace-normal text-[11px] leading-snug text-slate-500">{{ state.datetimeLabel }}</div>
              </div>
              <span class="shrink-0 font-mono text-xs font-bold text-rose-700">M {{ state.magnitude }}</span>
            </button>
          </div>
        </template>

        <!-- TAB 4: RINCIAN (Membuka Laporan Resmi Lengkap di RincianDrawer) -->
        <template v-else>
          <div class="space-y-2.5">
            <button
              type="button"
              class="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-left text-xs font-bold text-slate-900"
              @click="openRincianDrawer(activeMode === 'volcano' ? 'var' : 'laporan')"
            >
              <span class="inline-flex items-center gap-2">
                <EduIcon name="description" class="text-[18px] text-[#0F6E56]" />
                <span>{{ fullReportButtonLabel }}</span>
              </span>
              <EduIcon name="chevron_right" class="text-[18px] text-slate-400" />
            </button>
>>>>>>> 2c38b44 (update baruuuu)
          </div>
        </template>
      </div>

      <!-- Footer Atribusi Wajib (Mobile Safe-Area, 2 Baris Anti-Terpotong) -->
      <div class="shrink-0 space-y-0.5 border-t border-slate-200 bg-slate-50 px-3.5 py-2 text-[10px] leading-snug text-slate-600">
        <p class="whitespace-normal tabular-nums">
          <strong class="text-slate-800">Sumber: MAGMA Indonesia, PVMBG</strong>
          <template v-if="activeMode === 'volcano' && activeVolcanoState.noticeNumber">
            · <span class="font-mono">VAR #{{ activeVolcanoState.noticeNumber }}</span>
          </template>
          · {{ updatedWibLabel }}
        </p>
        <p class="whitespace-normal text-slate-500">
          Aplikasi ini bukan kanal peringatan resmi PVMBG.
        </p>
      </div>
    </BottomSheet>

    <!-- Lapisan 4C: Panel Laporan Resmi Lengkap (?rincian=laporan|var) -->
    <RincianDrawer
      :open="isRincianOpen"
      :mode="activeMode"
      :volcano-state="activeVolcanoState"
      :landslide-state="activeLandslideState"
      :earthquake-state="activeEarthquakeState"
      :updated-wib-label="updatedWibLabel"
      :is-fallback-data="Boolean(currentCacheMeta.isFallback)"
      @close="closeRincianDrawer"
      @open-photo="({ url, caption }) => openPhotoLightbox(url, caption)"
    />

    <!-- Lapisan 5: Modal "Tentang simulasi ini" (Khusus Modal, dibuka dari ikon i atau pill Ilustrasi 3D) -->
    <SimulationDisclaimerModal
      :open="showAboutModal"
      :notice-number="activeMode === 'volcano' ? activeVolcanoState.noticeNumber : ''"
      :report-date="
        activeMode === 'volcano'
          ? activeVolcanoState.reportDate
          : activeMode === 'landslide'
            ? activeLandslideState.datetimeLabel
            : activeEarthquakeState.datetimeLabel
      "
      :updated-wib-label="updatedWibLabel"
      @close="closeAboutModal"
    />

    <!-- Lapisan 6: Modal Lightbox Foto / Peta Resmi Layar Penuh -->
    <div
      v-if="photoLightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Tampilan penuh foto atau peta resmi"
      class="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      @click.self="closePhotoLightbox"
    >
      <div class="relative flex max-h-[92vh] max-w-[92vw] flex-col items-center gap-2.5">
        <button
          type="button"
          aria-label="Tutup tampilan foto penuh"
          title="Tutup (Esc)"
          class="absolute -top-2 -right-2 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-slate-800 shadow-lg transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F6E56]"
          @click="closePhotoLightbox"
        >
          <EduIcon name="close" class="text-[20px]" />
        </button>
        <img
          :src="photoLightbox.url"
          :alt="photoLightbox.caption || 'Foto resmi PVMBG'"
          referrerpolicy="no-referrer"
          class="max-h-[85vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
        />
        <p class="text-center text-xs font-medium text-white/95">
          {{ photoLightbox.caption }} · <span class="text-white/75">Sumber: MAGMA Indonesia, PVMBG</span>
        </p>
      </div>
    </div>
  </section>
</template>
