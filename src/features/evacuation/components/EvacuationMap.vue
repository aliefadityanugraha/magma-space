<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import '@/features/information/styles/information.css'
import EduIcon from '@/features/education/components/EduIcon.vue'
import { WMS_PUBLIC_URL, WMS_LAYERS, WMS_LAYER_LABELS, getWmsLegendUrl } from '@/shared/api'
import {
  buildVolcanoMarkerIcon,
  getVolcanoPinSize,
} from '@/features/information/utils/mapMarkerIcons'

const BASEMAP_STORAGE_KEY = 'petaSiagaBasemap'
const VALID_BASEMAPS = new Set(['satellite', 'topo', 'osm'])

const BASE_PAN_BOUNDS = [
  [-16.5, 86.0],
  [12.5, 150.0],
]
const INDONESIA_FIT_BOUNDS = [
  [-11.0, 95.0],
  [6.0, 141.0],
]
const WMS_INDONESIA_BOUNDS = [
  [-11.5, 94.5],
  [6.5, 141.5],
]

// Konfigurasi 3 Peta Dasar selaras dengan InformationMapCanvas.vue
const BASEMAP_CONFIGS = {
  satellite: {
    key: 'satellite',
    label: 'Satelit',
    icon: 'satellite_alt',
    stripClass: 'bg-[#163A32]',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    options: {
      tileSize: 256,
      minZoom: 5,
      maxZoom: 17,
      maxNativeZoom: 18,
      noWrap: true,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 4,
      zIndex: 1,
    },
    bg: '#0B2239',
    attribution: '© Esri, Maxar, Earthstar Geographics · PVMBG WMS',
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
      minZoom: 5,
      maxZoom: 17,
      maxNativeZoom: 15,
      noWrap: true,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 4,
      zIndex: 1,
    },
    bg: '#E9ECE6',
    attribution: '© OpenTopoMap (CC-BY-SA) · © OpenStreetMap · PVMBG WMS',
  },
  osm: {
    key: 'osm',
    label: 'OSM',
    icon: 'map',
    stripClass: 'bg-[#E9EFEA]',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      tileSize: 256,
      minZoom: 5,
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
    attribution: '© OpenStreetMap contributors (ODbL) · PVMBG WMS',
  },
}

const BASEMAP_OPTIONS = [BASEMAP_CONFIGS.satellite, BASEMAP_CONFIGS.topo, BASEMAP_CONFIGS.osm]
const TILE_ERROR_THRESHOLD = 6
const TILE_ERROR_WINDOW_MS = 5000

function loadSavedBasemap() {
  try {
    const saved = window?.localStorage?.getItem(BASEMAP_STORAGE_KEY)
    return VALID_BASEMAPS.has(saved) ? saved : 'satellite'
  } catch {
    return 'satellite'
  }
}

const props = defineProps({
  assemblyPoints: { type: Array, default: () => [] },
  volcanoes: { type: Array, default: () => [] },
  publicZones: { type: Array, default: () => [] },
  peerLocations: { type: Array, default: () => [] },
  activeShare: { type: Object, default: null },
  selectedPointId: { type: String, default: null },
  userCoords: { type: Object, default: null },
  originCoords: { type: Object, default: null },
  originSource: { type: String, default: 'simulated' }, // 'gps' | 'simulated'
  activeRoute: { type: Object, default: null },
  pickMode: { type: Boolean, default: false },
  hasRightPanel: { type: Boolean, default: false },
})

const emit = defineEmits(['select-point', 'map-pick', 'map-interact'])

const mapHostRef = ref(null)
const showLayerPopover = ref(false)
const layerPopoverTab = ref('layers') // 'layers' | 'legend'
const activeBasemap = ref(loadSavedBasemap())
const wmsLoadingCount = ref(0)
const wmsLegendErrors = ref({})

// State toggle layer (Evakuasi + PVMBG WMS selaras dengan Peta Informasi)
const layerState = ref({
  assembly: true,
  volcanoes: true,
  peers: true,
  zones: true,
  krb: true,
  radius: false,
  landslide: false,
  quake: false,
  tsunami: false,
})

const EVAC_LAYER_CONTROLS = [
  { key: 'assembly', label: 'Titik Kumpul & Estimasi', dotClass: 'bg-emerald-600' },
  { key: 'volcanoes', label: 'Puncak Gunung Api & Label', dotClass: 'bg-red-600' },
  { key: 'peers', label: 'Lokasi Live Warga / Keluarga', dotClass: 'bg-rose-600' },
  {
    key: 'zones',
    label: 'Zona Agregat Warga (UU PDP)',
    dotClass: 'border border-dashed border-orange-600 bg-orange-400/35',
  },
]

const HAZARD_LAYER_CONTROLS = [
  { key: 'krb', label: 'KRB Gunungapi (PVMBG)', dotClass: 'bg-rose-600' },
  {
    key: 'radius',
    label: 'Zona Rekomendasi GA',
    dotClass: 'border-2 border-dashed border-amber-600 bg-amber-400/20',
  },
  { key: 'landslide', label: 'Kerentanan Gerakan Tanah', dotClass: 'bg-amber-600' },
  { key: 'quake', label: 'KRB Gempabumi', dotClass: 'bg-sky-600' },
  { key: 'tsunami', label: 'KRB & Potensi Tsunami', dotClass: 'bg-cyan-600' },
]

const activeLayerCount = computed(() => Object.values(layerState.value).filter(Boolean).length)

let map = null
let currentTileLayer = null
let resizeObserver = null
let zoneLayer = null
let volcanoLayer = null
let pointLayer = null
let peerLayer = null
let routeLayer = null
let userLayer = null
let wmsLayerMap = {}

const VOLCANO_LEVEL_COLOR = {
  4: '#dc2626',
  3: '#ea580c',
  2: '#d97706',
  1: '#0f766e',
}

const VOLCANO_LEVEL_LABEL = {
  4: 'Level IV (Awas)',
  3: 'Level III (Siaga)',
  2: 'Level II (Waspada)',
  1: 'Level I (Normal)',
}
let basemapTileErrorTimestamps = []
const fallbackTriggeredForBasemap = new Set()

const CAPACITY_COLOR = {
  available: '#059669',
  limited: '#d97706',
  full: '#dc2626',
}

const LIVE_STATUS_COLOR = {
  SOS: '#dc2626',
  EVACUATING: '#d97706',
  SHARING: '#0284c7',
}

const LIVE_STATUS_LABEL = {
  SOS: 'SOS Darurat',
  EVACUATING: 'Sedang Evakuasi',
  SHARING: 'Berbagi Lokasi',
}

function createPmbgiWmsLayer(layerName, zIndex = 10, opacity = 0.65) {
  const layer = L.tileLayer.wms(WMS_PUBLIC_URL, {
    layers: layerName,
    format: 'image/png',
    transparent: true,
    version: '1.1.1',
    tiled: true,
    tileSize: 256,
    minNativeZoom: 7,
    maxNativeZoom: 12,
    updateWhenIdle: true,
    updateWhenZooming: false,
    keepBuffer: 4,
    noWrap: true,
    bounds: WMS_INDONESIA_BOUNDS,
    opacity,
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

const WMS_LAYER_DEFINITIONS = {
  krb: [{ name: WMS_LAYERS.KRB_GUNUNGAPI, zIndex: 10, opacity: 0.65 }],
  radius: [{ name: WMS_LAYERS.ZONA_REKOMENDASI_GA, zIndex: 11, opacity: 0.65 }],
  landslide: [{ name: WMS_LAYERS.GERAKAN_TANAH, zIndex: 10, opacity: 0.5 }],
  quake: [{ name: WMS_LAYERS.KRB_GEMPA, zIndex: 10, opacity: 0.5 }],
  tsunami: [
    { name: WMS_LAYERS.KRB_TSUNAMI, zIndex: 10, opacity: 0.62 },
    { name: WMS_LAYERS.POTENSI_TSUNAMI, zIndex: 10, opacity: 0.62 },
  ],
}

function initWmsLayers() {
  wmsLayerMap = {}
  Object.entries(WMS_LAYER_DEFINITIONS).forEach(([key, defs]) => {
    wmsLayerMap[key] = defs.map(({ name, zIndex, opacity }) => ({
      name,
      zIndex,
      layer: createPmbgiWmsLayer(name, zIndex, opacity),
    }))
  })
}

const activeWmsLegends = computed(() => {
  const result = []
  Object.entries(WMS_LAYER_DEFINITIONS).forEach(([stateKey, entries]) => {
    if (!layerState.value[stateKey]) return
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

function applyBasemap(key) {
  if (!map) return
  const cfg = BASEMAP_CONFIGS[key] || BASEMAP_CONFIGS.satellite
  if (currentTileLayer) {
    map.removeLayer(currentTileLayer)
    currentTileLayer = null
  }
  basemapTileErrorTimestamps = []
  if (mapHostRef.value) {
    mapHostRef.value.style.backgroundColor = cfg.bg
  }

  const tileLayer = L.tileLayer(cfg.url, {
    ...cfg.options,
    attribution: cfg.attribution,
  })

  // Auto-fallback ke OSM bila tile Satelit/Topografi gagal beruntun (identik dengan InformationMapCanvas)
  tileLayer.on('tileerror', () => {
    if (cfg.key === 'osm' || fallbackTriggeredForBasemap.has(cfg.key)) return
    const now = Date.now()
    basemapTileErrorTimestamps = basemapTileErrorTimestamps.filter(
      (ts) => now - ts <= TILE_ERROR_WINDOW_MS,
    )
    basemapTileErrorTimestamps.push(now)
    if (basemapTileErrorTimestamps.length >= TILE_ERROR_THRESHOLD) {
      fallbackTriggeredForBasemap.add(cfg.key)
      selectBasemap('osm')
    }
  })

  tileLayer.addTo(map)
  tileLayer.bringToBack()
  currentTileLayer = tileLayer
  syncWmsAndVectorVisibility()
}

function selectBasemap(key) {
  if (!VALID_BASEMAPS.has(key)) return
  activeBasemap.value = key
  try {
    window?.localStorage?.setItem(BASEMAP_STORAGE_KEY, key)
  } catch {
    // Abaikan error storage
  }
  applyBasemap(key)
}

function toggleLayer(key) {
  layerState.value = {
    ...layerState.value,
    [key]: !layerState.value[key],
  }
  syncWmsAndVectorVisibility()
}

function syncWmsAndVectorVisibility() {
  if (!map) return
  Object.entries(wmsLayerMap).forEach(([key, entries]) => {
    const on = Boolean(layerState.value[key])
    entries.forEach(({ layer, zIndex }) => {
      if (on) {
        if (!map.hasLayer(layer)) {
          layer.addTo(map)
        }
        layer.setZIndex(zIndex)
        layer.bringToFront()
        layer.redraw()
      } else if (map.hasLayer(layer)) {
        map.removeLayer(layer)
      }
    })
  })

  if (zoneLayer) {
    if (layerState.value.zones) {
      if (!map.hasLayer(zoneLayer)) map.addLayer(zoneLayer)
    } else if (map.hasLayer(zoneLayer)) {
      map.removeLayer(zoneLayer)
    }
  }
  if (pointLayer) {
    if (layerState.value.assembly) {
      if (!map.hasLayer(pointLayer)) map.addLayer(pointLayer)
    } else if (map.hasLayer(pointLayer)) {
      map.removeLayer(pointLayer)
    }
  }
  if (volcanoLayer) {
    if (layerState.value.volcanoes) {
      if (!map.hasLayer(volcanoLayer)) map.addLayer(volcanoLayer)
    } else if (map.hasLayer(volcanoLayer)) {
      map.removeLayer(volcanoLayer)
    }
  }
  if (peerLayer) {
    if (layerState.value.peers) {
      if (!map.hasLayer(peerLayer)) map.addLayer(peerLayer)
    } else if (map.hasLayer(peerLayer)) {
      map.removeLayer(peerLayer)
    }
  }
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function createAssemblyIcon(point, isSelected) {
  const isEstimate = point.sourceType === 'MAGMA_SAFE_RADIUS_ESTIMATE'
  const color = isEstimate ? '#0284c7' : CAPACITY_COLOR[point.capacityStatus] || '#059669'
  const border = isEstimate ? '2.5px dashed #ffffff' : '2.5px solid #ffffff'
  const glyph = isEstimate ? 'E' : 'K'
  const ring = isSelected
    ? 'box-shadow:0 0 0 4px rgba(2,132,199,0.42),0 6px 14px rgba(15,23,42,0.3);transform:scale(1.12);'
    : 'box-shadow:0 3px 8px rgba(15,23,42,0.28);'
  const distTag = Number.isFinite(Number(point.distKm)) ? ` • ${point.distKm} km` : ''
  const selectedPill = isSelected
    ? `<div style="position:absolute;top:34px;left:50%;transform:translateX(-50%);white-space:nowrap;max-width:190px;overflow:hidden;text-overflow:ellipsis;background:rgba(15,23,42,0.92);color:#ffffff;padding:2px 8px;border-radius:9999px;font-size:10px;font-weight:700;border:1px solid rgba(255,255,255,0.25);box-shadow:0 3px 10px rgba(15,23,42,0.3);pointer-events:none;">${escapeHtml(point.name)}${distTag}</div>`
    : ''
  return L.divIcon({
    className: 'evac-point-marker',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="position:relative;width:30px;height:30px;"><div style="width:30px;height:30px;border-radius:9999px;background:${color};border:${border};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:12px;transition:transform 0.2s ease;${ring}">${glyph}</div>${selectedPill}</div>`,
  })
}

function createLiveLocationIcon(status, isSelf = false) {
  const color = LIVE_STATUS_COLOR[status] || '#0284c7'
  const label = status === 'SOS' ? '!' : isSelf ? '●' : 'P'
  const pulse =
    status === 'SOS' || isSelf
      ? `<span class="evac-pulse-ring" style="border-color:${color};"></span>`
      : ''
  return L.divIcon({
    className: 'evac-live-marker',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">${pulse}<div style="position:relative;z-index:2;width:22px;height:22px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.32);display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:800;font-size:11px;">${label}</div></div>`,
  })
}

function renderZones() {
  if (!zoneLayer) return
  zoneLayer.clearLayers()

  // UU PDP: Hanya agregat kebutuhan evakuasi per desa/zona (tanpa identitas & koordinat individu)
  props.publicZones.forEach((zone) => {
    const isHigh = zone.priority === 'high'
    const circle = L.circle([zone.centerLat, zone.centerLng], {
      radius: zone.radiusMeters || 1200,
      color: isHigh ? '#ea580c' : '#d97706',
      weight: 1.8,
      dashArray: '4 4',
      fillColor: isHigh ? '#f97316' : '#f59e0b',
      fillOpacity: isHigh ? 0.24 : 0.16,
    })
    const sosLine =
      Number(zone.sosCount) > 0
        ? `<br/><span style="color:#dc2626;font-weight:700">Laporan SOS aktif: ${zone.sosCount}</span>`
        : ''
    circle.bindTooltip(
      `<div style="font-size:11px;line-height:1.35"><strong>${escapeHtml(zone.zoneName)}</strong><br/>Estimasi kebutuhan agregat: <strong>${zone.needCount} warga</strong>${sosLine}<br/><span style="color:#64748b">Data anonim per zona (UU PDP)</span></div>`,
      { direction: 'top', sticky: true },
    )
    circle.addTo(zoneLayer)
  })
}

function renderVolcanoes() {
  if (!volcanoLayer) return
  volcanoLayer.clearLayers()
  if (!Array.isArray(props.volcanoes) || !props.volcanoes.length) return

  props.volcanoes.forEach((v, idx) => {
    const lat = Number(v.lat)
    const lng = Number(v.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

    const level = Math.min(4, Math.max(1, Number(v.level) || 1))
    const color = VOLCANO_LEVEL_COLOR[level] || '#0f766e'
    const levelLabel = VOLCANO_LEVEL_LABEL[level] || `Level ${level}`
    const isNearest = idx === 0 && v.distKm !== null

    // Lingkaran batas radius bahaya putus-putus untuk gunung terdekat atau Level >= 2
    if (isNearest || level >= 2) {
      const radiusMeters = Math.max(1500, Number(v.krbRadiusKm || v.radiusKm || 5) * 1000)
      L.circle([lat, lng], {
        radius: radiusMeters,
        color,
        weight: isNearest ? 2 : 1.4,
        dashArray: '6 5',
        fillColor: color,
        fillOpacity: level >= 3 ? 0.1 : 0.05,
        interactive: false,
      }).addTo(volcanoLayer)
    }

    const isLowZoom = map ? map.getZoom() <= 6 : false
    const pinSize = getVolcanoPinSize(level, isLowZoom, isNearest)
    const distTag = v.distKm !== null ? ` · ±${v.distKm} km` : ''
    const selectedLabelHtml = isNearest
      ? `<span style="position:absolute;left:${pinSize + 8}px;top:50%;transform:translateY(-50%);background:#ffffff;border:1px solid #E2E0D8;color:#181A19;font:700 11.5px/1 'Plus Jakarta Sans',sans-serif;padding:4px 8px;border-radius:8px;box-shadow:0 3px 10px rgba(24,26,25,.16);white-space:nowrap;pointer-events:none;display:inline-flex;align-items:center;">${escapeHtml(v.name)}<span style="color:${color};font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;margin-left:5px;padding-left:5px;border-left:1px solid #E2E0D8;">${distTag.replace(/^ · /, '')}</span></span>`
      : ''

    const icon = buildVolcanoMarkerIcon(L, {
      status: level,
      isLowZoom,
      isSelected: isNearest,
      hasRecentVen: level >= 3,
      selectedLabelHtml,
    })

    const distLine =
      v.distKm !== null
        ? `<br/><span style="color:#0284c7;font-weight:700">Jarak: ±${v.distKm} km dari Lokasi Saya</span>`
        : ''

    L.marker([lat, lng], { icon, zIndexOffset: isNearest ? 500 : 200 })
      .bindTooltip(
        `<div style="font-size:11px;line-height:1.35"><strong>${escapeHtml(v.name)}</strong><br/><span style="color:${color};font-weight:700">${levelLabel}</span> · Radius KRB ±${v.krbRadiusKm || v.radiusKm} km${distLine}</div>`,
        { direction: 'top', offset: [0, -12] },
      )
      .addTo(volcanoLayer)
  })
}

function renderAssemblyPoints() {
  if (!pointLayer) return
  pointLayer.clearLayers()

  props.assemblyPoints.forEach((point) => {
    const isSelected = point.id === props.selectedPointId
    const marker = L.marker([point.lat, point.lng], {
      icon: createAssemblyIcon(point, isSelected),
    })
    marker.on('click', (e) => {
      L.DomEvent.stopPropagation(e)
      emit('select-point', point.id)
    })
    const sourceLabel =
      point.sourceType === 'MAGMA_SAFE_RADIUS_ESTIMATE'
        ? 'Estimasi Luar Radius MAGMA'
        : point.verifiedBy || 'Titik Kumpul'
    const distLine = Number.isFinite(Number(point.distKm))
      ? `<br/><span style="color:#0284c7;font-weight:700">Jarak: ${point.distKm} km dari Lokasi Saya</span>`
      : ''
    marker.bindTooltip(
      `<div style="font-size:11px;line-height:1.35"><strong>${escapeHtml(point.name)}</strong>${distLine}<br/><span style="color:#64748b">${escapeHtml(sourceLabel)}</span></div>`,
      { direction: 'top', offset: [0, -15] },
    )
    marker.addTo(pointLayer)
  })
}

function renderPeerLocations() {
  if (!peerLayer) return
  peerLayer.clearLayers()
  if (!Array.isArray(props.peerLocations) || !props.peerLocations.length) return

  // Kumpulkan posisi layar marker yang sudah menempati label (dimulai dari Lokasi Saya di sisi 'top')
  const placedLabels = []
  const selfOrigin = props.userCoords || props.originCoords
  if (
    map &&
    selfOrigin &&
    Number.isFinite(Number(selfOrigin.lat)) &&
    Number.isFinite(Number(selfOrigin.lng))
  ) {
    const pt = map.latLngToContainerPoint([Number(selfOrigin.lat), Number(selfOrigin.lng)])
    placedLabels.push({ x: pt.x, y: pt.y, pos: 'top' })
  }

  const POS_OFFSETS = {
    top: { dx: 0, dy: -26 },
    bottom: { dx: 0, dy: 28 },
    left: { dx: -72, dy: 0 },
    right: { dx: 72, dy: 0 },
  }
  const CANDIDATE_POS = ['top', 'bottom', 'left', 'right']

  function pickLabelPlacement(pt) {
    if (!pt) return { labelPos: 'top', staggerPx: 0 }
    for (const pos of CANDIDATE_POS) {
      const off = POS_OFFSETS[pos]
      const cx = pt.x + off.dx
      const cy = pt.y + off.dy
      const collides = placedLabels.some((other) => {
        const oOff = POS_OFFSETS[other.pos] || POS_OFFSETS.top
        const ox = other.x + oOff.dx
        const oy = other.y + oOff.dy + (other.staggerPx || 0)
        return Math.abs(cx - ox) < 118 && Math.abs(cy - oy) < 28
      })
      if (!collides) {
        return { labelPos: pos, staggerPx: 0 }
      }
    }
    // Jika 4 arah penuh di titik yang sangat padat, geser vertikal bertingkat di sisi bawah
    const bottomCount = placedLabels.filter(
      (o) => Math.abs(o.x - pt.x) < 118 && Math.abs(o.y - pt.y) < 60 && o.pos === 'bottom',
    ).length
    return { labelPos: 'bottom', staggerPx: (bottomCount + 1) * 24 }
  }

  props.peerLocations.forEach((peer) => {
    const lat = Number(peer.lat)
    const lng = Number(peer.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

    const status = LIVE_STATUS_COLOR[peer.status] ? peer.status : 'SHARING'
    const statusLabel = LIVE_STATUS_LABEL[status] || 'Berbagi Lokasi'
    const updatedStr = peer.updatedAt
      ? new Date(peer.updatedAt).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : ''
    const noteHtml = peer.note
      ? `<br/><span style="color:#334155">"${escapeHtml(peer.note)}"</span>`
      : ''

    const color = LIVE_STATUS_COLOR[status] || '#0284c7'
    const shortName = String(peer.displayName || 'Warga')
      .trim()
      .slice(0, 18)
    const pillLabel = status === 'SOS' ? `SOS • ${shortName}` : shortName

    const screenPt = map ? map.latLngToContainerPoint([lat, lng]) : null
    const { labelPos, staggerPx } = pickLabelPlacement(screenPt)
    if (screenPt) {
      placedLabels.push({ x: screenPt.x, y: screenPt.y, pos: labelPos, staggerPx })
    }

    const marker = L.marker([lat, lng], {
      icon: createOriginMarkerIcon({
        label: pillLabel,
        color,
        pulse: status === 'SOS',
        glyph: status === 'SOS' ? '!' : 'P',
        labelPos,
        staggerPx,
      }),
      zIndexOffset: status === 'SOS' ? 820 : 650,
    })
    marker.bindTooltip(
      `<div style="font-size:11px;line-height:1.4"><strong>${escapeHtml(peer.displayName || 'Warga')}</strong> · <span style="color:${color};font-weight:700">${statusLabel}</span>${noteHtml}<br/><span style="color:#64748b">Akurasi ±${Math.round(Number(peer.accuracy || 20))} m${updatedStr ? ` • ${updatedStr}` : ''}</span></div>`,
      { direction: 'top', offset: [0, -24] },
    )
    marker.addTo(peerLayer)
  })
}

function createOriginMarkerIcon({
  label,
  color,
  pulse = true,
  glyph = '●',
  labelPos = 'top',
  staggerPx = 0,
}) {
  const ring = pulse ? `<span class="evac-pulse-ring" style="border-color:${color};"></span>` : ''
  let labelPosCss = `top:${-25 - staggerPx}px;left:50%;transform:translateX(-50%);`
  if (labelPos === 'bottom') {
    labelPosCss = `top:${30 + staggerPx}px;left:50%;transform:translateX(-50%);`
  } else if (labelPos === 'left') {
    labelPosCss = `top:50%;right:32px;transform:translateY(-50%);`
  } else if (labelPos === 'right') {
    labelPosCss = `top:50%;left:32px;transform:translateY(-50%);`
  }
  return L.divIcon({
    className: 'evac-origin-marker',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">${ring}<div style="position:relative;z-index:2;width:20px;height:20px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.38);display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:800;font-size:9px;">${glyph}</div><div style="position:absolute;${labelPosCss}white-space:nowrap;background:${color};color:#ffffff;padding:2px 8px;border-radius:9999px;font-size:10px;font-weight:800;border:1.5px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.32);pointer-events:none;">${escapeHtml(label)}</div></div>`,
  })
}

function renderUserCoords() {
  if (!userLayer) return
  userLayer.clearLayers()

  const activeOrigin = props.userCoords || props.originCoords
  if (!activeOrigin) return

  const lat = Number(activeOrigin.lat)
  const lng = Number(activeOrigin.lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

  const share = props.activeShare
  if (share) {
    const status = LIVE_STATUS_COLOR[share.status] ? share.status : 'SHARING'
    const color = LIVE_STATUS_COLOR[status]
    const accuracyMeters = Math.min(2000, Math.max(15, Number(share.accuracy || 25)))

    L.circle([lat, lng], {
      radius: accuracyMeters,
      color,
      weight: 1.4,
      fillColor: color,
      fillOpacity: 0.14,
    }).addTo(userLayer)

    const updatedStr = share.lastUpdatedAt
      ? new Date(share.lastUpdatedAt).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : ''

    L.marker([lat, lng], {
      icon: createOriginMarkerIcon({
        label: 'Lokasi Saya (Live)',
        color,
        pulse: true,
        glyph: status === 'SOS' ? '!' : '●',
      }),
      zIndexOffset: 900,
    })
      .bindTooltip(
        `<div style="font-size:11px;line-height:1.4"><strong>Lokasi Saya</strong> · <span style="color:${color};font-weight:700">${LIVE_STATUS_LABEL[status]}</span><br/><span style="color:#475569">${lat.toFixed(5)}, ${lng.toFixed(5)}</span><br/><span style="color:#64748b">Akurasi ±${Math.round(accuracyMeters)} m${updatedStr ? ` • ${updatedStr}` : ''}</span></div>`,
        { direction: 'top', offset: [0, -24] },
      )
      .addTo(userLayer)
    return
  }

  const acc = Number(activeOrigin.accuracy)
  if (Number.isFinite(acc) && acc > 0) {
    L.circle([lat, lng], {
      radius: Math.min(1500, Math.max(20, acc)),
      color: '#0284c7',
      weight: 1.2,
      fillColor: '#38bdf8',
      fillOpacity: 0.14,
    }).addTo(userLayer)
  }

  const accLine = Number.isFinite(acc)
    ? `<br/><span style="color:#64748b">Akurasi GPS ±${Math.round(acc)} m</span>`
    : ''

  L.marker([lat, lng], {
    icon: createOriginMarkerIcon({
      label: 'Lokasi Saya',
      color: '#0284c7',
      pulse: true,
      glyph: '●',
    }),
    zIndexOffset: 900,
  })
    .bindTooltip(
      `<div style="font-size:11px;line-height:1.35"><strong>Lokasi Saya</strong><br/><span style="color:#475569">${lat.toFixed(5)}, ${lng.toFixed(5)}</span>${accLine}</div>`,
      { direction: 'top', offset: [0, -24] },
    )
    .addTo(userLayer)
}

function renderRoute() {
  if (!routeLayer) return
  routeLayer.clearLayers()
  const route = props.activeRoute
  if (!route?.coords?.length) return

  const isOffline = route.mode === 'offline_estimate'
  // Outer halo agar garis rute tetap kontras di atas peta Satelit maupun OSM
  L.polyline(route.coords, {
    color: '#ffffff',
    weight: 8,
    opacity: 0.72,
    dashArray: isOffline ? '8 8' : undefined,
  }).addTo(routeLayer)

  const polyline = L.polyline(route.coords, {
    color: isOffline ? '#0284c7' : '#059669',
    weight: 4.5,
    opacity: 0.96,
    dashArray: isOffline ? '8 8' : undefined,
  })
  polyline.addTo(routeLayer)

  if (map) {
    map.stop()
    const bounds = polyline.getBounds()
    const activeOrigin = props.userCoords || props.originCoords
    if (
      activeOrigin &&
      Number.isFinite(Number(activeOrigin.lat)) &&
      Number.isFinite(Number(activeOrigin.lng))
    ) {
      bounds.extend([Number(activeOrigin.lat), Number(activeOrigin.lng)])
    }
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768
    if (route.distanceKm <= 120) {
      map.flyToBounds(bounds, {
        paddingTopLeft: isDesktop ? [400, 105] : [48, 105],
        paddingBottomRight: isDesktop ? [430, 110] : [48, 250],
        maxZoom: 14,
        duration: 0.65,
      })
    } else {
      map.fitBounds(bounds, {
        paddingTopLeft: isDesktop ? [400, 105] : [48, 105],
        paddingBottomRight: isDesktop ? [430, 110] : [48, 250],
        animate: true,
      })
    }
  }
}

function zoomIn() {
  map?.zoomIn()
}

function zoomOut() {
  map?.zoomOut()
}

function focusPoint(point) {
  if (!map || !point) return
  map.stop()
  map.flyTo([point.lat, point.lng], 13, { duration: 0.65 })
}

function focusCoords({ lat, lng, zoom = 14 } = {}) {
  if (!map || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return
  map.stop()
  map.flyTo([Number(lat), Number(lng)], zoom, { duration: 0.65 })
}

function fitIndonesia() {
  if (!map) return
  map.stop()
  map.fitBounds(INDONESIA_FIT_BOUNDS, { padding: [48, 48], animate: true })
}

function closePopovers() {
  showLayerPopover.value = false
}

defineExpose({ focusPoint, focusCoords, fitIndonesia, closePopovers })

onMounted(() => {
  if (!mapHostRef.value) return

  map = L.map(mapHostRef.value, {
    center: [-7.655, 110.445],
    zoom: 12,
    minZoom: 5,
    maxZoom: 17,
    zoomSnap: 1,
    zoomDelta: 1,
    maxBounds: BASE_PAN_BOUNDS,
    maxBoundsViscosity: 0.85,
    zoomControl: false,
  })

  initWmsLayers()
  applyBasemap(activeBasemap.value)

  zoneLayer = L.layerGroup().addTo(map)
  volcanoLayer = L.layerGroup().addTo(map)
  routeLayer = L.layerGroup().addTo(map)
  pointLayer = L.layerGroup().addTo(map)
  peerLayer = L.layerGroup().addTo(map)
  userLayer = L.layerGroup().addTo(map)

  map.on('dragstart', () => {
    showLayerPopover.value = false
    emit('map-interact')
  })
  map.on('zoomend', () => {
    renderPeerLocations()
  })
  map.on('click', (e) => {
    showLayerPopover.value = false
    if (props.pickMode && e?.latlng) {
      emit('map-pick', {
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      })
      return
    }
    emit('map-interact')
  })

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      map?.invalidateSize({ animate: false, pan: false })
    })
    resizeObserver.observe(mapHostRef.value)
  }

  syncWmsAndVectorVisibility()
  renderZones()
  renderVolcanoes()
  renderAssemblyPoints()
  renderPeerLocations()
  renderUserCoords()
  renderRoute()
})

watch(layerState, syncWmsAndVectorVisibility, { deep: true })
watch(() => props.publicZones, renderZones, { deep: true })
watch(() => props.volcanoes, renderVolcanoes, { deep: true })
watch([() => props.assemblyPoints, () => props.selectedPointId], renderAssemblyPoints, {
  deep: true,
})
watch(() => props.peerLocations, renderPeerLocations, { deep: true })
watch(
  [
    () => props.userCoords,
    () => props.originCoords,
    () => props.originSource,
    () => props.activeShare,
  ],
  renderUserCoords,
  { deep: true },
)
watch(() => props.activeRoute, renderRoute, { deep: true })

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
  wmsLayerMap = {}
  if (map) {
    map.remove()
    map = null
  }
})
</script>

<template>
  <div class="relative isolate z-0 h-full w-full">
    <div
      ref="mapHostRef"
      class="information-workspace h-full w-full bg-[#0B2239]"
      :class="{ 'cursor-crosshair': pickMode }"
    />

    <!-- Kontrol Atas: Layer & Legenda (sejajar pil MAGMA di desktop, rapi baris ke-2 di mobile, di bawah floating navbar) -->
    <div
      class="pointer-events-none absolute top-[124px] right-2.5 z-[1100] flex flex-col items-end gap-2 transition-all duration-300 md:top-[92px] md:right-[23.5rem]"
    >
      <!-- Tombol Layer & Legenda + Reset Indonesia (mobile) -->
      <div class="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          class="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-full border bg-white/95 px-2.5 text-[11px] font-semibold text-slate-800 shadow-md backdrop-blur-md transition md:h-9 md:gap-1.5 md:px-3 md:text-xs"
          :class="[
            'ps-btn-tip ps-btn-tip--left',
            showLayerPopover
              ? 'border-[#0F6E56] ring-2 ring-[#0F6E56]/15'
              : 'border-slate-200 hover:border-[#0F6E56]',
          ]"
          data-tip="Atur Layer, Peta Dasar & Legenda"
          @click.stop="showLayerPopover = !showLayerPopover"
        >
          <EduIcon name="layers" class="text-[16px] text-[#0F6E56] md:text-[17px]" />
          <span>Layer &amp; Legenda</span>
          <span
            class="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EAF4F1] px-1 font-mono text-[10px] font-bold text-[#0F6E56] md:h-4.5 md:min-w-[18px] md:px-1.5"
          >
            {{ activeLayerCount }}
          </span>
        </button>

        <button
          type="button"
          class="ps-btn-tip ps-btn-tip--left flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-md backdrop-blur-md transition hover:bg-white md:hidden"
          data-tip="Lihat Seluruh Indonesia"
          aria-label="Lihat Seluruh Indonesia"
          @click="fitIndonesia"
        >
          <EduIcon name="public" class="text-[17px]" />
        </button>
      </div>

      <!-- Indikator Loading WMS -->
      <div
        v-if="wmsLoadingCount > 0"
        class="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-slate-700 shadow-md backdrop-blur-md"
      >
        <EduIcon name="sync" class="animate-spin text-[13px] text-[#0F6E56]" />
        <span>Memuat Layer WMS...</span>
      </div>

      <!-- Segmented Popover Layer & Legenda (membuka ke bawah, seragam dengan Peta Informasi) -->
      <div
        v-if="showLayerPopover"
        class="pointer-events-auto w-[264px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white/95 text-xs shadow-xl backdrop-blur-md"
        @click.stop
        @mousedown.stop
        @touchstart.stop
      >
        <!-- Segmented Tab Switcher -->
        <div class="grid grid-cols-2 gap-1 border-b border-slate-200/80 bg-[#F7F6F2] p-1">
          <button
            type="button"
            class="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1 text-[11.5px] transition-all"
            :class="
              layerPopoverTab === 'layers'
                ? 'bg-white font-semibold text-[#0F6E56] shadow-xs'
                : 'font-medium text-slate-500 hover:text-slate-900'
            "
            @click="layerPopoverTab = 'layers'"
          >
            <EduIcon name="tune" class="text-[14px]" />
            <span>Layer</span>
          </button>
          <button
            type="button"
            class="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1 text-[11.5px] transition-all"
            :class="
              layerPopoverTab === 'legend'
                ? 'bg-white font-semibold text-[#0F6E56] shadow-xs'
                : 'font-medium text-slate-500 hover:text-slate-900'
            "
            @click="layerPopoverTab = 'legend'"
          >
            <EduIcon name="info" class="text-[14px]" />
            <span>Legenda</span>
          </button>
        </div>

        <!-- TAB 1: PETA DASAR (Satelit / Topografi / OSM) + LAYER TOGGLE SWITCHES -->
        <div
          v-if="layerPopoverTab === 'layers'"
          class="max-h-[min(390px,calc(100vh-13rem))] space-y-1 overflow-y-auto p-2.5"
        >
          <!-- Seksi Peta Dasar -->
          <div class="mb-2 border-b border-[#E2E0D8] pb-2">
            <div class="mb-1.5 text-[10.5px] font-bold text-[#575B58]">Peta Dasar</div>
            <div class="grid grid-cols-3 gap-1">
              <button
                v-for="bm in BASEMAP_OPTIONS"
                :key="bm.key"
                type="button"
                :aria-pressed="activeBasemap === bm.key"
                :aria-label="`Pilih peta dasar ${bm.label}`"
                class="flex cursor-pointer flex-col items-center gap-0.5 rounded-lg border p-1 transition-colors"
                :class="
                  activeBasemap === bm.key
                    ? 'border-[#1F4D3F] bg-[#EAF4F1] font-bold text-[#1F4D3F]'
                    : 'border-[#E2E0D8] bg-white font-medium text-[#575B58] hover:border-[#1F4D3F]/50'
                "
                @click="selectBasemap(bm.key)"
              >
                <span :class="['h-1 w-full rounded-full', bm.stripClass]" aria-hidden="true" />
                <EduIcon :name="bm.icon" class="text-[15px]" />
                <span class="text-[10px] leading-tight">{{ bm.label }}</span>
              </button>
            </div>
          </div>

          <!-- Layer Evakuasi -->
          <p class="px-1 text-[10px] font-bold tracking-wide text-slate-400 uppercase">Evakuasi</p>
          <button
            v-for="item in EVAC_LAYER_CONTROLS"
            :key="item.key"
            type="button"
            role="switch"
            :aria-checked="!!layerState[item.key]"
            class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[#F7F6F2]"
            @click="toggleLayer(item.key)"
          >
            <span class="flex min-w-0 items-center gap-2">
              <span :class="['h-2.5 w-2.5 shrink-0 rounded-full', item.dotClass]" />
              <span class="truncate text-[11px] font-medium text-slate-800">{{ item.label }}</span>
            </span>
            <span
              class="relative h-[18px] w-8 shrink-0 rounded-full transition-colors duration-150"
              :class="layerState[item.key] ? 'bg-[#0F6E56]' : 'bg-[#D4D1C7]'"
            >
              <span
                class="absolute top-[3px] left-[3px] h-3 w-3 rounded-full bg-white shadow-xs transition-transform duration-150"
                :class="layerState[item.key] ? 'translate-x-[14px]' : 'translate-x-0'"
              />
            </span>
          </button>

          <!-- Layer Bahaya PVMBG WMS -->
          <p
            class="mt-2 border-t border-slate-100 px-1 pt-2 text-[10px] font-bold tracking-wide text-slate-400 uppercase"
          >
            Bahaya Geologi (WMS PVMBG)
          </p>
          <button
            v-for="item in HAZARD_LAYER_CONTROLS"
            :key="item.key"
            type="button"
            role="switch"
            :aria-checked="!!layerState[item.key]"
            class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[#F7F6F2]"
            @click="toggleLayer(item.key)"
          >
            <span class="flex min-w-0 items-center gap-2">
              <span :class="['h-2.5 w-2.5 shrink-0 rounded-full', item.dotClass]" />
              <span class="truncate text-[11px] font-medium text-slate-800">{{ item.label }}</span>
            </span>
            <span
              class="relative h-[18px] w-8 shrink-0 rounded-full transition-colors duration-150"
              :class="layerState[item.key] ? 'bg-[#0F6E56]' : 'bg-[#D4D1C7]'"
            >
              <span
                class="absolute top-[3px] left-[3px] h-3 w-3 rounded-full bg-white shadow-xs transition-transform duration-150"
                :class="layerState[item.key] ? 'translate-x-[14px]' : 'translate-x-0'"
              />
            </span>
          </button>
        </div>

        <!-- TAB 2: LEGENDA WARNA KRB & SIMBOL EVAKUASI -->
        <div
          v-else
          class="max-h-[min(410px,calc(100vh-13rem))] space-y-3 overflow-y-auto p-3 text-[11px] text-slate-700"
        >
          <div class="space-y-2">
            <p class="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
              Legenda Warna Bahaya &amp; KRB
            </p>
            <div class="flex items-start gap-2">
              <span
                class="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-rose-600 bg-rose-500/65"
              />
              <p class="leading-snug">
                <strong class="text-slate-900">Zona Merah / KRB I–III (PVMBG):</strong> Kawasan
                Rawan Bencana &amp; potensi bahaya langsung (awan panas, aliran lava, lontaran
                material).
              </p>
            </div>
            <div class="flex items-start gap-2">
              <span
                class="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-amber-600 bg-gradient-to-r from-amber-400/80 to-emerald-500/70"
              />
              <p class="leading-snug">
                <strong class="text-slate-900">Alur Kuning / Hijau Memanjang:</strong> Alur potensi
                bahaya aliran, lahar hujan, atau lembah sungai berhulu di puncak.
              </p>
            </div>
            <div class="flex items-start gap-2">
              <span
                class="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 rounded-full border-2 border-dashed border-orange-600 bg-orange-400/15"
              />
              <p class="leading-snug">
                <strong class="text-slate-900">Garis Lingkaran Putus-Putus / Radius:</strong> Batas
                radius bahaya &amp; acuan estimasi zona aman di luar radius.
              </p>
            </div>
          </div>

          <div class="space-y-2 border-t border-slate-100 pt-2.5">
            <p class="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
              Simbol Lokasi &amp; Evakuasi
            </p>
            <div class="flex items-start gap-2">
              <span
                class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[9px] font-extrabold text-white"
                >●</span
              >
              <p class="leading-snug">
                <strong class="text-slate-900">Pin Biru ("Lokasi Saya"):</strong> Posisi GPS / titik
                acuan pengguna saat ini.
              </p>
            </div>
            <div class="flex items-start gap-2">
              <span
                class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[9px] font-extrabold text-white"
                >K</span
              >
              <p class="leading-snug">
                <strong class="text-slate-900">Pin K / Titik Kumpul:</strong> Posko aman atau titik
                kumpul di luar zona bahaya.
              </p>
            </div>
            <div class="flex items-start gap-2">
              <span
                class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-dashed border-white bg-sky-600 text-[9px] font-extrabold text-white"
                >E</span
              >
              <p class="leading-snug">
                <strong class="text-slate-900">Pin E / Estimasi MAGMA:</strong> Estimasi titik aman
                di luar radius bahaya gunung api terdekat.
              </p>
            </div>
            <div class="flex items-start gap-2">
              <span
                class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[9px] font-extrabold text-white"
                >!</span
              >
              <p class="leading-snug">
                <strong class="text-slate-900">Pin Merah (!):</strong> Lokasi live darurat (SOS /
                sedang evakuasi).
              </p>
            </div>
          </div>

          <div v-if="activeWmsLegends.length" class="border-t border-slate-100 pt-2 space-y-2">
            <p class="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
              Legenda WMS PVMBG
            </p>
            <div
              v-for="leg in activeWmsLegends"
              :key="leg.layer"
              class="text-[10px] text-slate-600"
            >
              <p class="font-semibold text-slate-800">{{ leg.label }}</p>
              <img
                v-if="!wmsLegendErrors[leg.layer]"
                :src="leg.url"
                :alt="leg.label"
                loading="lazy"
                class="mt-0.5 max-h-16 object-contain"
                @error="wmsLegendErrors[leg.layer] = true"
              />
              <p v-else class="mt-0.5 italic text-slate-400">
                Legenda WMS tidak tersedia saat luring.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Kontrol Zoom & Reset Indonesia (Kanan Bawah, desktop md+ karena mobile memakai pinch-to-zoom) -->
    <div class="pointer-events-none absolute right-4 bottom-6 z-[1050] hidden md:block">
      <div
        class="pointer-events-auto inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white/95 shadow-lg backdrop-blur-md"
      >
        <button
          type="button"
          class="ps-btn-tip ps-btn-tip--top flex h-full w-9 cursor-pointer items-center justify-center rounded-l-xl text-slate-700 transition hover:bg-slate-100"
          data-tip="Perbesar peta"
          aria-label="Perbesar peta"
          @click="zoomIn"
        >
          <EduIcon name="add" class="text-[18px]" />
        </button>
        <span class="h-4 w-px bg-slate-200" />
        <button
          type="button"
          class="ps-btn-tip ps-btn-tip--top flex h-full w-9 cursor-pointer items-center justify-center text-slate-700 transition hover:bg-slate-100"
          data-tip="Perkecil peta"
          aria-label="Perkecil peta"
          @click="zoomOut"
        >
          <EduIcon name="remove" class="text-[18px]" />
        </button>
        <span class="h-4 w-px bg-slate-200" />
        <button
          type="button"
          class="ps-btn-tip ps-btn-tip--top flex h-full w-9 cursor-pointer items-center justify-center rounded-r-xl text-slate-700 transition hover:bg-slate-100"
          data-tip="Lihat Seluruh Indonesia"
          aria-label="Lihat Seluruh Indonesia"
          @click="fitIndonesia"
        >
          <EduIcon name="public" class="text-[18px]" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
:global(.evac-pulse-ring) {
  position: absolute;
  inset: -4px;
  border-radius: 9999px;
  border: 2.5px solid #dc2626;
  animation: evacPulse 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
}

@keyframes evacPulse {
  0% {
    transform: scale(0.7);
    opacity: 0.9;
  }
  80%,
  100% {
    transform: scale(1.65);
    opacity: 0;
  }
}

@media (max-width: 767px) {
  :deep(.leaflet-control-attribution) {
    display: none;
  }
}
</style>
