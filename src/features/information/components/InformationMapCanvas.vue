<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useInformationStore } from '../store/useInformationStore'
import { WMS_PUBLIC_URL, WMS_LAYERS, WMS_LAYER_LABELS, getWmsLegendUrl } from '@/shared/api'
import {
  toRad,
  destPoint,
  arahLabel,
  fmtNum,
  areaGeo,
  levelMeta,
  parseSeismicEntries,
} from '../utils/geoHelpers'
import {
  buildVolcanoMarkerIcon,
  buildClusterMarkerIcon,
  buildQuakeMarkerIcon,
  buildLandslideMarkerIcon,
  getVolcanoPinSize,
  getQuakeMarkerTier,
  buildLegendVolcanoBadge,
  buildLegendQuakeBadge,
  buildLegendLandslideBadge,
  buildLegendClusterBadge,
} from '../utils/mapMarkerIcons'

const LEGEND_SYMBOLS = {
  v4: buildLegendVolcanoBadge(4),
  v3: buildLegendVolcanoBadge(3),
  v2: buildLegendVolcanoBadge(2),
  v1: buildLegendVolcanoBadge(1),
  cluster: buildLegendClusterBadge(),
  landslide: buildLegendLandslideBadge(),
  qMinor: buildLegendQuakeBadge('minor'),
  qModerate: buildLegendQuakeBadge('moderate'),
  qMajor: buildLegendQuakeBadge('major'),
}

const BASE_PAN_BOUNDS = {
  south: -16.5,
  west: 86.0,
  north: 12.5,
  east: 150.0,
}
const INDONESIA_FIT_BOUNDS = [
  [-11.0, 95.0],
  [6.0, 141.0],
]
const WMS_INDONESIA_BOUNDS = [
  [-11.5, 94.5],
  [6.5, 141.5],
]

const emit = defineEmits(['bounds-change', 'scale-change'])
const store = useInformationStore()

const mapEl = ref(null)
let map = null
let svgRenderer = null
let currentTileLayer = null
let areaFocusLayer = null
let areaFocusZoneCircle = null
let areaPinMarker = null
let areaDistMarker = null
let areaRadiusLabelMarker = null
let areaFocusMeta = null
let resizeObserver = null
let resizeDebounceTimer = null
let pendingResizeInvalidate = false
let isCameraTransitioning = false
let cameraSettleTimer = null
let cameraNavSeq = 0
let pendingAreaFocusDraw = null
const eventMarkers = {}

const layerGroups = {
  volcano: L.layerGroup(),
  radius: L.layerGroup(),
  var: L.layerGroup(),
  vona: L.layerGroup(),
  landslide: L.layerGroup(),
  quake: L.layerGroup(),
}

const LAYER_TOAST_DURATION_MS = 6000
const MAX_VISIBLE_TOASTS = 4

const wmsLoadingCount = ref(0)
const currentZoom = ref(5)
const layerToasts = ref([])
let layerToastSeq = 0
const layerPopoverTab = ref('layers') // 'layers' | 'legend'
const wmsLegendErrors = ref({})

const VOLCANO_LAYER_ITEMS = [
  { key: 'volcano', label: 'Gunung Api', dotClass: 'bg-[#FEBC2C]' },
  {
    key: 'radius',
    label: 'Radius Resmi',
    dotClass: 'border-2 border-dashed border-lvl3 bg-lvl3/15',
  },
  { key: 'krb', label: 'KRB Gunung', dotClass: 'bg-lvl4' },
  { key: 'var', label: 'Kegempaan VAR', dotClass: 'bg-[#FEBC2C]' },
  { key: 'vona', label: 'VONA & Angin', dotClass: 'bg-lvl3' },
]

const OTHER_LAYER_ITEMS = [
  { key: 'landslide', label: 'Longsor', dotClass: 'bg-amber-500' },
  { key: 'quake', label: 'Gempa Bumi', dotClass: 'bg-[#0284C7]' },
  { key: 'tsunami', label: 'Tsunami', dotClass: 'bg-sky-500' },
]

const LAYER_ITEMS = [...VOLCANO_LAYER_ITEMS, ...OTHER_LAYER_ITEMS]

const LAYER_TOAST_META = {
  volcano: { label: 'Gunung Api', dotColor: 'bg-[#FEBC2C]' },
  radius: { label: 'Radius Resmi', dotColor: 'border border-dashed border-lvl3 bg-lvl3/15' },
  krb: { label: 'KRB Gunung', dotColor: 'bg-lvl4' },
  var: { label: 'Kegempaan VAR', dotColor: 'bg-basalt' },
  vona: { label: 'VONA & Angin', dotColor: 'bg-lvl3' },
  landslide: { label: 'Longsor', dotColor: 'bg-amber-500' },
  quake: { label: 'Gempa Bumi', dotColor: 'bg-[#0284C7]' },
  tsunami: { label: 'Tsunami', dotColor: 'bg-sky-500' },
}

const BASEMAP_CONFIGS = {
  satellite: {
    key: 'satellite',
    label: 'Satelit',
    icon: 'satellite_alt',
    stripClass: 'bg-[#163A32]',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    options: {
      tileSize: 256,
      minZoom: 4,
      maxZoom: 17,
      maxNativeZoom: 18,
      noWrap: true,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 4,
      zIndex: 1,
    },
    bg: '#0B2239',
    attribution: '© Esri, Maxar, Earthstar Geographics',
  },
  topo: {
    key: 'topo',
    label: 'Topografi',
    icon: 'terrain',
    stripClass: 'bg-[#C8D6A4]',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    options: {
      subdomains: 'abc',
      tileSize: 256,
      minZoom: 4,
      maxZoom: 17,
      maxNativeZoom: 15,
      noWrap: true,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 4,
      zIndex: 1,
    },
    bg: '#E9ECE6',
    attribution: '© OpenTopoMap (CC-BY-SA) · © OpenStreetMap contributors',
  },
  osm: {
    key: 'osm',
    label: 'OSM',
    icon: 'map',
    stripClass: 'bg-[#E9EFEA]',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      tileSize: 256,
      minZoom: 4,
      maxZoom: 17,
      maxNativeZoom: 18,
      noWrap: true,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 4,
      crossOrigin: true,
      zIndex: 1,
    },
    bg: '#EEF1EF',
    attribution: '© OpenStreetMap contributors (ODbL)',
  },
}

const BASEMAP_OPTIONS = [BASEMAP_CONFIGS.satellite, BASEMAP_CONFIGS.topo, BASEMAP_CONFIGS.osm]
const TILE_ERROR_THRESHOLD = 6
const TILE_ERROR_WINDOW_MS = 5000
let basemapTileErrorTimestamps = []
const fallbackTriggeredForBasemap = new Set()

const isDetailPanelOpen = computed(() =>
  Boolean(
    (store.selectedVolcanoCode && store.trayMode !== 'closed') ||
    store.selectedEarthquake ||
    store.selectedLandslide,
  ),
)

const rightControlsOffsetClass = computed(() =>
  isDetailPanelOpen.value ? 'right-3 lg:right-[364px]' : 'right-3',
)

const activeLayerCount = computed(
  () => LAYER_ITEMS.filter((item) => store.layerState[item.key]).length,
)

function dismissLayerToast(id) {
  const idx = layerToasts.value.findIndex((t) => t.id === id)
  if (idx === -1) return
  const [removed] = layerToasts.value.splice(idx, 1)
  if (removed?.timerId) clearTimeout(removed.timerId)
}

function dismissLayerToastByKey(layerKey) {
  const idx = layerToasts.value.findIndex((t) => t.layerKey === layerKey)
  if (idx === -1) return
  const [removed] = layerToasts.value.splice(idx, 1)
  if (removed?.timerId) clearTimeout(removed.timerId)
}

function pauseLayerToast(id) {
  const toast = layerToasts.value.find((t) => t.id === id)
  if (!toast || !toast.timerId) return
  clearTimeout(toast.timerId)
  toast.timerId = null
}

function resumeLayerToast(id) {
  const toast = layerToasts.value.find((t) => t.id === id)
  if (!toast) return
  if (toast.timerId) clearTimeout(toast.timerId)
  toast.timerId = setTimeout(() => dismissLayerToast(id), LAYER_TOAST_DURATION_MS)
}

function clearAllLayerToasts() {
  layerToasts.value.forEach((t) => {
    if (t.timerId) clearTimeout(t.timerId)
  })
  layerToasts.value = []
}

function pushLayerToast(layerKey) {
  const meta = LAYER_TOAST_META[layerKey]
  if (!meta) return

  let title = `${meta.label} aktif`
  let desc = ''
  let isZoomHint = false
  const isLowZoom = currentZoom.value < 7

  if (layerKey === 'volcano') {
    desc = `sebaran ${store.volcanoes.length} gunung api aktif Indonesia (Level I–IV)`
  } else if (layerKey === 'radius') {
    desc = isLowZoom
      ? 'perbesar ke zoom 7+ untuk melihat zona radius rekomendasi PVMBG'
      : 'menampilkan zona radius rekomendasi resmi PVMBG'
    isZoomHint = isLowZoom
  } else if (layerKey === 'krb') {
    desc = isLowZoom
      ? 'perbesar ke zoom 7+ untuk melihat Kawasan Rawan Bencana (KRB I–III)'
      : 'menampilkan Kawasan Rawan Bencana (KRB I–III) resmi PVMBG'
    isZoomHint = isLowZoom
  } else if (layerKey === 'var') {
    desc = 'klik gunung untuk detail rekaman kegempaan pos pengamatan'
  } else if (layerKey === 'vona') {
    const vonaCount = store.volcanoes.filter((v) => v.has_vona).length
    desc =
      vonaCount > 0
        ? `${vonaCount} gunung berstatus VONA dengan arah angin resmi`
        : 'belum ada peringatan abu penerbangan aktif saat ini'
  } else if (layerKey === 'landslide') {
    desc = isLowZoom
      ? 'titik laporan tampil; perbesar ke zoom 7+ untuk zona kerentanan lereng'
      : 'menampilkan titik laporan & zona kerentanan gerakan tanah PVMBG'
    isZoomHint = isLowZoom
  } else if (layerKey === 'quake') {
    desc = isLowZoom
      ? 'titik episenter tampil; perbesar ke zoom 7+ untuk zona KRB gempa'
      : 'menampilkan episenter terkini & zona rawan gempabumi PVMBG'
    isZoomHint = isLowZoom
  } else if (layerKey === 'tsunami') {
    desc = isLowZoom
      ? 'perbesar ke zoom 7+ untuk melihat kawasan rawan & potensi tsunami'
      : 'menampilkan kawasan rawan & potensi tsunami resmi PVMBG'
    isZoomHint = isLowZoom
  } else {
    return
  }

  const existing = layerToasts.value.find((t) => t.layerKey === layerKey)
  if (existing) {
    if (existing.timerId) clearTimeout(existing.timerId)
    existing.title = title
    existing.desc = desc
    existing.isZoomHint = isZoomHint
    existing.timerId = setTimeout(() => dismissLayerToast(existing.id), LAYER_TOAST_DURATION_MS)
    return
  }

  while (layerToasts.value.length >= MAX_VISIBLE_TOASTS) {
    const oldest = layerToasts.value.shift()
    if (oldest?.timerId) clearTimeout(oldest.timerId)
  }

  const id = ++layerToastSeq
  const timerId = setTimeout(() => dismissLayerToast(id), LAYER_TOAST_DURATION_MS)
  layerToasts.value.push({
    id,
    layerKey,
    label: meta.label,
    title,
    desc,
    dotColor: meta.dotColor,
    timerId,
    isZoomHint,
  })
}

function vonaColorMeta(code) {
  const c = String(code || '').toUpperCase()
  if (c === 'RED') return { hex: '#B42318', bg: '#FEF3F2' }
  if (c === 'ORANGE') return { hex: '#B54708', bg: '#FFF4E6' }
  if (c === 'YELLOW') return { hex: '#A16207', bg: '#FEFCE8' }
  return { hex: '#1F6B4B', bg: '#ECFDF3' }
}

function pushSystemToast(layerKey, title, desc, dotColor = 'bg-lvl3') {
  const existing = layerToasts.value.find((t) => t.layerKey === layerKey)
  if (existing) {
    if (existing.timerId) clearTimeout(existing.timerId)
    existing.title = title
    existing.desc = desc
    existing.timerId = setTimeout(() => dismissLayerToast(existing.id), LAYER_TOAST_DURATION_MS)
    return
  }

  while (layerToasts.value.length >= MAX_VISIBLE_TOASTS) {
    const oldest = layerToasts.value.shift()
    if (oldest?.timerId) clearTimeout(oldest.timerId)
  }

  const id = ++layerToastSeq
  const timerId = setTimeout(() => dismissLayerToast(id), LAYER_TOAST_DURATION_MS)
  layerToasts.value.push({
    id,
    layerKey,
    label: title,
    title,
    desc,
    dotColor,
    timerId,
    isZoomHint: false,
  })
}

const BASE_WMS_OPACITY = {
  [WMS_LAYERS.GERAKAN_TANAH]: 0.45,
  [WMS_LAYERS.KRB_GEMPA]: 0.45,
  [WMS_LAYERS.KRB_GUNUNGAPI]: 0.62,
  [WMS_LAYERS.ZONA_REKOMENDASI_GA]: 0.62,
  [WMS_LAYERS.KRB_TSUNAMI]: 0.62,
  [WMS_LAYERS.POTENSI_TSUNAMI]: 0.62,
}

function createPmbgiWmsLayer(layerName, zIndex = 10, maxNativeZoom = 12) {
  const layer = L.tileLayer.wms(WMS_PUBLIC_URL, {
    layers: layerName,
    format: 'image/png',
    transparent: true,
    version: '1.1.1',
    tiled: true,
    tileSize: 256,
    minNativeZoom: 7,
    maxNativeZoom,
    updateWhenIdle: true,
    updateWhenZooming: false,
    keepBuffer: 4,
    noWrap: true,
    bounds: WMS_INDONESIA_BOUNDS,
    opacity: BASE_WMS_OPACITY[layerName] ?? 0.55,
    zIndex,
  })
  layer.on('loading', () => {
    wmsLoadingCount.value++
  })
  layer.on('load', () => {
    wmsLoadingCount.value = Math.max(0, wmsLoadingCount.value - 1)
  })
  return layer
}

const wmsLayerMap = {
  krb: [
    {
      name: WMS_LAYERS.KRB_GUNUNGAPI,
      layer: createPmbgiWmsLayer(WMS_LAYERS.KRB_GUNUNGAPI, 10, 12),
    },
  ],
  radius: [
    {
      name: WMS_LAYERS.ZONA_REKOMENDASI_GA,
      layer: createPmbgiWmsLayer(WMS_LAYERS.ZONA_REKOMENDASI_GA, 11, 12),
    },
  ],
  landslide: [
    {
      name: WMS_LAYERS.GERAKAN_TANAH,
      layer: createPmbgiWmsLayer(WMS_LAYERS.GERAKAN_TANAH, 10, 12),
    },
  ],
  quake: [{ name: WMS_LAYERS.KRB_GEMPA, layer: createPmbgiWmsLayer(WMS_LAYERS.KRB_GEMPA, 10, 12) }],
  tsunami: [
    { name: WMS_LAYERS.KRB_TSUNAMI, layer: createPmbgiWmsLayer(WMS_LAYERS.KRB_TSUNAMI, 10, 12) },
    {
      name: WMS_LAYERS.POTENSI_TSUNAMI,
      layer: createPmbgiWmsLayer(WMS_LAYERS.POTENSI_TSUNAMI, 10, 12),
    },
  ],
}

const activeWmsLegends = computed(() => {
  const result = []
  Object.entries(wmsLayerMap).forEach(([stateKey, entries]) => {
    if (!store.layerState[stateKey]) return
    entries.forEach(({ name }) => {
      result.push({
        layer: name,
        label: WMS_LAYER_LABELS[name] || name,
        url: getWmsLegendUrl(name),
      })
    })
  })
  return result
})

function applyBasemap(key = store.activeBasemap) {
  if (!map) return
  const cfg = BASEMAP_CONFIGS[key] || BASEMAP_CONFIGS.satellite

  // Hanya mengganti 1 layer dasar (zIndex: 1) — ZERO request baru ke MAGMA API atau WMS PVMBG
  if (currentTileLayer) {
    currentTileLayer.off('tileerror')
    map.removeLayer(currentTileLayer)
    currentTileLayer = null
  }
  basemapTileErrorTimestamps = []

  const container = map.getContainer()
  container.classList.remove('is-basemap-satellite', 'is-basemap-topo', 'is-basemap-osm')
  container.classList.add(`is-basemap-${cfg.key}`)
  container.style.background = cfg.bg

  const tileLayer = L.tileLayer(cfg.url, cfg.options)

  // Auto-fallback aman ke OSM bila server Satelit/Topografi gangguan (anti-blank, anti-loop)
  if (cfg.key === 'satellite' || cfg.key === 'topo') {
    tileLayer.on('tileerror', () => {
      if (store.activeBasemap !== cfg.key || fallbackTriggeredForBasemap.has(cfg.key)) return
      const now = Date.now()
      basemapTileErrorTimestamps = basemapTileErrorTimestamps.filter(
        (ts) => now - ts <= TILE_ERROR_WINDOW_MS,
      )
      basemapTileErrorTimestamps.push(now)
      if (basemapTileErrorTimestamps.length >= TILE_ERROR_THRESHOLD) {
        fallbackTriggeredForBasemap.add(cfg.key)
        store.setActiveBasemap('osm')
        pushSystemToast(
          'basemap-fallback',
          'Peta dasar dialihkan',
          'dialihkan sementara ke OpenStreetMap karena kendala jaringan.',
          'bg-lvl3',
        )
      }
    })
  }

  tileLayer.addTo(map)
  currentTileLayer = tileLayer
}

function selectBasemap(key) {
  fallbackTriggeredForBasemap.delete(key)
  store.setActiveBasemap(key)
}

function getVisibleAreaPadding() {
  const w = window.innerWidth
  const isDesktop = w >= 1024
  const leftPad = isDesktop ? (store.leftSheetOpen ? 352 : 72) : 12
  const rightPad = isDesktop && isDetailPanelOpen.value ? 352 : 12
  return { leftPad, rightPad }
}

/**
 * Sesuaikan batas geser (maxBounds) secara dinamis mengikuti panel kiri/kanan yang terbuka,
 * agar pojok barat (Aceh/Sumatera) & pojok timur (Maluku/Papua) selalu bisa digeser keluar dari balik panel
 * sambil tetap terkunci aman jauh sebelum garis 180° (anti area abu-abu kosong).
 */
function syncDynamicPanBounds() {
  if (!map) return
  const { leftPad, rightPad } = getVisibleAreaPadding()
  const isCompact = typeof window !== 'undefined' && window.innerWidth < 1024
  // Pada zoom 5, 1° bujur ≈ 22.75 px -> tambahkan ruang ekstra sesuai lebar panel yang aktif
  const extraWestDeg = Math.min(20, Math.round((leftPad / 22.75) * 10) / 10)
  const extraEastDeg = Math.min(22, Math.round((rightPad / 22.75) * 10) / 10)
  // Di mobile (< lg), tambahkan ruang ekstra di selatan agar pulau Jawa/Sumatra/Nusa Tenggara
  // bisa digeser naik ke area atas peta di atas bottom sheet tanpa tertahan maxBounds.
  const extraSouthDeg = isCompact ? 16 : 2.5
  const dynamicBounds = L.latLngBounds(
    [BASE_PAN_BOUNDS.south - extraSouthDeg, Math.max(66.0, BASE_PAN_BOUNDS.west - extraWestDeg)],
    [BASE_PAN_BOUNDS.north + 2.5, Math.min(172.0, BASE_PAN_BOUNDS.east + extraEastDeg)],
  )
  map.setMaxBounds(dynamicBounds)
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function closeAllMapTooltips() {
  if (!map) return
  map.eachLayer((layer) => {
    if (typeof layer.closeTooltip === 'function') {
      layer.closeTooltip()
    }
  })
}

function clearCameraSettleTimer() {
  if (cameraSettleTimer) {
    clearTimeout(cameraSettleTimer)
    cameraSettleTimer = null
  }
}

function flushPendingResizeInvalidate() {
  if (!pendingResizeInvalidate || !map) return
  pendingResizeInvalidate = false
  map.invalidateSize({ animate: false, pan: false })
  syncDynamicPanBounds()
}

function onCameraTransitionSettled(seq, onSettled) {
  if (seq !== cameraNavSeq) return
  clearCameraSettleTimer()
  isCameraTransitioning = false
  if (map) {
    currentZoom.value = Math.round(map.getZoom())
  }
  if (typeof onSettled === 'function') {
    onSettled()
  }
  if (pendingAreaFocusDraw) {
    const drawFn = pendingAreaFocusDraw
    pendingAreaFocusDraw = null
    drawFn(true)
  } else if (store.selectedVolcanoCode && store.trayMode !== 'closed' && !store.focusedAreaId) {
    renderSelectedVolcanoRadius(true)
    syncMapLayers()
  }
  flushPendingResizeInvalidate()
}

function scheduleCameraMoveEnd(seq, fallbackMs, onSettled) {
  clearCameraSettleTimer()
  if (!map) return
  const handleEnd = () => {
    map?.off('moveend', handleEnd)
    onCameraTransitionSettled(seq, onSettled)
  }
  map.once('moveend', handleEnd)
  cameraSettleTimer = setTimeout(() => {
    map?.off('moveend', handleEnd)
    onCameraTransitionSettled(seq, onSettled)
  }, fallbackMs)
}

function fitIndonesiaView(animate = true) {
  if (!map) return
  syncDynamicPanBounds()
  closeAllMapTooltips()
  layerGroups.radius.clearLayers()
  const { leftPad, rightPad } = getVisibleAreaPadding()
  const size = map.getSize()
  const isCompact = typeof window !== 'undefined' && window.innerWidth < 1024

  // Di layar mobile/tablet (< lg), gunakan zoom 4 dengan pusat digeser ke selatan
  // agar seluruh kepulauan Indonesia (Sumatra–Jawa–Sulawesi–Papua) tampil di separuh atas layar di atas bottom sheet.
  if (isCompact && size?.y > 0) {
    const mobileZoom = 4
    const pt = map.project([-3.5, 116.5], mobileZoom)
    const offsetY = Math.round(size.y * 0.25)
    const adjustedCenter = map.unproject(L.point(pt.x, pt.y + offsetY), mobileZoom)
    if (animate && !prefersReducedMotion()) {
      map.stop()
      map.flyTo(adjustedCenter, mobileZoom, {
        animate: true,
        duration: 0.9,
        easeLinearity: 0.25,
      })
    } else {
      map.setView(adjustedCenter, mobileZoom, { animate: false })
    }
    return
  }

  const opts = {
    paddingTopLeft: [leftPad + 16, 64],
    paddingBottomRight: [rightPad + 16, 48],
  }
  const seq = ++cameraNavSeq
  if (animate && !prefersReducedMotion()) {
    isCameraTransitioning = true
    map.stop()
    scheduleCameraMoveEnd(seq, 950)
    map.flyToBounds(INDONESIA_FIT_BOUNDS, {
      ...opts,
      duration: 0.72,
      easeLinearity: 0.45,
      noMoveStart: false,
    })
  } else {
    isCameraTransitioning = false
    map.fitBounds(INDONESIA_FIT_BOUNDS, { ...opts, animate: false })
  }
}

/**
 * Transisi kamera peta presisi dengan kompensasi lebar panel kiri & kanan sebelum animasi berjalan.
 * - zoomDiff <= 2: setView halus (0.45s)
 * - zoomDiff >= 3: flyTo kurva landai (0.72s, easeLinearity 0.45) tanpa tile melar 64x
 * - prefers-reduced-motion: langsung setView tanpa animasi
 */
function navigateToTarget(lat, lng, targetZoom, animate = true, onSettled = null) {
  if (!map || !Number.isFinite(lat) || !Number.isFinite(lng)) return
  syncDynamicPanBounds()
  closeAllMapTooltips()

  const clampedZoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), Math.round(targetZoom)))
  const size = map.getSize()
  let offsetLatLng = L.latLng(lat, lng)
  if (size && size.x > 0 && size.y > 0) {
    const { leftPad, rightPad } = getVisibleAreaPadding()
    const offsetX = (leftPad - rightPad) / 2
    const isCompact = typeof window !== 'undefined' && window.innerWidth < 1024
    const bottomPad = isCompact && isDetailPanelOpen.value ? Math.round(size.y * 0.48) : 0
    const offsetY = bottomPad / 2
    const pt = map.project([lat, lng], clampedZoom)
    offsetLatLng = map.unproject(L.point(pt.x - offsetX, pt.y + offsetY), clampedZoom)
  }

  const seq = ++cameraNavSeq
  const currentZ = map.getZoom()
  const zoomDiff = Math.abs(currentZ - clampedZoom)
  const currCenterPt = map.project(map.getCenter(), clampedZoom)
  const targetCenterPt = map.project(offsetLatLng, clampedZoom)
  const pixelShift = currCenterPt.distanceTo(targetCenterPt)

  // Jika kamera sudah tepat di titik & zoom target, langsung tampilkan overlay tajam tanpa menunggu moveend
  if (zoomDiff < 0.05 && pixelShift < 2) {
    isCameraTransitioning = false
    onCameraTransitionSettled(seq, onSettled)
    return
  }
  if (!animate || prefersReducedMotion()) {
    isCameraTransitioning = false
    map.stop()
    map.setView(offsetLatLng, clampedZoom, { animate: false })
    onCameraTransitionSettled(seq, onSettled)
    return
  }

  isCameraTransitioning = true
  map.stop()
  if (zoomDiff <= 2) {
    scheduleCameraMoveEnd(seq, 700, onSettled)
    map.setView(offsetLatLng, clampedZoom, {
      animate: true,
      duration: 0.45,
      easeLinearity: 0.25,
    })
  } else {
    scheduleCameraMoveEnd(seq, 1050, onSettled)
    map.flyTo(offsetLatLng, clampedZoom, {
      animate: true,
      duration: 0.72,
      easeLinearity: 0.45,
      noMoveStart: false,
    })
  }
}

function buildVolcanoTooltip(v, c, totalSeismic) {
  const roman = ['I', 'II', 'III', 'IV'][v.ga_status - 1] || 'I'
  const line2Parts = [v.ga_prov_gapi, v.radiusKm ? `Radius resmi ${v.radiusKm} km` : ''].filter(
    Boolean,
  )
  const line3Parts = []
  if (store.layerState.var && totalSeismic > 0) line3Parts.push(`VAR ${totalSeismic}x kegempaan`)
  if (v.has_vona && v.vonaCode) line3Parts.push(`VONA ${v.vonaCode}`)
  if (v.ven) line3Parts.push('Ada laporan letusan terbaru')

  return `<div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:168px;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
      <span style="font-size:13px;font-weight:700;color:#1C1F1D;line-height:1.25;">Gunung ${v.ga_nama_gapi}</span>
      <span style="font:700 11px/1 'Plus Jakarta Sans',sans-serif;padding:3px 6px;border-radius:6px;background:${c.bg};color:${c.hex};white-space:nowrap;">Level ${roman}</span>
    </div>
    ${line2Parts.length ? `<div style="font-size:12px;color:#595F5C;margin-top:3px;font-variant-numeric:tabular-nums;">${line2Parts.join(' · ')}</div>` : ''}
    ${line3Parts.length ? `<div style="font-size:11px;font-weight:600;color:#B54708;margin-top:3px;">${line3Parts.join(' · ')}</div>` : ''}
  </div>`
}

function getRadiusCircleStyle(c, defaultFillOpacity = 0.14, withReveal = false) {
  const wmsGaRekDominant = Boolean(store.layerState.radius) && currentZoom.value >= 12
  return {
    renderer: svgRenderer || undefined,
    color: c.hex,
    weight: wmsGaRekDominant ? 1.8 : 2.5,
    opacity: wmsGaRekDominant ? 0.8 : 0.95,
    dashArray: '8 6',
    className: withReveal ? 'ps-dash ps-radius-path ps-radius-reveal' : 'ps-dash ps-radius-path',
    fillColor: c.hex,
    fillOpacity: wmsGaRekDominant ? 0.06 : defaultFillOpacity,
  }
}

function buildRadiusCircleTooltip(radiusKm, volcanoName) {
  return `Radius indikatif ${radiusKm} km dari titik koordinat katalog PVMBG (G. ${escapeHtml(volcanoName)})`
}

function renderSelectedVolcanoRadius(withReveal = false) {
  layerGroups.radius.clearLayers()
  if (!map || isCameraTransitioning || store.focusedAreaId) return
  if (!store.selectedVolcanoCode || store.trayMode === 'closed') return

  const v = store.volcanoes.find((item) => item.ga_code === store.selectedVolcanoCode)
  if (!v || !(v.radiusKm > 0)) return

  const latNum = Number(v.ga_lat_gapi)
  const lngNum = Number(v.ga_lon_gapi)
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return

  const latLng = [latNum, lngNum]
  const c = levelMeta(v.ga_status)
  const northPt = destPoint(latNum, lngNum, 0, v.radiusKm)
  const pCenter = map.latLngToContainerPoint(latLng)
  const pEdge = map.latLngToContainerPoint(northPt)
  const radiusPx = Math.hypot(pEdge.x - pCenter.x, pEdge.y - pCenter.y)

  L.circle(latLng, {
    renderer: svgRenderer || undefined,
    radius: v.radiusKm * 1000,
    color: '#ffffff',
    weight: 5,
    opacity: 0.65,
    fill: false,
    interactive: false,
    className: withReveal ? 'ps-radius-path ps-radius-reveal' : 'ps-radius-path',
  }).addTo(layerGroups.radius)

  L.circle(latLng, {
    radius: v.radiusKm * 1000,
    ...getRadiusCircleStyle(c, 0.14, withReveal),
    interactive: true,
  })
    .bindTooltip(buildRadiusCircleTooltip(v.radiusKm, v.ga_nama_gapi), {
      sticky: true,
      direction: 'top',
      offset: [0, -8],
      opacity: 0.98,
      className: 'volcano-hover-tooltip',
    })
    .addTo(layerGroups.radius)

  // Tampilkan pill "Radius resmi X km" terpisah di tepi atas lingkaran HANYA jika ruang piksel cukup (radiusPx >= 34)
  if (radiusPx >= 34) {
    L.marker(northPt, {
      icon: L.divIcon({
        className: '',
        html: `<span class="ps-tag ps-rad-tag${withReveal ? ' ps-radius-reveal' : ''}" style="background:${c.hex};transform:translate(-50%, calc(-100% - 6px));">Radius resmi ${v.radiusKm} km</span>`,
        iconSize: [0, 0],
      }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 510,
    }).addTo(layerGroups.radius)
  }
}

function clusterNormalVolcanoes(normalList, gridDeg = 2.4) {
  const buckets = new Map()
  normalList.forEach((v) => {
    const key = `${Math.floor(v.ga_lat_gapi / gridDeg)}:${Math.floor(v.ga_lon_gapi / gridDeg)}`
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(v)
  })
  return Array.from(buckets.values())
}

function renderVolcanoMarkers() {
  layerGroups.volcano.clearLayers()
  layerGroups.radius.clearLayers()
  layerGroups.var.clearLayers()
  layerGroups.vona.clearLayers()

  const filtered = store.volcanoes.filter((v) => {
    if (store.volcanoMapFilter === 'active') return v.ga_status >= 2
    if (store.volcanoMapFilter === 'normal') return v.ga_status === 1
    return true
  })

  const shouldClusterNormal = currentZoom.value <= 6
  const normalToCluster = []
  const individualVolcanoes = []

  filtered.forEach((v) => {
    const isSelected = store.selectedVolcanoCode === v.ga_code && store.trayMode !== 'closed'
    if (shouldClusterNormal && v.ga_status === 1 && !isSelected) {
      normalToCluster.push(v)
    } else {
      individualVolcanoes.push(v)
    }
  })

  // Cluster ringan Level I saat zoom jauh agar tidak menutupi gunung aktif
  if (normalToCluster.length) {
    const groups = clusterNormalVolcanoes(normalToCluster)
    groups.forEach((group) => {
      if (group.length === 1) {
        individualVolcanoes.push(group[0])
        return
      }
      const avgLat = group.reduce((s, x) => s + x.ga_lat_gapi, 0) / group.length
      const avgLng = group.reduce((s, x) => s + x.ga_lon_gapi, 0) / group.length
      const clusterIcon = buildClusterMarkerIcon(L, { count: group.length })
      const namesPreview = group
        .slice(0, 4)
        .map((x) => `G. ${x.ga_nama_gapi}`)
        .join(', ')
      const moreTxt = group.length > 4 ? ` +${group.length - 4} lainnya` : ''
      const tip = `<div style="font-family:'Plus Jakarta Sans',sans-serif;">
        <div style="font-size:12px;font-weight:700;color:#1C1F1D;">${group.length} Gunung Level I (Normal)</div>
        <div style="font-size:11px;color:#595F5C;margin-top:2px;">${namesPreview}${moreTxt}</div>
        <div style="font-size:10.5px;color:#B45309;margin-top:3px;font-weight:600;">Klik untuk perbesar area</div>
      </div>`
      L.marker([avgLat, avgLng], { icon: clusterIcon, zIndexOffset: -200 })
        .bindTooltip(tip, {
          direction: 'top',
          offset: [0, -12],
          opacity: 1,
          className: 'volcano-hover-tooltip',
        })
        .on('click', () => {
          navigateToTarget(avgLat, avgLng, Math.min(8, currentZoom.value + 2), true)
        })
        .addTo(layerGroups.volcano)
    })
  }

  const recentVenCodes = new Set(
    store.events
      .filter((e) => e.type === 'ven')
      .map((e) => String(e.volCode || e.volcanoCode || '').toUpperCase())
      .filter(Boolean),
  )

  individualVolcanoes.forEach((v) => {
    const c = levelMeta(v.ga_status)
    const isSelected = store.selectedVolcanoCode === v.ga_code && store.trayMode !== 'closed'
    const latNum = Number(v.ga_lat_gapi)
    const lngNum = Number(v.ga_lon_gapi)
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return
    const latLng = [latNum, lngNum]
    const seismicEntries = parseSeismicEntries(v.laporan_terakhir?.gempa?.deskripsi)
    const totalSeismic = seismicEntries.reduce((sum, item) => sum + item.count, 0)
    const roman = ['I', 'II', 'III', 'IV'][v.ga_status - 1] || 'I'
    const hasRecentVen = Boolean(v.ven || recentVenCodes.has(String(v.ga_code || '').toUpperCase()))

    const isLowZoom = currentZoom.value <= 6
    const pinSize = getVolcanoPinSize(v.ga_status, isLowZoom)

    // Cek ruang piksel radius untuk menentukan apakah label inline "R X km" perlu tampil di sebelah nama gunung
    let showSeparateRadiusTag = false
    if (isSelected && v.radiusKm > 0 && !store.focusedAreaId && map) {
      const northPt = destPoint(latNum, lngNum, 0, v.radiusKm)
      const pCenter = map.latLngToContainerPoint(latLng)
      const pEdge = map.latLngToContainerPoint(northPt)
      const radiusPx = Math.hypot(pEdge.x - pCenter.x, pEdge.y - pCenter.y)
      if (radiusPx >= 34) {
        showSeparateRadiusTag = true
      }
    }

    // Penanda VAR ringkas
    if (totalSeismic > 0) {
      const ringSize = pinSize + 10
      const varIcon = L.divIcon({
        className: '',
        html: `<div style="position:relative;width:${ringSize}px;height:${ringSize}px;pointer-events:none;">
          <div style="width:${ringSize}px;height:${ringSize}px;border-radius:999px;border:2px solid #FEBC2C;background:rgba(254,188,44,0.14);"></div>
          ${
            isSelected
              ? `<span style="position:absolute;left:50%;top:${ringSize + 4}px;transform:translateX(-50%);background:#FEBC2C;color:#18181b;font:700 10px/1 'JetBrains Mono',monospace;padding:3px 7px;border-radius:999px;border:1.5px solid #fff;white-space:nowrap;">VAR ${totalSeismic}x</span>`
              : ''
          }
        </div>`,
        iconSize: [ringSize, ringSize],
        iconAnchor: [ringSize / 2, ringSize / 2],
      })
      L.marker(latLng, {
        icon: varIcon,
        interactive: false,
        keyboard: false,
        zIndexOffset: -80,
      }).addTo(layerGroups.var)
    }

    // Layer VONA: kompas tipis + arah angin resmi
    if (v.has_vona) {
      const vm = vonaColorMeta(v.vonaCode)
      const vonaVisual = L.divIcon({
        className: '',
        html: `<div style="position:relative;width:64px;height:64px;pointer-events:none;">
          <svg width="64" height="64" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="23" fill="${vm.bg}" fill-opacity="0.34" stroke="#ffffff" stroke-width="2.5"/>
            <circle cx="32" cy="32" r="23" fill="none" stroke="${vm.hex}" stroke-width="1.8" stroke-dasharray="4 3"/>
            <g transform="rotate(${v.windDeg}, 32, 32)">
              <line x1="32" y1="32" x2="32" y2="9" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
              <line x1="32" y1="32" x2="32" y2="9" stroke="${vm.hex}" stroke-width="2.4" stroke-linecap="round"/>
              <polygon points="32,3 27.5,11.5 36.5,11.5" fill="${vm.hex}" stroke="#ffffff" stroke-width="1"/>
            </g>
          </svg>
        </div>`,
        iconSize: [64, 64],
        iconAnchor: [32, 32],
      })
      L.marker(latLng, {
        icon: vonaVisual,
        interactive: false,
        keyboard: false,
        zIndexOffset: -150,
      }).addTo(layerGroups.vona)
    }

    const inlineRadiusHtml =
      isSelected && !showSeparateRadiusTag && v.radiusKm > 0 && !store.focusedAreaId
        ? `<span style="color:${c.hex};font-family:'JetBrains Mono',monospace;font-size:10.5px;font-weight:700;margin-left:6px;padding-left:6px;border-left:1px solid #E2E0D8;">R ${v.radiusKm} km</span>`
        : ''
    const selectedLabel = isSelected
      ? `<span style="position:absolute;left:${pinSize + 8}px;top:50%;transform:translateY(-50%);background:#ffffff;border:1px solid #E2E0D8;color:#181A19;font:700 12px/1 'Plus Jakarta Sans',sans-serif;padding:4px 8px;border-radius:8px;box-shadow:0 3px 10px rgba(24,26,25,.16);white-space:nowrap;pointer-events:none;display:inline-flex;align-items:center;">${v.ga_nama_gapi} · ${roman}${inlineRadiusHtml}</span>`
      : ''

    const icon = buildVolcanoMarkerIcon(L, {
      status: v.ga_status,
      isLowZoom,
      isSelected,
      hasRecentVen,
      selectedLabelHtml: selectedLabel,
    })

    const isFocusedVolcano = Boolean(areaFocusMeta?.v?.ga_code === v.ga_code)

    L.marker(latLng, {
      icon,
      riseOnHover: true,
      zIndexOffset: isSelected || isFocusedVolcano ? 600 : 560 + v.ga_status * 8,
    })
      .bindTooltip(buildVolcanoTooltip(v, c, totalSeismic), {
        direction: 'top',
        offset: [0, -14],
        opacity: 1,
        sticky: false,
        permanent: false,
        interactive: false,
        className: 'volcano-hover-tooltip',
      })
      .on('click', () => store.selectVolcano(v.ga_code, true))
      .addTo(layerGroups.volcano)
  })

  if (!isCameraTransitioning) {
    renderSelectedVolcanoRadius(false)
  }
}

function renderEarthquakeMarkers() {
  layerGroups.quake.clearLayers()
  let animatedQuakeCount = 0

  store.earthquakes
    .filter((q) => Number.isFinite(q.lat) && Number.isFinite(q.lng))
    .forEach((q) => {
      const mc = getQuakeMarkerTier(q.magnitude)
      const magNum = Number(q.magnitude)
      const isSignificant = Number.isFinite(magNum) && magNum >= 5.0
      const eqSize = isSignificant ? 27 : 23
      const shouldRipple = isSignificant && animatedQuakeCount < 6
      if (shouldRipple) animatedQuakeCount++

      const isSelected = store.selectedEarthquake?.id === q.id
      const magText = q.magnitude !== null ? `M ${q.magnitude}` : 'Gempa'
      const selectedLabel = isSelected
        ? `<span style="position:absolute;left:${eqSize + 8}px;top:50%;transform:translateY(-50%);background:#ffffff;border:1px solid #E5E3DC;color:#1C1F1D;font:700 12px/1 'Plus Jakarta Sans',sans-serif;padding:4px 8px;border-radius:8px;box-shadow:0 3px 10px rgba(28,31,29,.14);white-space:nowrap;pointer-events:none;">${magText} · ${q.area || q.lokasi}</span>`
        : ''

      const quakeIcon = buildQuakeMarkerIcon(L, {
        magnitude: q.magnitude,
        shouldRipple,
        isSelected,
        selectedLabelHtml: selectedLabel,
      })

      const metaParts = [
        q.depthKm !== null ? `${q.depthKm} km` : '',
        q.datetime || q.time || '',
      ].filter(Boolean)

      const qTooltip = `<div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:168px;">
        <div style="font-size:12.5px;font-weight:700;color:#1C1F1D;line-height:1.25;">${q.area || q.lokasi || q.title}</div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:4px;font-variant-numeric:tabular-nums;">
          <span style="font:700 10.5px/1 'JetBrains Mono',monospace;padding:3px 6px;border-radius:6px;background:${mc.bg};color:${mc.hex};border:1px solid ${mc.border};white-space:nowrap;">${magText}</span>
          ${metaParts.length ? `<span style="font-size:11px;color:#595F5C;">${metaParts.join(' · ')}</span>` : ''}
        </div>
      </div>`

      eventMarkers[q.id] = L.marker([q.lat, q.lng], {
        icon: quakeIcon,
        riseOnHover: true,
        zIndexOffset: isSelected ? 420 : 120,
      })
        .bindTooltip(qTooltip, {
          direction: 'top',
          offset: [0, -14],
          opacity: 1,
          sticky: false,
          permanent: false,
          interactive: false,
          className: 'volcano-hover-tooltip',
        })
        .on('click', () => store.selectEarthquake(q, true))
        .addTo(layerGroups.quake)
    })
}

function formatLandslideShortLoc(g) {
  if (g.shortLocation) return g.shortLocation
  const raw = String(g.region || g.title || 'Wilayah Indonesia')
    .replace(/\s+/g, ' ')
    .trim()
  if (raw.length <= 45) return raw
  const cut = raw.slice(0, 45)
  const sp = cut.lastIndexOf(' ')
  return (sp > 18 ? cut.slice(0, sp) : cut).trim()
}

function renderLandslideMarkers() {
  layerGroups.landslide.clearLayers()

  store.events
    .filter(
      (e) =>
        e.type === 'landslide' && Number.isFinite(Number(e.lat)) && Number.isFinite(Number(e.lng)),
    )
    .forEach((g) => {
      const latNum = Number(g.lat)
      const lngNum = Number(g.lng)
      const isSelected = store.selectedLandslide?.id === g.id
      const shortLoc = formatLandslideShortLoc(g)
      const shortDate = g.shortDate || g.date || g.time || 'Laporan PVMBG'
      const slideIcon = buildLandslideMarkerIcon(L, { isSelected })

      const gTooltip = `<div style="font-family:'Plus Jakarta Sans',sans-serif;max-width:220px;white-space:normal;word-break:break-word;">
        <div style="display:flex;align-items:flex-start;gap:6px;flex-wrap:wrap;">
          <span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:6px;background:#FEF3C7;color:#92400E;white-space:nowrap;flex-shrink:0;">Gerakan Tanah</span>
          <span style="font-size:12px;font-weight:700;color:#1C1F1D;line-height:1.3;">${escapeHtml(shortLoc)}</span>
        </div>
        <div style="font-size:11px;color:#575B58;margin-top:4px;font-variant-numeric:tabular-nums;">
          ${escapeHtml(shortDate)} · <span style="color:#B45309;font-weight:600;">Klik untuk detail</span>
        </div>
      </div>`

      const marker = L.marker([latNum, lngNum], {
        icon: slideIcon,
        riseOnHover: true,
        zIndexOffset: isSelected ? 610 : 540,
      })

      marker
        .bindTooltip(gTooltip, {
          direction: 'top',
          offset: [0, -14],
          opacity: 1,
          sticky: false,
          permanent: false,
          interactive: false,
          className: 'volcano-hover-tooltip landslide-hover-tooltip',
        })
        .on('click', () => {
          marker.closeTooltip()
          store.selectLandslide(g, true)
        })
        .addTo(layerGroups.landslide)

      eventMarkers[g.id] = marker
    })
}

function renderStaticHazardLayers() {
  renderEarthquakeMarkers()
  renderLandslideMarkers()
}

function syncMapLayers() {
  if (!map) return
  Object.keys(layerGroups).forEach((k) => {
    const active =
      k === 'radius'
        ? Boolean(store.selectedVolcanoCode && store.trayMode !== 'closed')
        : !!store.layerState[k]
    if (active && !map.hasLayer(layerGroups[k])) map.addLayer(layerGroups[k])
    if (!active && map.hasLayer(layerGroups[k])) map.removeLayer(layerGroups[k])
  })
  Object.entries(wmsLayerMap).forEach(([k, entries]) => {
    const active = !!store.layerState[k]
    entries.forEach(({ layer }) => {
      if (active && !map.hasLayer(layer)) layer.addTo(map)
      if (!active && map.hasLayer(layer)) map.removeLayer(layer)
    })
  })
}

function clearAreaFocusLocal() {
  pendingAreaFocusDraw = null
  if (areaFocusLayer && map) {
    map.removeLayer(areaFocusLayer)
    areaFocusLayer = null
  }
  areaFocusZoneCircle = null
  areaPinMarker = null
  areaDistMarker = null
  areaRadiusLabelMarker = null
  areaFocusMeta = null
  if (map) map.getContainer().classList.remove('ps-focus')
}

const tagIcon = (html) => L.divIcon({ className: '', html, iconSize: [0, 0] })

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function buildAreaPinIcon(label, zoom = 10, labelMode = 'below') {
  const safeLabel = escapeHtml(label)
  const nameHtml =
    labelMode === 'hidden'
      ? ''
      : `<span class="ps-pin-name ${labelMode === 'above' ? 'ps-pin-name--above' : 'ps-pin-name--below'}">${safeLabel}</span>`

  if (zoom <= 8) {
    return L.divIcon({
      className: '',
      html: `<div class="ps-pin-wrap ps-pin-wrap--dot" style="width:18px;height:18px;">
        <span class="ps-pin-halo"></span>
        <span class="ps-pin-dot"></span>
        ${nameHtml}
      </div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    })
  }

  return L.divIcon({
    className: '',
    html: `<div class="ps-pin-wrap ps-pin-wrap--drop" style="width:26px;height:34px;">
      <span class="ps-pin-halo"></span>
      <svg class="ps-pin-svg" viewBox="0 0 26 34" aria-hidden="true">
        <path d="M13 33 C13 33 2 21 2 13 A11 11 0 1 1 24 13 C24 21 13 33 13 33Z" fill="#FEBC2C" stroke="#ffffff" stroke-width="2.2"/>
        <circle cx="13" cy="13" r="4.2" fill="#18181b"/>
      </svg>
      ${nameHtml}
    </div>`,
    iconSize: [26, 34],
    iconAnchor: [13, 34],
  })
}

function buildAreaTooltipHtml(a, g, v, c) {
  const statusBadge =
    g.R > 0
      ? `<span style="font:700 10.5px/1 'Plus Jakarta Sans',sans-serif;padding:3px 6px;border-radius:6px;background:${g.inside ? c.bg : '#FEF3C7'};color:${g.inside ? c.hex : '#B45309'};white-space:nowrap;">${g.inside ? 'Di dalam radius' : `${fmtNum(g.margin)} km di luar radius`}</span>`
      : ''
  return `<div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:160px;">
    <div style="font-size:12.5px;font-weight:700;color:#181A19;line-height:1.25;">${escapeHtml(a.name)}</div>
    <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:4px;font-variant-numeric:tabular-nums;">
      <span style="font-size:11.5px;font-weight:700;color:#181A19;">${fmtNum(g.D)} km</span>
      <span style="font-size:11px;color:#575B58;">dari G. ${escapeHtml(v.ga_nama_gapi)}</span>
      ${statusBadge}
    </div>
  </div>`
}

function buildAreaPopupHtml(a, g, v, c, liveData) {
  const krbLabel = liveData
    ? liveData.volcano?.namobj || 'Di luar kawasan rawan yang terpetakan'
    : a.krb
  const radiusLine = g.R
    ? `Radius resmi ${g.R} km · <b style="color:${g.inside ? c.hex : '#B45309'}">${g.inside ? 'di dalam' : 'di luar'} radius</b><br/>`
    : ''
  return `
    <div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:200px;">
      <div style="font-weight:700;font-size:13px;color:#1C1F1D;">${escapeHtml(a.name)}</div>
      <div style="font-size:11px;color:#595F5C;">${escapeHtml(a.regency || '')}</div>
      <div style="margin-top:6px;font-size:12px;line-height:1.5;color:#1C1F1D;">
        <b>${fmtNum(g.D)} km</b> dari puncak G. ${escapeHtml(v.ga_nama_gapi)} (${arahLabel(g.brg)})<br/>
        ${radiusLine}
        ${escapeHtml(krbLabel || '')}
      </div>
      <div style="margin-top:5px;font-size:10px;color:#595F5C;">Sumber: MAGMA Indonesia, PVMBG</div>
    </div>`
}

function updateFocusOverlayLayout() {
  if (!map || !areaFocusLayer || !areaFocusMeta || !areaPinMarker) return
  const { a, g, v, c, lineStart } = areaFocusMeta
  const V = [Number(v.ga_lat_gapi), Number(v.ga_lon_gapi)]
  const P = [Number(a.lat), Number(a.lng)]
  if (
    !Number.isFinite(V[0]) ||
    !Number.isFinite(V[1]) ||
    !Number.isFinite(P[0]) ||
    !Number.isFinite(P[1])
  ) {
    return
  }

  const pVol = map.latLngToContainerPoint(V)
  const pLoc = map.latLngToContainerPoint(P)
  const dx = pLoc.x - pVol.x
  const dy = pLoc.y - pVol.y
  const pxDist = Math.hypot(dx, dy)
  const zoom = Math.round(map.getZoom())

  // Sesuaikan opasitas/ketebalan lingkaran indikatif saat WMS pmbgi:ga_rek aktif pada zoom >= 12
  if (areaFocusZoneCircle) {
    areaFocusZoneCircle.setStyle(getRadiusCircleStyle(c, 0.16))
  }

  // Posisi label nama lokasi adaptif menjauhi gunung; sembunyikan bila ruang piksel sangat rapat
  const labelMode = pxDist < 90 ? 'hidden' : dy <= 0 ? 'above' : 'below'
  areaPinMarker.setIcon(buildAreaPinIcon(a.name, zoom, labelMode))

  const tooltipOffset = zoom <= 8 ? [0, -12] : [0, -36]
  if (areaPinMarker.getTooltip()) {
    areaPinMarker.unbindTooltip()
  }
  areaPinMarker.bindTooltip(buildAreaTooltipHtml(a, g, v, c), {
    direction: 'top',
    offset: tooltipOffset,
    opacity: 1,
    sticky: false,
    permanent: false,
    interactive: false,
    className: 'volcano-hover-tooltip',
  })

  // Pill jarak tampil HANYA saat jarak piksel >= 190, digeser tegak lurus 22px ke sisi atas/luar garis
  if (pxDist < 190) {
    if (areaDistMarker) {
      areaFocusLayer.removeLayer(areaDistMarker)
      areaDistMarker = null
    }
  } else {
    let nx = -dy / pxDist
    let ny = dx / pxDist
    if (ny > 0) {
      nx = -nx
      ny = -ny
    }
    const shiftX = Math.round(nx * 22)
    const shiftY = Math.round(ny * 22)

    const pStart = map.latLngToContainerPoint(lineStart)
    const segPxDist = Math.hypot(pLoc.x - pStart.x, pLoc.y - pStart.y)
    const anchorLatLng =
      segPxDist >= 110
        ? [(lineStart[0] + P[0]) / 2, (lineStart[1] + P[1]) / 2]
        : [(V[0] + P[0]) / 2, (V[1] + P[1]) / 2]

    const statusHtml =
      g.R > 0
        ? g.inside
          ? `<i></i><em style="color:${c.hex}">di dalam radius</em>`
          : `<i></i><em style="color:#B45309">${fmtNum(g.margin)} km di luar radius</em>`
        : `<i></i><em style="color:#575B58">dari puncak</em>`

    const distIcon = tagIcon(
      `<span class="ps-tag ps-dist-tag" style="transform:translate(calc(-50% + ${shiftX}px), calc(-50% + ${shiftY}px))"><b>${fmtNum(g.D)} km</b>${statusHtml}</span>`,
    )

    if (areaDistMarker) {
      areaDistMarker.setLatLng(anchorLatLng)
      areaDistMarker.setIcon(distIcon)
    } else {
      areaDistMarker = L.marker(anchorLatLng, {
        icon: distIcon,
        interactive: false,
        keyboard: false,
        zIndexOffset: 500,
      }).addTo(areaFocusLayer)
    }
  }

  // Label "Radius resmi X km" hanya tampil bila lingkaran radius cukup lebar di layar agar tidak menumpuk
  if (g.R > 0) {
    const edgePt = destPoint(V[0], V[1], g.brg + 180, g.R)
    const pEdge = map.latLngToContainerPoint(edgePt)
    const radiusPx = Math.hypot(pEdge.x - pVol.x, pEdge.y - pVol.y)

    if (radiusPx >= 28 && pxDist >= 110) {
      const ob = toRad(g.brg + 180)
      const ox = Math.round(Math.sin(ob) * 18)
      const oy = Math.round(-Math.cos(ob) * 18)
      const radIcon = tagIcon(
        `<span class="ps-tag ps-rad-tag lg" style="background:${c.hex};transform:translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))">Radius resmi ${g.R} km</span>`,
      )
      if (areaRadiusLabelMarker) {
        areaRadiusLabelMarker.setLatLng(edgePt)
        areaRadiusLabelMarker.setIcon(radIcon)
      } else {
        areaRadiusLabelMarker = L.marker(edgePt, {
          icon: radIcon,
          interactive: false,
          keyboard: false,
          zIndexOffset: 490,
        }).addTo(areaFocusLayer)
      }
    } else if (areaRadiusLabelMarker) {
      areaFocusLayer.removeLayer(areaRadiusLabelMarker)
      areaRadiusLabelMarker = null
    }
  }
}

function focusAreaLocal(id) {
  const a =
    id === 'custom-map-point' && store.selectedArea?.id === 'custom-map-point'
      ? store.selectedArea
      : store.areas.find((x) => x.id === id)
  if (!a || !map) return
  const g = areaGeo(a, store.volcanoes)
  const v = g.v
  const c = levelMeta(v.ga_status)
  const V = [Number(v.ga_lat_gapi), Number(v.ga_lon_gapi)]
  const P = [Number(a.lat), Number(a.lng)]

  // Hapus radius lama & tooltip segera sebelum kamera mulai bergerak
  layerGroups.radius.clearLayers()
  closeAllMapTooltips()
  clearAreaFocusLocal()
  if (window.innerWidth < 1024) store.leftSheetOpen = false
  map.getContainer().classList.add('ps-focus')
  const grp = (areaFocusLayer = L.layerGroup().addTo(map))

  // Garis putus-putus berhenti rapi di tepi lingkaran radius bila lokasi berada di luar radius
  const lineStart = !g.inside && g.R > 0 ? destPoint(V[0], V[1], g.brg, g.R) : V
  const liveData = store.areaLiveHazards[a.id]?.data || null
  areaFocusMeta = { a, g, v, c, lineStart }

  const pin = L.marker(P, {
    icon: buildAreaPinIcon(a.name, Math.round(map.getZoom()), 'hidden'),
    zIndexOffset: 650,
    title: a.name,
  }).addTo(grp)

  pin.bindPopup(buildAreaPopupHtml(a, g, v, c, liveData), { offset: [0, -28], maxWidth: 250 })
  areaPinMarker = pin

  // Gambar lingkaran radius & garis fokus SVG tajam SETELAH moveend selesai (cegah blur 64x saat zoom)
  const drawCrispAreaVectors = (withReveal = true) => {
    if (!map || areaFocusLayer !== grp) return
    if (g.R > 0) {
      L.circle(V, {
        renderer: svgRenderer || undefined,
        radius: g.R * 1000,
        color: '#FFFFFF',
        weight: 5,
        opacity: 0.72,
        fill: false,
        interactive: false,
        className: withReveal
          ? 'ps-radius-path ps-focus-radius-layer ps-radius-reveal'
          : 'ps-radius-path ps-focus-radius-layer',
      }).addTo(grp)

      areaFocusZoneCircle = L.circle(V, {
        radius: g.R * 1000,
        ...getRadiusCircleStyle(c, 0.16, withReveal),
        interactive: true,
      })
        .bindTooltip(buildRadiusCircleTooltip(g.R, v.ga_nama_gapi), {
          sticky: true,
          direction: 'top',
          offset: [0, -8],
          opacity: 0.98,
          className: 'volcano-hover-tooltip',
        })
        .addTo(grp)
    }

    L.polyline([lineStart, P], {
      renderer: svgRenderer || undefined,
      color: '#FFFFFF',
      weight: 6,
      opacity: 0.85,
      interactive: false,
      className: withReveal ? 'ps-radius-path ps-radius-reveal' : 'ps-radius-path',
    }).addTo(grp)

    L.polyline([lineStart, P], {
      renderer: svgRenderer || undefined,
      color: g.inside ? c.hex : '#FEBC2C',
      weight: 3,
      dashArray: '8 6',
      className: withReveal ? 'ps-flow ps-radius-path ps-radius-reveal' : 'ps-flow ps-radius-path',
      opacity: 0.95,
      interactive: false,
    }).addTo(grp)

    updateFocusOverlayLayout()
  }

  // Hitung bounding box target secara matematis tanpa perlu menggambar lingkaran dulu
  const boundsPts = [V, P]
  if (g.R > 0) {
    boundsPts.push(
      destPoint(V[0], V[1], 0, g.R),
      destPoint(V[0], V[1], 90, g.R),
      destPoint(V[0], V[1], 180, g.R),
      destPoint(V[0], V[1], 270, g.R),
    )
  }
  const bounds = L.latLngBounds(boundsPts)

  isCameraTransitioning = true
  pendingAreaFocusDraw = drawCrispAreaVectors
  renderVolcanoMarkers()

  nextTick(() => {
    if (!map || areaFocusLayer !== grp) return
    syncDynamicPanBounds()
    const { leftPad, rightPad } = getVisibleAreaPadding()
    const isCompact = typeof window !== 'undefined' && window.innerWidth < 1024
    const mapH = map.getSize().y || window.innerHeight || 720
    const vh = (typeof window !== 'undefined' && window.innerHeight) || mapH
    const topPad = isCompact ? 56 : 68
    const bottomPad = isCompact ? Math.min(Math.round(mapH * 0.6), Math.round(vh * 0.46) + 28) : 68
    const fitOpts = {
      paddingTopLeft: [leftPad + 24, topPad],
      paddingBottomRight: [rightPad + 24, bottomPad],
      maxZoom: 12,
    }
    const seq = ++cameraNavSeq
    const targetZoom = Math.min(
      12,
      map.getBoundsZoom(bounds, false, L.point(leftPad + rightPad + 48, topPad + bottomPad)),
    )
    const zoomDiff = Math.abs(map.getZoom() - targetZoom)

    if (prefersReducedMotion()) {
      isCameraTransitioning = false
      map.stop()
      map.fitBounds(bounds, { ...fitOpts, animate: false })
      onCameraTransitionSettled(seq)
    } else if (zoomDiff <= 2) {
      scheduleCameraMoveEnd(seq, 700)
      map.stop()
      map.fitBounds(bounds, {
        ...fitOpts,
        animate: true,
        duration: 0.45,
        easeLinearity: 0.25,
      })
    } else {
      scheduleCameraMoveEnd(seq, 1050)
      map.stop()
      map.flyToBounds(bounds, {
        ...fitOpts,
        animate: true,
        duration: 0.72,
        easeLinearity: 0.45,
        noMoveStart: false,
      })
    }
  })
}

function handleToggleLayer(k) {
  store.toggleLayer(k)
  if (store.layerState[k]) {
    pushLayerToast(k)
  } else {
    dismissLayerToastByKey(k)
  }
}

function updateMapScale() {
  if (!map) return
  const size = map.getSize()
  if (!size || size.x <= 0 || size.y <= 0) return
  const maxWidth = 96
  const y = size.y / 2
  const p1 = map.containerPointToLatLng(L.point(size.x / 2, y))
  const p2 = map.containerPointToLatLng(L.point(size.x / 2 + maxWidth, y))
  const maxMeters = map.distance(p1, p2)
  if (!Number.isFinite(maxMeters) || maxMeters <= 0) return

  const pow10 = Math.pow(10, Math.floor(Math.log10(maxMeters)))
  const normalized = maxMeters / pow10
  const niceBase = normalized >= 5 ? 5 : normalized >= 2 ? 2 : 1
  const niceMeters = niceBase * pow10
  const widthPx = Math.min(96, Math.max(48, Math.round((niceMeters / maxMeters) * maxWidth)))
  const label = niceMeters >= 1000 ? `${niceMeters / 1000} km` : `${niceMeters} m`
  emit('scale-change', { label, widthPx })
}

function emitVisibleMapBounds() {
  if (!map) return
  updateMapScale()
  const rawBounds = map.getBounds()
  emit('bounds-change', rawBounds)

  const size = map.getSize()
  if (!size || size.x <= 0 || size.y <= 0) {
    store.setMapBounds({
      north: rawBounds.getNorth(),
      south: rawBounds.getSouth(),
      east: rawBounds.getEast(),
      west: rawBounds.getWest(),
    })
    return
  }

  const { leftPad, rightPad } = getVisibleAreaPadding()
  const usableWidth = size.x - leftPad - rightPad
  if (usableWidth < 180) {
    store.setMapBounds({
      north: rawBounds.getNorth(),
      south: rawBounds.getSouth(),
      east: rawBounds.getEast(),
      west: rawBounds.getWest(),
    })
    return
  }

  // Hitung sudut geografis area peta yang benar-benar terlihat (di luar panel melayang)
  const nw = map.containerPointToLatLng(L.point(leftPad, 0))
  const se = map.containerPointToLatLng(L.point(size.x - rightPad, size.y))
  store.setMapBounds({
    north: Math.max(nw.lat, se.lat),
    south: Math.min(nw.lat, se.lat),
    east: Math.max(nw.lng, se.lng),
    west: Math.min(nw.lng, se.lng),
  })
}

// Watcher panCommand didaftarkan SEBELUM watcher selectedVolcanoCode agar radius lama
// langsung dibersihkan & transisi ditandai sebelum marker dirender ulang (mencegah blur 64x)
watch(
  () => store.panCommand,
  (cmd) => {
    if (!cmd || !map) return
    layerGroups.radius.clearLayers()
    closeAllMapTooltips()
    isCameraTransitioning = true
    nextTick(() => {
      if (!map) return
      const targetZoom = cmd.useMaxZoom ? Math.max(map.getZoom(), cmd.zoom) : cmd.zoom
      const evId =
        store.openEventPopupId && eventMarkers[store.openEventPopupId]
          ? store.openEventPopupId
          : null
      if (evId) store.openEventPopupId = null
      navigateToTarget(cmd.lat, cmd.lng, targetZoom, cmd.animate, () => {
        if (evId) eventMarkers[evId]?.openPopup()
      })
    })
  },
)

watch(
  () => store.activeBasemap,
  (key) => {
    applyBasemap(key)
  },
)

watch(
  () => store.layerState,
  () => {
    renderVolcanoMarkers()
    syncMapLayers()
    updateFocusOverlayLayout()
  },
  { deep: true },
)

watch(
  () => store.volcanoMapFilter,
  () => {
    renderVolcanoMarkers()
    syncMapLayers()
  },
)

watch(
  () => [store.volcanoes, store.selectedVolcanoCode, store.focusedAreaId],
  () => {
    renderVolcanoMarkers()
    syncMapLayers()
  },
  { deep: true },
)

watch(
  () => store.events,
  () => {
    renderStaticHazardLayers()
    syncMapLayers()
  },
  { deep: true },
)

watch(
  () => [store.earthquakes, store.selectedEarthquake],
  () => {
    renderEarthquakeMarkers()
    syncMapLayers()
  },
  { deep: true },
)

watch(
  () => store.selectedLandslide,
  () => {
    renderLandslideMarkers()
    syncMapLayers()
  },
)

watch(
  () => store.focusAreaCommand,
  (cmd) => {
    if (!cmd) return
    if (cmd.id) focusAreaLocal(cmd.id)
    else clearAreaFocusLocal()
  },
)

watch(
  () => [
    store.selectedArea?.name,
    store.selectedArea?.regency,
    store.selectedArea?.id ? store.areaLiveHazards[store.selectedArea.id]?.data : null,
  ],
  () => {
    const a = store.selectedArea
    if (!a || store.focusedAreaId !== a.id) return
    if (areaPinMarker && areaFocusMeta) {
      const liveData = store.areaLiveHazards[a.id]?.data || null
      areaFocusMeta.a = a
      updateFocusOverlayLayout()
      areaPinMarker.setPopupContent(
        buildAreaPopupHtml(a, areaFocusMeta.g, areaFocusMeta.v, areaFocusMeta.c, liveData),
      )
    }
  },
)

watch(
  () => store.resetMapCommand,
  () => {
    clearAreaFocusLocal()
    fitIndonesiaView(true)
  },
)

watch(
  () => store.zoomCommand,
  (cmd) => {
    if (!cmd || !map) return
    if (cmd.dir > 0) map.zoomIn()
    else map.zoomOut()
  },
)

watch(
  () => [
    store.trayMode,
    store.leftSheetOpen,
    store.selectedVolcanoCode,
    store.selectedEarthquake,
    store.selectedLandslide,
    store.onlyInView,
  ],
  () => {
    syncDynamicPanBounds()
    renderVolcanoMarkers()
    nextTick(() => emitVisibleMapBounds())
  },
)

function scheduleDebouncedInvalidateSize() {
  if (resizeDebounceTimer) clearTimeout(resizeDebounceTimer)
  resizeDebounceTimer = setTimeout(() => {
    resizeDebounceTimer = null
    if (!map) return
    if (isCameraTransitioning) {
      pendingResizeInvalidate = true
      return
    }
    map.invalidateSize({ animate: false, pan: false })
    syncDynamicPanBounds()
    emitVisibleMapBounds()
  }, 150)
}

function onResize() {
  scheduleDebouncedInvalidateSize()
}

watch(
  () => store.isPickingMapLocation,
  (picking) => {
    if (!map) return
    map.getContainer().style.cursor = picking ? 'crosshair' : ''
  },
)

onMounted(() => {
  svgRenderer = L.svg({ padding: 0.5 })
  const isCompactInit = typeof window !== 'undefined' && window.innerWidth < 1024
  map = L.map(mapEl.value, {
    renderer: svgRenderer,
    center: [-2.5, 118.0],
    zoom: isCompactInit ? 4 : 5,
    minZoom: isCompactInit ? 4 : 5,
    maxZoom: 17,
    zoomSnap: 1,
    zoomDelta: 1,
    wheelPxPerZoomLevel: 60,
    wheelDebounceTime: 40,
    zoomAnimation: true,
    zoomAnimationThreshold: 3,
    fadeAnimation: true,
    maxBounds: [
      [BASE_PAN_BOUNDS.south, BASE_PAN_BOUNDS.west],
      [BASE_PAN_BOUNDS.north, BASE_PAN_BOUNDS.east],
    ],
    maxBoundsViscosity: 0.92,
    worldCopyJump: false,
    zoomControl: false,
  })
  syncDynamicPanBounds()
  fitIndonesiaView(false)
  applyBasemap()
  renderVolcanoMarkers()
  renderStaticHazardLayers()

  const zoomCls = () => {
    if (!map) return
    const prevCompact = currentZoom.value <= 6
    const prevHighZoom = currentZoom.value >= 12
    const z = Math.round(map.getZoom())
    currentZoom.value = z
    if (z >= 7) {
      layerToasts.value
        .filter((t) => t.isZoomHint)
        .map((t) => t.id)
        .forEach((id) => dismissLayerToast(id))
    }
    const hasSelectedVolcano = Boolean(store.selectedVolcanoCode && store.trayMode !== 'closed')
    if (
      prevCompact !== z <= 6 ||
      hasSelectedVolcano ||
      (store.layerState.radius && prevHighZoom !== z >= 12)
    ) {
      renderVolcanoMarkers()
      if (prevCompact !== z <= 6) {
        renderEarthquakeMarkers()
        renderLandslideMarkers()
      }
    }
    updateFocusOverlayLayout()
    emitVisibleMapBounds()
  }
  map.on('zoomstart', closeAllMapTooltips)
  map.on('zoomend', zoomCls)
  map.on('moveend', emitVisibleMapBounds)
  map.on('dragstart', () => {
    store.legendOpen = false
    store.minimizeMobileSheet()
  })
  map.on('click', (e) => {
    const lat = Number(e.latlng.lat.toFixed(5))
    const lng = Number(e.latlng.lng.toFixed(5))
    store.legendOpen = false
    if (store.isPickingMapLocation) {
      store.handleMapPickLocation(lat, lng)
      return
    }
    store.minimizeMobileSheet()
    if (store.activePanelTab === 'desa') {
      store.selectCustomMapArea(lat, lng, 'map')
    }
  })
  zoomCls()
  syncMapLayers()
  map.whenReady(() => {
    emitVisibleMapBounds()
  })

  if (typeof ResizeObserver !== 'undefined' && mapEl.value) {
    resizeObserver = new ResizeObserver(() => {
      scheduleDebouncedInvalidateSize()
    })
    resizeObserver.observe(mapEl.value)
  }
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  clearCameraSettleTimer()
  if (resizeDebounceTimer) {
    clearTimeout(resizeDebounceTimer)
    resizeDebounceTimer = null
  }
  clearAllLayerToasts()
  store.abortActiveLocationRequest?.()
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (map) {
    map.remove()
    map = null
  }
  svgRenderer = null
})
</script>

<template>
  <div class="relative flex-1 min-h-0 w-full h-full">
    <div ref="mapEl" class="w-full h-full"></div>

    <!-- Subtle WMS Loading Pill -->
    <div
      v-if="wmsLoadingCount > 0 && !store.isPickingMapLocation"
      class="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-white border border-hairline text-ink text-[12px] font-medium px-3 py-1.5 rounded-full shadow-float flex items-center gap-1.5 pointer-events-none"
    >
      <span class="ms-icon !text-[16px] text-basalt animate-spin" aria-hidden="true">
        progress_activity
      </span>
      <span>Memuat layer WMS PVMBG...</span>
    </div>

    <!-- Map Pick Location Banner -->
    <div
      v-if="store.isPickingMapLocation"
      class="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-ink text-white text-[13px] font-medium px-4 py-2 rounded-full shadow-float flex items-center gap-3 whitespace-nowrap"
    >
      <span>Klik titik di peta Indonesia untuk cek zona siaga</span>
      <button
        type="button"
        class="px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[12px] font-semibold cursor-pointer"
        @click="store.cancelPickMapLocation()"
      >
        Batal
      </button>
    </div>

    <!-- Combined Top-Right "Layer & Legenda" Trigger (Icon-only on mobile, full pill on md+) + Segmented Popover -->
    <div
      :class="[
        'absolute top-[118px] md:top-[120px] ps-panel-transition flex flex-col items-end',
        store.legendOpen ? 'z-45' : 'z-25',
        rightControlsOffsetClass,
      ]"
    >
      <button
        type="button"
        aria-label="Buka kontrol Layer dan Legenda peta"
        :data-tip="store.legendOpen ? '' : 'Atur layer & peta dasar'"
        :aria-expanded="store.legendOpen"
        :class="[
          'ps-btn-tip ps-btn-tip--left relative w-11 h-11 md:w-auto md:h-10 md:px-3.5 rounded-full bg-white border shadow-float transition-colors flex items-center justify-center md:justify-start gap-2 cursor-pointer',
          store.legendOpen
            ? 'border-[#FEBC2C] ring-2 ring-[#FEBC2C]/25'
            : 'border-hairline hover:border-[#FEBC2C]',
        ]"
        @click="store.legendOpen = !store.legendOpen"
      >
        <span class="ms-icon !text-[20px] md:!text-[18px] text-[#B45309]" aria-hidden="true"
          >layers</span
        >
        <span class="hidden md:inline text-xs font-semibold text-ink">Layer &amp; Legenda</span>
        <span
          class="hidden md:flex min-w-[20px] h-5 px-1.5 rounded-md bg-[#FEF3C7] text-[#92400E] font-mono text-[11px] font-bold items-center justify-center tabular-nums"
        >
          {{ activeLayerCount }}
        </span>
        <span
          v-if="activeLayerCount > 0"
          class="md:hidden absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FEBC2C] text-zinc-900 font-mono text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs"
        >
          {{ activeLayerCount }}
        </span>
        <span
          :class="[
            'hidden md:inline-flex ms-icon !text-[16px] text-slatex transition-transform duration-150',
            store.legendOpen ? 'rotate-180' : '',
          ]"
          aria-hidden="true"
        >
          expand_more
        </span>
      </button>

      <!-- Compact Segmented Popover (w-252px) -->
      <div
        v-if="store.legendOpen"
        class="w-[252px] max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-236px)] md:max-h-[calc(100dvh-195px)] flex flex-col rounded-2xl bg-white border border-hairline shadow-float overflow-hidden mt-1.5"
      >
        <!-- Segmented Tab Switcher -->
        <div class="shrink-0 p-1 bg-[#F7F6F2] border-b border-hairline grid grid-cols-2 gap-1">
          <button
            type="button"
            class="py-1 rounded-lg text-[11.5px] inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
            :class="
              layerPopoverTab === 'layers'
                ? 'bg-white text-[#B45309] shadow-xs font-semibold'
                : 'text-slatex hover:text-ink font-medium'
            "
            @click="layerPopoverTab = 'layers'"
          >
            <span class="ms-icon !text-[14px]" aria-hidden="true">tune</span>
            <span>Layer</span>
          </button>
          <button
            type="button"
            class="py-1 rounded-lg text-[11.5px] inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
            :class="
              layerPopoverTab === 'legend'
                ? 'bg-white text-[#B45309] shadow-xs font-semibold'
                : 'text-slatex hover:text-ink font-medium'
            "
            @click="layerPopoverTab = 'legend'"
          >
            <span class="ms-icon !text-[14px]" aria-hidden="true">info</span>
            <span>Legenda</span>
          </button>
        </div>

        <!-- TAB 1: LAYER (Compact Peta Dasar 3 Kartu + Gunung Api + Bencana Lain) -->
        <div
          v-if="layerPopoverTab === 'layers'"
          class="flex-1 min-h-0 p-2 space-y-0.5 overflow-y-auto thin-scroll"
        >
          <!-- Seksi Peta Dasar (Satelit / Topografi / OSM) -->
          <div class="px-0.5 pb-2 mb-1.5 border-b border-[#E2E0D8]">
            <div class="text-[11px] font-bold text-[#434745] mb-1">Peta Dasar</div>
            <div class="grid grid-cols-3 gap-1">
              <button
                v-for="bm in BASEMAP_OPTIONS"
                :key="bm.key"
                type="button"
                :aria-pressed="store.activeBasemap === bm.key"
                :aria-label="`Pilih peta dasar ${bm.label}`"
                class="rounded-lg border p-1 flex flex-col items-center gap-0.5 transition-colors cursor-pointer"
                :class="
                  store.activeBasemap === bm.key
                    ? 'border-[#FEBC2C] bg-[#FEF9E7] text-[#92400E] font-bold'
                    : 'border-[#E2E0D8] bg-white text-[#434745] hover:border-[#FEBC2C]/60 font-medium'
                "
                @click="selectBasemap(bm.key)"
              >
                <span :class="['w-full h-1 rounded-full', bm.stripClass]" aria-hidden="true"></span>
                <span class="ms-icon !text-[15px]" aria-hidden="true">{{ bm.icon }}</span>
                <span class="text-[11px] leading-tight">{{ bm.label }}</span>
              </button>
            </div>
          </div>

          <button
            v-for="item in VOLCANO_LAYER_ITEMS"
            :key="item.key"
            type="button"
            role="switch"
            :aria-checked="!!store.layerState[item.key]"
            class="w-full px-2 py-1.5 rounded-lg hover:bg-[#F7F6F2] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            @click="handleToggleLayer(item.key)"
          >
            <span class="flex items-center gap-2 min-w-0">
              <span :class="['w-2 h-2 rounded-full shrink-0', item.dotClass]"></span>
              <span class="text-[11.5px] font-medium text-ink">{{ item.label }}</span>
            </span>
            <span
              class="relative w-8 h-[18px] rounded-full transition-colors duration-150 shrink-0"
              :class="store.layerState[item.key] ? 'bg-[#FEBC2C]' : 'bg-[#D4D1C7]'"
            >
              <span
                class="absolute top-[3px] left-[3px] w-3 h-3 rounded-full bg-white shadow-sm transition-transform duration-150"
                :class="store.layerState[item.key] ? 'translate-x-3.5' : 'translate-x-0'"
              ></span>
            </span>
          </button>

          <div class="my-1 border-t border-hairline"></div>

          <button
            v-for="item in OTHER_LAYER_ITEMS"
            :key="item.key"
            type="button"
            role="switch"
            :aria-checked="!!store.layerState[item.key]"
            class="w-full px-2 py-1.5 rounded-lg hover:bg-[#F7F6F2] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            @click="handleToggleLayer(item.key)"
          >
            <span class="flex items-center gap-2 min-w-0">
              <span :class="['w-2 h-2 rounded-full shrink-0', item.dotClass]"></span>
              <span class="text-[11.5px] font-medium text-ink">{{ item.label }}</span>
            </span>
            <span
              class="relative w-8 h-[18px] rounded-full transition-colors duration-150 shrink-0"
              :class="store.layerState[item.key] ? 'bg-[#FEBC2C]' : 'bg-[#D4D1C7]'"
            >
              <span
                class="absolute top-[3px] left-[3px] w-3 h-3 rounded-full bg-white shadow-sm transition-transform duration-150"
                :class="store.layerState[item.key] ? 'translate-x-3.5' : 'translate-x-0'"
              ></span>
            </span>
          </button>
        </div>

        <!-- TAB 2: LEGENDA -->
        <div
          v-else
          class="ps-legend-static p-2.5 space-y-2.5 max-h-[340px] overflow-y-auto thin-scroll text-[11px]"
        >
          <div class="space-y-1.5">
            <div class="font-bold text-ink">Tingkat Aktivitas</div>
            <div class="grid grid-cols-2 gap-1.5 font-semibold">
              <div class="flex items-center gap-1.5 px-1.5 py-1 rounded-lg bg-[#FEF3F2] text-lvl4">
                <span class="inline-flex shrink-0" v-html="LEGEND_SYMBOLS.v4"></span>
                <span>L4 Awas</span>
              </div>
              <div class="flex items-center gap-1.5 px-1.5 py-1 rounded-lg bg-[#FFF4E6] text-lvl3">
                <span class="inline-flex shrink-0" v-html="LEGEND_SYMBOLS.v3"></span>
                <span>L3 Siaga</span>
              </div>
              <div class="flex items-center gap-1.5 px-1.5 py-1 rounded-lg bg-[#FEFCE8] text-lvl2">
                <span class="inline-flex shrink-0" v-html="LEGEND_SYMBOLS.v2"></span>
                <span>L2 Waspada</span>
              </div>
              <div class="flex items-center gap-1.5 px-1.5 py-1 rounded-lg bg-[#ECFDF3] text-lvl1">
                <span class="inline-flex shrink-0" v-html="LEGEND_SYMBOLS.v1"></span>
                <span>L1 Normal</span>
              </div>
            </div>
          </div>

          <div class="pt-2 border-t border-hairline space-y-1.5">
            <div class="font-bold text-ink">Simbol Peta</div>
            <div class="grid grid-cols-2 gap-1.5 text-ink tabular-nums">
              <div class="flex items-center gap-1.5">
                <span
                  class="w-[19px] h-[19px] rounded-full border-2 border-dashed border-lvl3 bg-lvl3/15 shrink-0"
                ></span>
                <span>Radius Resmi</span>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="inline-flex shrink-0" v-html="LEGEND_SYMBOLS.cluster"></span>
                <span>Gugus L1</span>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="inline-flex shrink-0" v-html="LEGEND_SYMBOLS.landslide"></span>
                <span>Longsor</span>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="w-[19px] h-[19px] flex items-center justify-center shrink-0">
                  <span
                    class="w-2.5 h-2.5 rounded-full bg-[#DC2626] border-[1.5px] border-white shadow-xs"
                  ></span>
                </span>
                <span>Letusan (VEN)</span>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="inline-flex shrink-0" v-html="LEGEND_SYMBOLS.qMinor"></span>
                <span>Gempa M &lt;5</span>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="inline-flex shrink-0" v-html="LEGEND_SYMBOLS.qModerate"></span>
                <span>Gempa M 5–5.9</span>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="inline-flex shrink-0" v-html="LEGEND_SYMBOLS.qMajor"></span>
                <span>Gempa M ≥6</span>
              </div>
            </div>
          </div>

          <div class="pt-2 border-t border-hairline">
            <details
              v-if="activeWmsLegends.length"
              :open="activeWmsLegends.length === 1"
              class="group"
            >
              <summary
                class="cursor-pointer list-none flex items-center justify-between font-bold text-ink hover:text-[#B45309]"
              >
                <span>Skala Warna WMS ({{ activeWmsLegends.length }})</span>
                <span
                  class="ms-icon !text-[17px] text-slatex transition-transform group-open:rotate-180"
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </summary>
              <div class="mt-2 space-y-2">
                <div
                  v-for="leg in activeWmsLegends"
                  :key="leg.layer"
                  class="p-1.5 rounded-lg bg-[#F7F6F2] border border-hairline space-y-1"
                >
                  <div class="text-[11px] font-semibold text-ink">{{ leg.label }}</div>
                  <div
                    v-if="wmsLegendErrors[leg.layer]"
                    class="text-[11px] text-slatex italic bg-white rounded p-1.5 border border-hairline"
                  >
                    Legenda WMS tidak termuat.
                  </div>
                  <div v-else class="bg-white rounded p-1 border border-hairline">
                    <img
                      :src="leg.url"
                      :alt="leg.label"
                      class="max-w-full max-h-32 object-contain"
                      loading="lazy"
                      @error="wmsLegendErrors[leg.layer] = true"
                    />
                  </div>
                </div>
              </div>
            </details>
            <p v-else class="text-[11px] text-slatex leading-snug">
              Nyalakan KRB, Longsor, Gempa, atau Tsunami untuk melihat skala warna PVMBG.
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Standalone Centered Auto-Dismiss Layer Toasts -->
    <div
      :class="[
        'absolute left-1/2 -translate-x-1/2 z-25 flex flex-col items-center pointer-events-none max-w-[calc(100%-7.5rem)]',
        'top-14 lg:top-auto lg:bottom-3',
      ]"
    >
      <TransitionGroup
        name="layer-toast"
        tag="div"
        class="flex flex-col-reverse items-center gap-1.5 w-full pointer-events-none"
      >
        <div
          v-for="toast in layerToasts"
          :key="toast.id"
          class="pointer-events-auto bg-white/95 backdrop-blur-sm border border-[#E2E0D8] text-ink text-[11.5px] leading-snug px-3 py-1.5 rounded-xl shadow-float flex items-center gap-2 max-w-full"
          @mouseenter="pauseLayerToast(toast.id)"
          @mouseleave="resumeLayerToast(toast.id)"
        >
          <span :class="['w-2 h-2 rounded-full shrink-0', toast.dotColor]"></span>
          <span class="min-w-0 truncate">
            <strong class="font-bold text-[#1C1F1D]">{{ toast.title }}</strong>
            <span class="text-[#434745]">: {{ toast.desc }}</span>
          </span>
          <button
            type="button"
            :aria-label="`Tutup notifikasi ${toast.label}`"
            title="Tutup"
            class="text-slatex hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
            @click="dismissLayerToast(toast.id)"
          >
            <span class="ms-icon !text-[15px]" aria-hidden="true">close</span>
          </button>
        </div>
      </TransitionGroup>
    </div>

    <!-- Vertical North Compass, GPS, Reset & Zoom Stack (Top-Right below Layer trigger on <1024px, Bottom-Right on >=1024px) -->
    <div
      :class="[
        'absolute z-20 flex flex-col gap-1.5 ps-panel-transition',
        'top-[170px] md:top-[172px] lg:top-auto lg:bottom-3',
        rightControlsOffsetClass,
      ]"
    >
      <!-- Indikator Kompas Arah Utara (U) Minimalis -->
      <div
        role="img"
        aria-label="Penunjuk arah Utara di atas"
        tabindex="0"
        data-tip="Utara di atas (U / T / S / B)"
        class="ps-btn-tip ps-btn-tip--left w-11 h-11 md:w-9 md:h-9 rounded-full bg-white border border-[#E2E0D8] shadow-float flex flex-col items-center justify-center select-none"
      >
        <svg viewBox="0 0 28 28" class="w-6 h-6" aria-hidden="true">
          <text
            x="14"
            y="7.5"
            text-anchor="middle"
            font-size="7.5"
            font-weight="800"
            fill="#181A19"
            font-family="'JetBrains Mono', monospace"
          >
            U
          </text>
          <polygon points="14,9.5 10.5,18 14,16.5 17.5,18" fill="#B42318" />
          <polygon points="14,25.5 10.5,18 14,19.5 17.5,18" fill="#C4C7C4" />
          <circle cx="14" cy="18" r="1.2" fill="#FFFFFF" />
        </svg>
      </div>
      <button
        type="button"
        aria-label="Deteksi lokasi GPS saya"
        data-tip="Lokasi GPS saya"
        :disabled="store.gpsLocating"
        :class="
          store.selectedArea?.id === 'custom-map-point' && store.selectedArea?.sourceType === 'gps'
            ? 'ps-btn-tip ps-btn-tip--left w-11 h-11 md:w-9 md:h-9 rounded-full bg-basalt text-zinc-900 border border-basalt shadow-float flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60'
            : 'ps-btn-tip ps-btn-tip--left w-11 h-11 md:w-9 md:h-9 rounded-full bg-white border border-hairline shadow-float flex items-center justify-center text-ink hover:bg-paper transition-colors cursor-pointer disabled:opacity-60'
        "
        @click="store.locateMyGpsInDesaTab()"
      >
        <span
          :class="['ms-icon !text-[20px]', store.gpsLocating ? 'animate-spin' : '']"
          aria-hidden="true"
        >
          {{ store.gpsLocating ? 'progress_activity' : 'my_location' }}
        </span>
      </button>

      <button
        type="button"
        aria-label="Reset peta dan hapus titik lokasi"
        data-tip="Reset peta"
        class="ps-btn-tip ps-btn-tip--left w-11 h-11 md:w-9 md:h-9 rounded-full bg-white border border-hairline shadow-float flex items-center justify-center text-ink hover:bg-paper transition-colors cursor-pointer"
        @click="store.resetMapView()"
      >
        <span class="ms-icon !text-[20px]" aria-hidden="true">restart_alt</span>
      </button>

      <div class="bg-white border border-hairline rounded-full shadow-float flex flex-col text-ink">
        <button
          type="button"
          aria-label="Perbesar peta"
          data-tip="Perbesar peta"
          class="ps-btn-tip ps-btn-tip--left w-11 h-11 md:w-9 md:h-9 rounded-t-full flex items-center justify-center hover:bg-paper border-b border-hairline cursor-pointer"
          @click="store.zoomMap(1)"
        >
          <span class="ms-icon !text-[20px]" aria-hidden="true">add</span>
        </button>
        <button
          type="button"
          aria-label="Perkecil peta"
          data-tip="Perkecil peta"
          class="ps-btn-tip ps-btn-tip--left w-11 h-11 md:w-9 md:h-9 rounded-b-full flex items-center justify-center hover:bg-paper cursor-pointer"
          @click="store.zoomMap(-1)"
        >
          <span class="ms-icon !text-[20px]" aria-hidden="true">remove</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.layer-toast-enter-active,
.layer-toast-leave-active {
  transition:
    opacity 180ms ease,
    transform 180ms ease;
}

.layer-toast-move {
  transition: transform 180ms ease;
}

.layer-toast-enter-from,
.layer-toast-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

@media (prefers-reduced-motion: reduce) {
  .layer-toast-enter-active,
  .layer-toast-leave-active,
  .layer-toast-move {
    transition: none;
  }
}
</style>
