<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import EduIcon from '@/features/education/components/EduIcon.vue'
import {
  WMS_PUBLIC_URL,
  WMS_LAYERS,
  WMS_LAYER_LABELS,
  getWmsLegendUrl,
} from '@/shared/api'

const MAP_PAN_BOUNDS = [
  [-14.5, 88.0],
  [10.5, 152.0],
]
const WMS_INDONESIA_BOUNDS = [
  [-11.5, 94.5],
  [6.5, 141.5],
]

const props = defineProps({
  assemblyPoints: { type: Array, default: () => [] },
  publicZones: { type: Array, default: () => [] },
  selectedPointId: { type: String, default: null },
  userCoords: { type: Object, default: null },
  activeRoute: { type: Object, default: null },
  pickMode: { type: Boolean, default: false },
})

const emit = defineEmits(['select-point', 'map-pick', 'map-interact'])

const mapHostRef = ref(null)
const showLayerPopover = ref(false)
const wmsLoadingCount = ref(0)

// State toggle layer (seragam dengan Peta Informasi + layer khusus Evakuasi)
const layerState = ref({
  assembly: true,
  zones: true,
  krb: true,
  radius: false,
  landslide: false,
  quake: false,
  tsunami: false,
})

const LAYER_CONTROLS = [
  { key: 'assembly', label: 'Titik Kumpul Relawan', icon: 'flag', color: 'text-emerald-700' },
  { key: 'zones', label: 'Zona Agregat Warga (UU PDP)', icon: 'groups', color: 'text-orange-600' },
  { key: 'krb', label: 'KRB Gunungapi (PVMBG)', icon: 'volcano', color: 'text-rose-600' },
  { key: 'radius', label: 'Zona Rekomendasi GA', icon: 'radar', color: 'text-amber-600' },
  { key: 'landslide', label: 'Kerentanan Gerakan Tanah', icon: 'landslide', color: 'text-amber-700' },
  { key: 'quake', label: 'KRB Gempabumi', icon: 'vital_signs', color: 'text-sky-700' },
  { key: 'tsunami', label: 'KRB & Potensi Tsunami', icon: 'tsunami', color: 'text-cyan-700' },
]

let map = null
let resizeObserver = null
let zoneLayer = null
let pointLayer = null
let routeLayer = null
let userLayer = null

const CAPACITY_COLOR = {
  available: '#059669',
  limited: '#d97706',
  full: '#dc2626',
}

function createPmbgiWmsLayer(layerName, zIndex = 10) {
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
    opacity: 0.72,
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
  krb: [{ name: WMS_LAYERS.KRB_GUNUNGAPI, layer: createPmbgiWmsLayer(WMS_LAYERS.KRB_GUNUNGAPI, 10) }],
  radius: [
    {
      name: WMS_LAYERS.ZONA_REKOMENDASI_GA,
      layer: createPmbgiWmsLayer(WMS_LAYERS.ZONA_REKOMENDASI_GA, 11),
    },
  ],
  landslide: [
    { name: WMS_LAYERS.GERAKAN_TANAH, layer: createPmbgiWmsLayer(WMS_LAYERS.GERAKAN_TANAH, 10) },
  ],
  quake: [{ name: WMS_LAYERS.KRB_GEMPA, layer: createPmbgiWmsLayer(WMS_LAYERS.KRB_GEMPA, 10) }],
  tsunami: [
    { name: WMS_LAYERS.KRB_TSUNAMI, layer: createPmbgiWmsLayer(WMS_LAYERS.KRB_TSUNAMI, 10) },
    { name: WMS_LAYERS.POTENSI_TSUNAMI, layer: createPmbgiWmsLayer(WMS_LAYERS.POTENSI_TSUNAMI, 10) },
  ],
}

const activeWmsLegends = computed(() => {
  const result = []
  Object.entries(wmsLayerMap).forEach(([stateKey, entries]) => {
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

function syncWmsAndVectorVisibility() {
  if (!map) return
  Object.entries(wmsLayerMap).forEach(([key, entries]) => {
    const on = Boolean(layerState.value[key])
    entries.forEach(({ layer }) => {
      if (on && !map.hasLayer(layer)) layer.addTo(map)
      else if (!on && map.hasLayer(layer)) map.removeLayer(layer)
    })
  })

  if (zoneLayer) {
    if (layerState.value.zones && !map.hasLayer(zoneLayer)) zoneLayer.addTo(map)
    else if (!layerState.value.zones && map.hasLayer(zoneLayer)) map.removeLayer(zoneLayer)
  }
  if (pointLayer) {
    if (layerState.value.assembly && !map.hasLayer(pointLayer)) pointLayer.addTo(map)
    else if (!layerState.value.assembly && map.hasLayer(pointLayer)) map.removeLayer(pointLayer)
  }
}

function createAssemblyIcon(point, isSelected) {
  const color = CAPACITY_COLOR[point.capacityStatus] || '#059669'
  const ring = isSelected
    ? 'box-shadow:0 0 0 4px rgba(2,132,199,0.35),0 6px 14px rgba(15,23,42,0.24);transform:scale(1.12);'
    : 'box-shadow:0 3px 8px rgba(15,23,42,0.22);'
  return L.divIcon({
    className: 'evac-point-marker',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="width:30px;height:30px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:12px;transition:transform 0.2s ease;${ring}">K</div>`,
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
      weight: 1.6,
      dashArray: '4 4',
      fillColor: isHigh ? '#f97316' : '#f59e0b',
      fillOpacity: isHigh ? 0.22 : 0.14,
    })
    circle.bindTooltip(
      `<div style="font-size:11px;line-height:1.35"><strong>${zone.zoneName}</strong><br/>Estimasi kebutuhan agregat: <strong>${zone.needCount} warga</strong><br/><span style="color:#64748b">Data anonim per zona (UU PDP)</span></div>`,
      { direction: 'top', sticky: true },
    )
    circle.addTo(zoneLayer)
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
    marker.bindTooltip(
      `<div style="font-size:11px"><strong>${point.name}</strong><br/>${point.verifiedBy || 'Relawan'}</div>`,
      { direction: 'top', offset: [0, -15] },
    )
    marker.addTo(pointLayer)
  })
}

function renderUserCoords() {
  if (!userLayer) return
  userLayer.clearLayers()
  if (!props.userCoords) return

  L.circleMarker([props.userCoords.lat, props.userCoords.lng], {
    radius: 8,
    color: '#ffffff',
    weight: 2.5,
    fillColor: '#0284c7',
    fillOpacity: 1,
  })
    .bindTooltip('Posisi Anda', { direction: 'top' })
    .addTo(userLayer)
}

function renderRoute() {
  if (!routeLayer) return
  routeLayer.clearLayers()
  const route = props.activeRoute
  if (!route?.coords?.length) return

  const isOffline = route.mode === 'offline_estimate'
  const polyline = L.polyline(route.coords, {
    color: isOffline ? '#0284c7' : '#059669',
    weight: 5,
    opacity: 0.92,
    dashArray: isOffline ? '8 8' : undefined,
  })
  polyline.addTo(routeLayer)

  if (map) {
    map.stop()
    const bounds = polyline.getBounds()
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768
    if (route.distanceKm <= 60) {
      map.flyToBounds(bounds, {
        paddingTopLeft: isDesktop ? [380, 90] : [36, 90],
        paddingBottomRight: isDesktop ? [420, 80] : [36, 220],
        maxZoom: 14,
        duration: 0.65,
      })
    } else {
      const dest = route.coords[route.coords.length - 1]
      map.flyTo(dest, 13, { duration: 0.65 })
    }
  }
}

function focusPoint(point) {
  if (!map || !point) return
  map.stop()
  map.flyTo([point.lat, point.lng], 13, { duration: 0.65 })
}

function fitIndonesia() {
  if (!map) return
  map.stop()
  map.fitBounds(
    [
      [-11.0, 95.0],
      [6.0, 141.0],
    ],
    { padding: [48, 48], animate: true },
  )
}

defineExpose({ focusPoint, fitIndonesia })

onMounted(() => {
  if (!mapHostRef.value) return

  map = L.map(mapHostRef.value, {
    center: [-7.655, 110.445],
    zoom: 12,
    minZoom: 5,
    maxZoom: 17,
    maxBounds: MAP_PAN_BOUNDS,
    maxBoundsViscosity: 0.85,
    zoomControl: false,
  })

  // Basemap sama persis dengan Peta Informasi (`InformationMapCanvas.vue`)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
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
    attribution: '&copy; OpenStreetMap • PVMBG WMS',
  }).addTo(map)

  L.control.zoom({ position: 'bottomright' }).addTo(map)

  zoneLayer = L.layerGroup().addTo(map)
  routeLayer = L.layerGroup().addTo(map)
  pointLayer = L.layerGroup().addTo(map)
  userLayer = L.layerGroup().addTo(map)

  map.on('dragstart', () => emit('map-interact'))
  map.on('click', (e) => {
    if (props.pickMode && e?.latlng) {
      emit('map-pick', {
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      })
    }
  })

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      map?.invalidateSize({ animate: false, pan: false })
    })
    resizeObserver.observe(mapHostRef.value)
  }

  syncWmsAndVectorVisibility()
  renderZones()
  renderAssemblyPoints()
  renderUserCoords()
  renderRoute()
})

watch(layerState, syncWmsAndVectorVisibility, { deep: true })
watch(() => props.publicZones, renderZones, { deep: true })
watch([() => props.assemblyPoints, () => props.selectedPointId], renderAssemblyPoints, { deep: true })
watch(() => props.userCoords, renderUserCoords, { deep: true })
watch(() => props.activeRoute, renderRoute, { deep: true })

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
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
      class="h-full w-full bg-[#E6ECEB]"
      :class="{ 'cursor-crosshair': pickMode }"
    />

    <!-- Legenda Peta Mengambang (Kiri Bawah di atas attribution, desktop md+) -->
    <div
      class="pointer-events-none absolute bottom-7 left-[24rem] z-[1050] hidden xl:left-[25rem] md:block"
    >
      <div
        class="pointer-events-auto rounded-xl border border-slate-200/90 bg-white/95 p-2.5 text-[11px] text-slate-700 shadow-md backdrop-blur-md space-y-1.5"
      >
        <p class="text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">Legenda Peta</p>
        <div class="flex items-center gap-2">
          <span class="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[9px] font-extrabold text-white">K</span>
          <span>Titik Kumpul Tersedia</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-600 text-[9px] font-extrabold text-white">K</span>
          <span>Titik Kumpul Terbatas</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-dashed border-orange-600 bg-orange-400/30" />
          <span>Zona Agregat Kebutuhan Warga (Tanpa Identitas)</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="inline-block h-3.5 w-3.5 shrink-0 rounded-sm bg-rose-400/55 border border-rose-500/60" />
          <span>Kawasan Rawan Bencana (KRB)</span>
        </div>
      </div>
    </div>

    <!-- Kontrol Layer PVMBG WMS & Reset Indonesia (seragam dengan Peta Informasi) -->
    <div class="pointer-events-none absolute right-3 bottom-20 z-[1100] flex flex-col items-end gap-2 md:right-4 md:bottom-24">
      <!-- Indikator Loading WMS -->
      <div
        v-if="wmsLoadingCount > 0"
        class="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-slate-700 shadow-md backdrop-blur-md"
      >
        <EduIcon name="sync" class="animate-spin text-[13px] text-emerald-700" />
        <span>Memuat Layer WMS...</span>
      </div>

      <!-- Popover Daftar Layer -->
      <div
        v-if="showLayerPopover"
        class="pointer-events-auto w-64 rounded-2xl border border-slate-200 bg-white/95 p-3 text-xs shadow-xl backdrop-blur-md"
      >
        <div class="mb-2 flex items-center justify-between">
          <span class="text-[11px] font-extrabold text-slate-900">Layer Peta &amp; WMS PVMBG</span>
          <button
            type="button"
            class="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            @click="showLayerPopover = false"
          >
            <EduIcon name="close" class="text-[15px]" />
          </button>
        </div>

        <div class="space-y-1">
          <label
            v-for="ctrl in LAYER_CONTROLS"
            :key="ctrl.key"
            class="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition hover:bg-slate-50"
          >
            <span class="flex min-w-0 items-center gap-1.5 font-semibold text-slate-700">
              <EduIcon :name="ctrl.icon" class="text-[15px]" :class="ctrl.color" />
              <span class="truncate text-[11px]">{{ ctrl.label }}</span>
            </span>
            <input
              v-model="layerState[ctrl.key]"
              type="checkbox"
              class="h-3.5 w-3.5 shrink-0 accent-emerald-700"
            />
          </label>
        </div>

        <!-- Legenda WMS Aktif -->
        <div v-if="activeWmsLegends.length" class="mt-2.5 border-t border-slate-100 pt-2">
          <p class="mb-1.5 text-[10px] font-bold tracking-wide text-slate-400 uppercase">
            Legenda Layer Aktif
          </p>
          <div class="max-h-28 space-y-1.5 overflow-y-auto">
            <div v-for="leg in activeWmsLegends" :key="leg.layer" class="text-[10px] text-slate-600">
              <p class="font-semibold">{{ leg.label }}</p>
              <img :src="leg.url" :alt="leg.label" loading="lazy" class="mt-0.5 max-h-14 object-contain" />
            </div>
          </div>
        </div>
      </div>

      <!-- Tombol Floating Layer & Reset Indonesia -->
      <div class="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 text-xs font-bold text-slate-800 shadow-lg backdrop-blur-md transition hover:bg-white"
          :class="{ 'border-emerald-400 bg-emerald-50 text-emerald-800': showLayerPopover }"
          title="Atur Layer Peta & WMS PVMBG"
          @click="showLayerPopover = !showLayerPopover"
        >
          <EduIcon name="layers" class="text-[17px] text-emerald-700" />
          <span>Layer</span>
        </button>

        <button
          type="button"
          class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-lg backdrop-blur-md transition hover:bg-white"
          title="Lihat Seluruh Indonesia"
          aria-label="Lihat Seluruh Indonesia"
          @click="fitIndonesia"
        >
          <EduIcon name="public" class="text-[18px]" />
        </button>
      </div>
    </div>
  </div>
</template>
