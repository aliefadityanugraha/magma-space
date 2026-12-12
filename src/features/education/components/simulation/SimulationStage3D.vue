<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import gsap from 'gsap'
import * as THREE from 'three'
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import glossaryData from '../../data/glossaryTerms.json'
import EduIcon from '../EduIcon.vue'
import {
  formatRelativeAge,
  getDomainCooldownMs,
  loadHazardSimulationData,
  loadLandslideDetail,
} from '../../services/magmaSimulationCache'
import { buildGeologyDiorama } from '../../three/buildGeologyDiorama'
import {
  DEFAULT_OVERVIEW_CAMERA,
  HAZARD_MODE_CAMERAS,
  adjustForMobileViewport,
  flyToTarget,
  killCameraTweens,
  resetCamera,
} from '../../three/cameraDirector'
import { createSceneManager, updateOcclusion } from '../../three/createSceneManager'
import {
  MULTI_HAZARD_GLOSSARY_MATCHERS,
  mapVarReportTo3DState,
} from '../../three/mappers/volcanoVarMapper'
import { mapLandslideTo3DState } from '../../three/mappers/landslideMapper'
import { mapEarthquakeTo3DState } from '../../three/mappers/earthquakeMapper'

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

const containerRef = ref(null)
const isWebGLReady = ref(true)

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
const searchQuery = ref('')
const activeFilter = ref('all')

// Data 3 domain & metadata cache masing-masing
const domainLists = ref({
  volcano: [],
  landslide: [],
  earthquake: [],
})
const domainCacheMeta = ref({
  volcano: { timestamp: Date.now(), source: 'Mode Simulasi / Cache Lokal' },
  landslide: { timestamp: Date.now(), source: 'Mode Simulasi / Cache Lokal' },
  earthquake: { timestamp: Date.now(), source: 'Mode Simulasi / Cache Lokal' },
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
  const found =
    list.find((e) => e.state.code === selectedIds.value.volcano) ||
    list.find((e) => e.state.code === 'SMR') ||
    list[0]
  return found.state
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

const currentCacheMeta = computed(
  () => domainCacheMeta.value[activeMode.value] || { timestamp: Date.now(), source: 'Cache Lokal' },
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
        normal: { x: 0.7, y: 0.5, z: 0.5 },
        camPos: { x: 8.0, y: 6.4, z: 14.5 },
        targetPos: { x: 4.8, y: 2.0, z: 1.1 },
      },
      {
        id: 'ls-foot',
        title: state.vulnerabilityLabel,
        pinPos: { x: 5.8, y: 1.75, z: 2.4 },
        normal: { x: 0.7, y: 0.5, z: 0.5 },
        camPos: { x: 7.8, y: 5.8, z: 15.2 },
        targetPos: { x: 5.0, y: 1.2, z: 2.0 },
      },
    ]
  }

  if (mode === 'earthquake') {
    const pins = [
      {
        id: 'eq-hypo',
        title: `Hiposenter M ${state.magnitude} • ${state.depthKm} km`,
        pinPos: { x: 8.2, y: -1.8, z: 8.2 },
        normal: { x: 0, y: 0, z: 1 },
        camPos: { x: 8.6, y: -0.4, z: 16.5 },
        targetPos: { x: 8.2, y: -2.2, z: 7.8 },
      },
      {
        id: 'eq-coast',
        title: state.tsunamiStatusLabel,
        // Geser 1.2 unit lebih ke dalam pantai agar label tidak menabrak tepi kanan layar HP
        pinPos: { x: 8.2, y: 2.2, z: 1.8 },
        normal: { x: 0.7, y: 0.5, z: 0.5 },
        camPos: { x: 16.0, y: 6.2, z: 9.8 },
        targetPos: { x: 8.4, y: 0.8, z: 1.6 },
      },
    ]
    if (state.hasLiquefaction) {
      pins.push({
        id: 'eq-liq',
        title: 'Potensi Likuefaksi & Zona Ambles',
        pinPos: { x: -8.4, y: 1.6, z: 3.4 },
        normal: { x: -0.7, y: 0.5, z: 0.5 },
        camPos: { x: -13.5, y: 6.4, z: 11.4 },
        targetPos: { x: -8.4, y: 0.4, z: 3.4 },
      })
    }
    return pins
  }

  // Default: volcano
  const pins = [
    {
      id: 'plume',
      title: `Asap Kawah: ${state.ashHeightLabel}`,
      pinPos: { x: 1.5, y: 8.6 + Math.min(2.2, state.plumeHeight * 1.1), z: -0.4 },
      normal: { x: 0.2, y: 0.9, z: 0.35 },
      camPos: { x: 6.2, y: 12.6, z: 8.8 },
      targetPos: { x: 0.8, y: 8.8, z: -0.6 },
    },
    {
      id: 'radius',
      title: `Zona Bahaya Radius ${state.dangerRadiusKm} km`,
      pinPos: { x: 3.4, y: 2.8, z: 1.4 },
      normal: { x: 0.6, y: 0.6, z: 0.5 },
      camPos: { x: 9.2, y: 9.6, z: 10.2 },
      targetPos: { x: 1.2, y: 2.2, z: 0.4 },
    },
  ]

  if (state.activePhenomena?.pyroclasticFlow) {
    pins.push({
      id: 'pyro',
      title: 'Awan Panas / Guguran Lava Aktif',
      pinPos: { x: -3.3, y: 3.3, z: 2.0 },
      normal: { x: -0.7, y: 0.5, z: 0.5 },
      camPos: { x: -8.6, y: 7.2, z: 9.2 },
      targetPos: { x: -3.2, y: 2.6, z: 1.9 },
    })
  }
  if (state.activePhenomena?.laharFlow) {
    pins.push({
      id: 'lahar',
      title: 'Potensi Aliran Lahar Hujan',
      pinPos: { x: -5.9, y: 1.2, z: 4.9 },
      normal: { x: -0.6, y: 0.6, z: 0.5 },
      camPos: { x: -10.8, y: 5.4, z: 11.2 },
      targetPos: { x: -5.8, y: 0.6, z: 4.8 },
    })
  }
  if (state.activePhenomena?.seismicPulse) {
    pins.push({
      id: 'seismic',
      title: 'Aktivitas Kegempaan / Tremor',
      pinPos: { x: 0, y: 2.3, z: 6.2 },
      normal: { x: 0, y: 0, z: 1 },
      camPos: { x: 1.4, y: 2.4, z: 14.5 },
      targetPos: { x: 0, y: 1.1, z: 6.5 },
    })
  }
  return pins
}

// ===== Panel & Mode Actions =====
function openLeftPanel() {
  isPanelsHidden.value = false
  if (isCompactViewport()) showRightPanel.value = false
}

function minimizeLeftPanel() {
  isPanelsHidden.value = true
}

function toggleRightPanelCompact() {
  if (showRightPanel.value && !isSheetCollapsed.value) {
    showRightPanel.value = false
  } else {
    showRightPanel.value = true
    isSheetCollapsed.value = false
    if (isCompactViewport()) isPanelsHidden.value = true
  }
}

async function switchHazardMode(mode) {
  if (activeMode.value === mode) return
  activeMode.value = mode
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
  selectedIds.value.volcano = code
  activePinId.value = null
  activeGlossaryTerm.value = null
  showRightPanel.value = true
  isSheetCollapsed.value = false
  if (isCompactViewport()) isPanelsHidden.value = true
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

async function hydrateDomain(domain, forceRefresh = false) {
  if (isSyncing.value) return
  isSyncing.value = true
  try {
    const res = await loadHazardSimulationData(domain, { forceRefresh })
    domainLists.value[domain] = res?.data || []
    domainCacheMeta.value[domain] = {
      timestamp: res?.timestamp || Date.now(),
      source: res?.source || 'Mode Simulasi / Cache Lokal',
    }
    cooldownMs.value = res?.cooldownRemainingMs || getDomainCooldownMs(domain)

    if (!selectedIds.value[domain] && domainLists.value[domain].length) {
      if (domain === 'volcano') {
        const hasSmr = domainLists.value.volcano.some(
          (v) => (v?.gunung_api?.code || v?.gunung_api?.kode) === 'SMR',
        )
        selectedIds.value.volcano = hasSmr
          ? 'SMR'
          : domainLists.value.volcano[0]?.gunung_api?.code || ''
      } else {
        selectedIds.value[domain] = String(domainLists.value[domain][0]?.id || '')
      }
    }
  } finally {
    isSyncing.value = false
  }
}

// ===== Three.js Scene & GSAP Integration =====
let sceneManager = null
let diorama = null
let pinEntries = []
let occlusionFrame = 0
let tickTimerId = 0

const animatedVolcanoParams = {
  magmaGlow: 1.5,
  plumeHeight: 0.8,
  plumeOpacity: 0.7,
  dangerRadiusKm: 3,
  windAngleRad: 0,
}

function clearDynamicPins() {
  for (const entry of pinEntries) {
    entry.button.removeEventListener('click', entry.onClick)
    diorama?.group.remove(entry.object)
    entry.wrapper.remove()
  }
  pinEntries = []
}

function rebuildDynamicPins(mode, state) {
  if (!diorama) return
  clearDynamicPins()

  const pins = buildPinsForMode(mode, state)
  const dotColor = state.dotClass || 'bg-sky-500'

  for (const pin of pins) {
    const wrapper = document.createElement('div')
    wrapper.style.pointerEvents = 'none'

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
    label.textContent = pin.title

    button.appendChild(dot)
    button.appendChild(label)
    wrapper.appendChild(button)

    const onClick = (e) => {
      e.stopPropagation()
      activePinId.value = pin.id
      showRightPanel.value = true
      if (isCompactViewport()) isPanelsHidden.value = true
      if (sceneManager) {
        flyToTarget(sceneManager.camera, sceneManager.controls, pin.camPos, pin.targetPos, {
          resumeAutoRotate: false,
        })
      }
    }
    button.addEventListener('click', onClick)

    const obj = new CSS2DObject(wrapper)
    obj.position.set(pin.pinPos.x, pin.pinPos.y, pin.pinPos.z)
    obj.userData = { id: pin.id }
    diorama.group.add(obj)

    pinEntries.push({
      id: pin.id,
      object: obj,
      wrapper,
      button,
      normal: new THREE.Vector3(pin.normal.x, pin.normal.y, pin.normal.z).normalize(),
      onClick,
    })
  }
}

function pushVolcanoStateToDiorama(baseState) {
  if (!diorama || !baseState) return
  diorama.applyHazardState('volcano', {
    ...baseState,
    magmaGlowIntensity: animatedVolcanoParams.magmaGlow,
    ashColumnHeight: animatedVolcanoParams.plumeHeight,
    ashDensity: animatedVolcanoParams.plumeOpacity,
    dangerRadiusKm: animatedVolcanoParams.dangerRadiusKm,
    windDirectionAngle: animatedVolcanoParams.windAngleRad,
  })
  if (sceneManager?.lights) {
    const g = animatedVolcanoParams.magmaGlow
    if (sceneManager.lights.craterLight) sceneManager.lights.craterLight.intensity = 10 * g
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
  if (!sceneManager) return
  const preset = HAZARD_MODE_CAMERAS[mode] || DEFAULT_OVERVIEW_CAMERA
  flyToTarget(sceneManager.camera, sceneManager.controls, preset.camPos, preset.targetPos, {
    resumeAutoRotate: mode === 'volcano',
  })
}

function handleResetCamera() {
  activePinId.value = null
  if (!sceneManager) return
  resetCamera(sceneManager.camera, sceneManager.controls, { resumeAutoRotate: true })
}

function handleKeydown(e) {
  if (e.key === 'Escape') {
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

onMounted(async () => {
  await hydrateDomain(activeMode.value, false)

  tickTimerId = window.setInterval(() => {
    nowTick.value = Date.now()
    cooldownMs.value = getDomainCooldownMs(activeMode.value)
  }, 15000)

  if (!containerRef.value) return
  try {
    sceneManager = createSceneManager(containerRef.value)
    diorama = buildGeologyDiorama()
    sceneManager.scene.add(diorama.group)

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

    applyActiveModeToDiorama(true)

    sceneManager.start((_delta, elapsed) => {
      diorama?.update(elapsed, null)
      occlusionFrame++
      if (occlusionFrame % 3 === 0) {
        updateOcclusion(sceneManager.camera, diorama.terrainMesh, pinEntries, activePinId.value)
      }
    })
  } catch (err) {
    console.error('[SimulationStage3D] WebGL gagal diinisialisasi:', err)
    isWebGLReady.value = false
  }

  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  if (tickTimerId) window.clearInterval(tickTimerId)
  window.removeEventListener('keydown', handleKeydown)
  gsap.killTweensOf(animatedVolcanoParams)
  clearDynamicPins()
  if (sceneManager) {
    killCameraTweens(sceneManager.camera, sceneManager.controls)
  }
  diorama?.dispose()
  sceneManager?.dispose()
  diorama = null
  sceneManager = null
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
    >
      <div
        class="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/92 px-2 py-1.5 shadow-lg backdrop-blur-md"
      >
        <button
          type="button"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
          title="Reset Kamera (Esc)"
          @click="handleResetCamera"
        >
          <EduIcon name="center_focus_strong" class="text-[16px]" />
          <span>Reset Kamera</span>
        </button>
      </div>
    </div>

    <!-- Lapisan 2C (Mobile < md): 2 Baris Kontrol Ramping (Baris 1: 3-Segment Switcher | Baris 2: Daftar + Reset + Laporan) -->
    <div class="pointer-events-none absolute inset-x-3 top-2.5 z-30 space-y-2 md:hidden">
      <!-- Baris 1: 3-Segment Hazard Switcher -->
      <div
        class="pointer-events-auto grid w-full grid-cols-3 gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-md backdrop-blur-md"
        role="tablist"
        aria-label="Pilih Domain Bahaya Mobile"
      >
        <button
          v-for="tab in HAZARD_TABS"
          :key="`mob-${tab.key}`"
          type="button"
          role="tab"
          :aria-selected="activeMode === tab.key"
          class="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold transition"
          :class="
            activeMode === tab.key
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          "
          @click="switchHazardMode(tab.key)"
        >
          <EduIcon :name="tab.icon" class="text-[15px]" />
          <span>{{ tab.shortLabel }}</span>
        </button>
      </div>

      <!-- Baris 2: Daftar (kiri) + Reset & Laporan (kanan) -->
      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          class="pointer-events-auto inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 px-2.5 text-xs font-bold text-slate-800 shadow-md backdrop-blur-md active:scale-95"
          @click="openLeftPanel"
        >
          <EduIcon name="list_alt" class="text-[15px] text-emerald-700" />
          <span>Daftar</span>
        </button>

        <div
          class="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-slate-200/90 bg-white/95 p-0.5 shadow-md backdrop-blur-md"
        >
          <button
            type="button"
            class="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            @click="handleResetCamera"
          >
            <EduIcon name="center_focus_strong" class="text-[14px]" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            class="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition"
            :class="
              showRightPanel && !isSheetCollapsed
                ? 'bg-sky-100 text-sky-800'
                : 'text-slate-700 hover:bg-slate-100'
            "
            @click="toggleRightPanelCompact"
          >
            <EduIcon name="description" class="text-[14px]" />
            <span>Laporan</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Backdrop Mobile Drawer (< md) -->
    <div
      v-if="!isPanelsHidden"
      class="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] transition-opacity md:hidden"
      aria-hidden="true"
      @click="minimizeLeftPanel"
    />

    <!-- Lapisan 3: Sidebar Kiri (Mobile: Slide-Over Drawer | Desktop: Minimize ke Kiri Atas) -->
    <aside
      class="fixed inset-y-0 left-0 z-50 flex w-[85vw] max-w-xs flex-col overflow-hidden bg-white shadow-2xl transition-all duration-300 ease-out md:absolute md:top-4 md:bottom-4 md:left-4 md:z-20 md:w-76 md:max-w-none md:origin-top-left md:rounded-2xl md:border md:border-slate-200/90 md:bg-white/92 md:shadow-xl md:backdrop-blur-md xl:w-84"
      :class="
        isPanelsHidden
          ? 'pointer-events-none -translate-x-full opacity-0 md:translate-x-0 md:scale-[0.2]'
          : 'pointer-events-auto translate-x-0 opacity-100 md:scale-100'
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
              <h1 class="text-sm font-bold tracking-tight text-slate-900">
                Simulator Multi-Bahaya
              </h1>
              <p class="text-[10px] text-slate-500">MAGMA Open API v2 • PVMBG</p>
            </div>
          </div>

          <button
            type="button"
            title="Sembunyikan panel"
            aria-label="Minimize panel kiri"
            class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            @click="minimizeLeftPanel"
          >
            <EduIcon name="visibility_off" class="text-[15px]" />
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
            <span class="truncate">{{ tab.label }}</span>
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
        <!-- Mode 1: Daftar Gunung Api -->
        <template v-if="activeMode === 'volcano'">
          <button
            v-for="{ state } in filteredVolcanoes"
            :key="state.code"
            type="button"
            class="flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition"
            :class="
              activeVolcanoState.code === state.code
                ? 'border-sky-400 bg-sky-50/90 shadow-xs'
                : 'border-transparent bg-slate-50/80 hover:border-slate-200 hover:bg-white'
            "
            @click="selectVolcano(state.code)"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="h-2 w-2 shrink-0 rounded-full" :class="state.dotClass" />
                <span class="truncate text-xs font-bold text-slate-900">{{ state.name }}</span>
              </div>
              <p class="mt-0.5 truncate pl-3.5 text-[11px] text-slate-500">
                {{ state.location }} • {{ state.elevationMeters }} mdpl
              </p>
            </div>
            <span
              class="shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold"
              :class="state.badgeClass"
            >
              {{ state.statusLabel }}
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
                <span class="truncate text-xs font-bold text-slate-900">{{
                  state.shortTitle
                }}</span>
              </div>
              <p class="mt-0.5 truncate pl-3.5 text-[10px] text-slate-500">
                {{ state.location }}
              </p>
              <p class="mt-0.5 truncate pl-3.5 text-[10px] text-slate-400">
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
                <span class="truncate text-xs font-bold text-slate-900">{{ state.location }}</span>
              </div>
              <p class="mt-0.5 truncate pl-3.5 text-[10px] text-slate-500">
                Kedalaman {{ state.depthKm }} km ({{ state.depthCategory }})
              </p>
              <p class="mt-0.5 truncate pl-3.5 text-[10px] text-slate-400">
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
              <p class="truncate text-[10px] font-semibold text-slate-700">
                {{ currentCacheMeta.source }}
              </p>
              <p class="truncate text-[10px] text-slate-500">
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
        <div class="flex items-start justify-between gap-2">
          <!-- Header Mode 1: Gunung Api -->
          <div v-if="activeMode === 'volcano'" class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                :class="activeVolcanoState.badgeClass"
              >
                <span class="h-1.5 w-1.5 rounded-full" :class="activeVolcanoState.dotClass" />
                {{ activeVolcanoState.statusRaw }}
              </span>
              <span class="text-[11px] font-medium text-slate-500">
                {{ activeVolcanoState.elevationMeters }} mdpl
              </span>
            </div>
            <h2 class="mt-1 truncate text-base font-bold text-slate-900">
              Gunung {{ activeVolcanoState.name }}
            </h2>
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
              {{ activeLandslideState.title }}
            </h2>
          </div>

          <!-- Header Mode 3: Gempa & Tsunami -->
          <div v-else class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                :class="activeEarthquakeState.badgeClass"
              >
                <span class="h-1.5 w-1.5 rounded-full" :class="activeEarthquakeState.dotClass" />
                M {{ activeEarthquakeState.magnitude }}
              </span>
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                :class="
                  activeEarthquakeState.isTsunami
                    ? 'border-red-300 bg-red-50 text-red-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                "
              >
                {{ activeEarthquakeState.tsunamiStatusLabel }}
              </span>
            </div>
            <h2 class="mt-1.5 line-clamp-2 text-sm font-bold leading-snug text-slate-900">
              {{ activeEarthquakeState.title }}
            </h2>
          </div>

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
        </div>

        <!-- Sub-info waktu & sumber -->
        <p
          v-if="activeMode === 'volcano'"
          class="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px] leading-snug text-slate-600"
        >
          <strong class="text-slate-800">Laporan VAR PVMBG</strong> • Notice
          <span class="font-mono">{{ activeVolcanoState.noticeNumber }}</span> •
          {{ activeVolcanoState.reportDate }} ({{ activeVolcanoState.reportPeriod }})
        </p>
        <p
          v-else-if="activeMode === 'landslide'"
          class="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px] leading-snug text-slate-600"
        >
          <strong class="text-slate-800">{{ activeLandslideState.location }}</strong> •
          {{ activeLandslideState.datetimeLabel }}
        </p>
        <p
          v-else
          class="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px] leading-snug text-slate-600"
        >
          <strong class="text-slate-800">{{ activeEarthquakeState.nearestCity }}</strong> •
          {{ activeEarthquakeState.datetimeLabel }}
        </p>
      </div>

      <!-- ==================== ISI SCROLLABLE SIDEBAR KANAN ==================== -->
      <div class="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5 text-xs">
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

        <!-- ==================== KONTEN MODE 1: GUNUNG API ==================== -->
        <template v-if="activeMode === 'volcano'">
          <div
            v-if="activeVolcanoState.photoUrl && !photoFailed"
            class="overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
          >
            <a
              :href="activeVolcanoState.photoUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="group relative block"
              title="Buka foto pengamatan ukuran penuh"
            >
              <img
                :src="activeVolcanoState.photoUrl"
                :alt="`Foto pengamatan visual Gunung ${activeVolcanoState.name}`"
                loading="lazy"
                class="h-40 w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                @error="photoFailed = true"
              />
              <span
                class="absolute right-2 bottom-2 rounded-md bg-slate-900/75 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs"
              >
                Visual PVMBG • {{ activeVolcanoState.reportDate }}
              </span>
            </a>
          </div>

          <!-- Parameter Visual 3D Gunung Api -->
          <div>
            <p class="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              Parameter Visual 3D Disimulasikan
            </p>
            <div class="mt-1.5 grid grid-cols-3 gap-1.5">
              <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
                <p class="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <EduIcon name="cloud" class="text-[13px] text-slate-400" />
                  <span>Tinggi Asap</span>
                </p>
                <p class="mt-0.5 truncate font-bold text-slate-800">
                  {{ activeVolcanoState.ashHeightLabel }}
                </p>
              </div>
              <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
                <p class="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <EduIcon name="explore" class="text-[13px] text-sky-500" />
                  <span>Arah Angin</span>
                </p>
                <p class="mt-0.5 truncate font-bold text-slate-800">
                  {{ activeVolcanoState.windDirectionLabel }}
                </p>
              </div>
              <div class="rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-2">
                <p class="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <EduIcon name="crisis_alert" class="text-[13px] text-orange-500" />
                  <span>Radius KRB</span>
                </p>
                <p class="mt-0.5 truncate font-bold text-slate-800">
                  {{ activeVolcanoState.dangerRadiusKm }} km
                </p>
              </div>
            </div>

            <div class="mt-2 flex flex-wrap gap-1.5">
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
              <span>Rekomendasi Keselamatan PVMBG</span>
            </p>
            <ul class="mt-1.5 space-y-1.5">
              <li
                v-for="(rec, idx) in activeVolcanoState.recommendationsList"
                :key="`vr-${idx}`"
                class="flex gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700"
              >
                <span class="font-bold text-slate-400">{{ idx + 1 }}.</span>
                <span>{{ rec }}</span>
              </li>
            </ul>
          </div>
        </template>

        <!-- ==================== KONTEN MODE 2: GERAKAN TANAH ==================== -->
        <template v-else-if="activeMode === 'landslide'">
          <div
            v-if="activeLandslideState.thumbnailUrl && !photoFailed"
            class="overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
          >
            <img
              :src="activeLandslideState.thumbnailUrl"
              :alt="activeLandslideState.title"
              loading="lazy"
              class="h-40 w-full object-cover"
              @error="photoFailed = true"
            />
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
        </template>

        <!-- ==================== KONTEN MODE 3: GEMPA & TSUNAMI ==================== -->
        <template v-else>
          <div
            v-if="activeEarthquakeState.thumbnailUrl && !photoFailed"
            class="overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
          >
            <img
              :src="activeEarthquakeState.thumbnailUrl"
              :alt="activeEarthquakeState.title"
              loading="lazy"
              class="h-40 w-full object-cover"
              @error="photoFailed = true"
            />
          </div>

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
          </div>

          <div class="flex flex-wrap gap-1.5">
            <span
              class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
              :class="
                activeEarthquakeState.hasLiquefaction
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-slate-50 text-slate-400'
              "
            >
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
          </div>
        </template>
      </div>
    </aside>
  </section>
</template>
