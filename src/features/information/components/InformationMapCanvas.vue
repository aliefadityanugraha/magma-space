<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useInformationStore } from '../store/useInformationStore'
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
const INDONESIA_FIT_BOUNDS = [
  [-11.2, 94.8],
  [6.2, 141.2],
]
const WMS_INDONESIA_BOUNDS = [
  [-11.5, 94.5],
  [6.5, 141.5],
]
import {
  toRad,
  destPoint,
  niceStep,
  arahLabel,
  fmtNum,
  areaGeo,
  levelMeta,
  parseSeismicEntries,
} from '../utils/geoHelpers'

const emit = defineEmits(['bounds-change'])
const store = useInformationStore()

const mapEl = ref(null)
let map = null
let currentTileLayer = null
let areaFocusLayer = null
let areaPinMarker = null
let areaFocusMeta = null
let resizeObserver = null
const eventMarkers = {}

const layerGroups = {
  volcano: L.layerGroup(),
  radius: L.layerGroup(),
  krb: L.layerGroup(),
  vona: L.layerGroup(),
  landslide: L.layerGroup(),
  quake: L.layerGroup(),
}

const focusedAreaChip = ref(null) // { name, volName, distKm, radiusKm, inside, hex }
const wmsLoadingCount = ref(0)

const volcanoCounts = computed(() => {
  const total = store.volcanoes.length
  const active = store.volcanoes.filter((v) => v.ga_status >= 2).length
  const normal = store.volcanoes.filter((v) => v.ga_status === 1).length
  return { total, active, normal }
})

function vonaColorMeta(code) {
  const c = String(code || '').toUpperCase()
  if (c === 'RED') return { hex: '#B42318', bg: '#FEF3F2' }
  if (c === 'ORANGE') return { hex: '#B54708', bg: '#FFF4E6' }
  if (c === 'YELLOW') return { hex: '#A16207', bg: '#FEFCE8' }
  return { hex: '#067647', bg: '#ECFDF3' }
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
  krb: [
    { name: WMS_LAYERS.KRB_GUNUNGAPI, layer: createPmbgiWmsLayer(WMS_LAYERS.KRB_GUNUNGAPI, 10) },
  ],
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

function injectZoomRuleCss() {
  if (document.getElementById('ps-zoom-rules')) return
  let zr = ''
  for (let n = 0; n <= 19; n++) {
    for (let m = n + 1; m <= 20; m++) {
      zr += `.psz${n} .rtz${m}{display:none}`
    }
  }
  for (let n = 0; n <= 7; n++) {
    zr += `.psz${n} .ps-chip-r{display:none}`
  }
  const style = document.createElement('style')
  style.id = 'ps-zoom-rules'
  style.textContent = zr
  document.head.appendChild(style)
}

function applyBasemap() {
  if (!map || currentTileLayer) return
  currentTileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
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
  }).addTo(map)
}

function getVisibleMapPadding() {
  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024
  let left = 24
  if (isDesktop && store.leftSheetOpen) {
    const asideEl = document.querySelector('.information-workspace aside')
    const asideW = asideEl ? asideEl.getBoundingClientRect().width : 300
    left = Math.round(asideW + 20)
  }

  const top = 72
  const right = 56

  let bottom = 84
  if (store.trayMode !== 'closed') {
    const trayEl = document.querySelector('section[aria-label="Profil dan data gunung api"]')
    const trayH = trayEl
      ? trayEl.getBoundingClientRect().height
      : store.trayMode === 'minimized'
        ? 56
        : 220
    bottom = Math.round(trayH + 68)
  }

  return { left, top, right, bottom }
}

function fitIndonesiaCenter(animate = true) {
  if (!map) return
  map.invalidateSize({ animate: false, pan: false })
  const pad = getVisibleMapPadding()
  map.fitBounds(
    [
      [-11.0, 95.0],
      [6.0, 141.0],
    ],
    {
      paddingTopLeft: [pad.left, pad.top],
      paddingBottomRight: [pad.right, pad.bottom],
      animate,
    },
  )
}

function safePanTo(lat, lng, zoom, animate = true) {
  if (!map || !Number.isFinite(lat) || !Number.isFinite(lng)) return
  map.invalidateSize({ animate: false, pan: false })
  const size = map.getSize()
  let targetLatLng = [lat, lng]
  if (size && size.x > 0 && size.y > 0) {
    const pad = getVisibleMapPadding()
    const offsetX = (pad.left - pad.right) / 2
    const offsetY = (pad.bottom - pad.top) / 2
    const pt = map.project([lat, lng], zoom)
    const shifted = map.unproject(L.point(pt.x - offsetX, pt.y + offsetY), zoom)
    targetLatLng = [shifted.lat, shifted.lng]
  }
  if (!animate || !size || size.x <= 0 || size.y <= 0) {
    map.setView(targetLatLng, zoom, { animate: false })
  } else {
    map.setView(targetLatLng, zoom, { animate: true, pan: { duration: 0.55 } })
  }
}

function renderVolcanoMarkers() {
  layerGroups.volcano.clearLayers()
  layerGroups.radius.clearLayers()
  layerGroups.vona.clearLayers()

  const filtered = store.volcanoes.filter((v) => {
    if (store.volcanoMapFilter === 'active') return v.ga_status >= 2
    if (store.volcanoMapFilter === 'normal') return v.ga_status === 1
    return true
  })

  filtered.forEach((v) => {
    const c = levelMeta(v.ga_status)
    const totalSeismic = parseSeismicEntries(v.laporan_terakhir?.gempa?.deskripsi || []).reduce(
      (a, b) => a + b.count,
      0,
    )

    if (v.radiusKm) {
      const isPriority = v.ga_status >= 3 || store.selectedVolcanoCode === v.ga_code
      L.circle([v.ga_lat_gapi, v.ga_lon_gapi], {
        radius: v.radiusKm * 1000,
        color: c.hex,
        weight: 10,
        opacity: 0.14,
        fill: false,
        interactive: false,
      }).addTo(layerGroups.radius)

      L.circle([v.ga_lat_gapi, v.ga_lon_gapi], {
        radius: v.radiusKm * 1000,
        color: '#ffffff',
        weight: 4.5,
        opacity: 0.55,
        fill: false,
        interactive: false,
      }).addTo(layerGroups.radius)

      L.circle([v.ga_lat_gapi, v.ga_lon_gapi], {
        radius: v.radiusKm * 1000,
        color: c.hex,
        weight: 2.5,
        opacity: 0.95,
        dashArray: '8 6',
        fillColor: c.hex,
        fillOpacity: 0.14,
        className: isPriority ? 'ps-dash' : '',
      })
        .bindTooltip(`Radius rekomendasi resmi ${v.radiusKm} km · G. ${v.ga_nama_gapi}`, {
          sticky: true,
        })
        .addTo(layerGroups.radius)

      const minZoomTag = Math.ceil(
        Math.log2((30 * 156543.03 * Math.cos(toRad(v.ga_lat_gapi))) / (v.radiusKm * 1000)),
      )
      L.marker(destPoint(v.ga_lat_gapi, v.ga_lon_gapi, 0, v.radiusKm), {
        icon: L.divIcon({
          className: '',
          html: `<span class="ps-tag ps-rad-tag rtz${minZoomTag}" style="background:${c.hex}">Radius ${v.radiusKm} km</span>`,
          iconSize: [0, 0],
        }),
        interactive: false,
        keyboard: false,
      }).addTo(layerGroups.radius)
    }

    if (v.has_vona) {
      const vm = vonaColorMeta(v.vonaCode)
      const isHighVona =
        ['ORANGE', 'RED'].includes(String(v.vonaCode || '').toUpperCase()) ||
        store.selectedVolcanoCode === v.ga_code
      const vonaVisual = L.divIcon({
        className: '',
        html: `<div style="position:relative;width:68px;height:68px;transform:translate(-34px,-34px);pointer-events:none;">
          ${isHighVona ? `<span class="ps-peak-halo" style="left:10px;top:10px;width:48px;height:48px;--c:${vm.hex};"></span>` : ''}
          <svg width="68" height="68" viewBox="0 0 68 68">
            <circle cx="34" cy="34" r="25" fill="${vm.bg}" fill-opacity="0.34" stroke="#ffffff" stroke-width="3.2"/>
            <circle cx="34" cy="34" r="25" fill="none" stroke="${vm.hex}" stroke-width="1.8" stroke-dasharray="4 3"/>
            <g transform="rotate(${v.windDeg}, 34, 34)">
              <line x1="34" y1="34" x2="34" y2="9" stroke="#ffffff" stroke-width="4.4" stroke-linecap="round"/>
              <line x1="34" y1="34" x2="34" y2="9" stroke="${vm.hex}" stroke-width="2.6" stroke-linecap="round"/>
              <polygon points="34,3 29,12 39,12" fill="${vm.hex}" stroke="#ffffff" stroke-width="1"/>
            </g>
          </svg>
        </div>`,
        iconSize: [68, 68],
      })
      L.marker([v.ga_lat_gapi, v.ga_lon_gapi], {
        icon: vonaVisual,
        interactive: false,
        keyboard: false,
        zIndexOffset: -150,
      }).addTo(layerGroups.vona)
    }

    const chips = []
    if (store.layerState.radius && v.radiusKm) {
      chips.push(
        `<span class="ps-chip-r" style="display:inline-flex;align-items:center;gap:4px;background:${c.hex};color:#fff;font:700 10px/1 'JetBrains Mono',monospace;font-variant-numeric:tabular-nums;padding:3px 6px;border-radius:6px;border:1px solid rgba(255,255,255,.85);white-space:nowrap;box-shadow:0 2px 5px rgba(0,0,0,.22);"><span style="width:7px;height:7px;border-radius:999px;border:1.5px dashed #fff;display:inline-block;"></span>R ${v.radiusKm} km</span>`,
      )
    }
    if (store.layerState.krb) {
      chips.push(
        `<span style="background:#FEF3F2;color:#B42318;border:1px solid #FECDCA;font:700 10px/1 'JetBrains Mono',monospace;padding:2.5px 6px;border-radius:6px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.14);">KRB I–III</span>`,
      )
    }
    if (store.layerState.var) {
      const barW = Math.min(100, Math.max(16, Math.round((totalSeismic / 150) * 100)))
      chips.push(
        `<span style="display:inline-flex;align-items:center;gap:5px;background:rgba(255,255,255,0.96);color:#0F6E56;border:1px solid rgba(15,110,86,0.45);font:700 10px/1 'JetBrains Mono',monospace;font-variant-numeric:tabular-nums;padding:3px 7px;border-radius:7px;white-space:nowrap;box-shadow:0 2px 6px rgba(24,26,25,.16);">
          <span>VAR ${totalSeismic}×</span>
          <span style="display:inline-block;width:28px;height:4px;background:#DCECE7;border-radius:99px;overflow:hidden;"><span style="display:block;height:100%;width:${barW}%;background:#0F6E56;border-radius:99px;"></span></span>
        </span>`,
      )
    }
    if (store.layerState.vona && v.has_vona) {
      const vm = vonaColorMeta(v.vonaCode)
      chips.push(
        `<span style="background:${vm.hex};color:#fff;font:700 10px/1 'JetBrains Mono',monospace;padding:3px 6px;border-radius:6px;border:1px solid rgba(255,255,255,.85);white-space:nowrap;box-shadow:0 2px 5px rgba(0,0,0,.22);">VONA ${v.vonaCode || 'ACTIVE'} · ${(v.windDirLabel || 'Variatif').split('–')[0].trim()}</span>`,
      )
    }

    const venDot = v.ven
      ? `<span title="Ada letusan terbaru (VEN)" style="position:absolute;top:-3px;right:-3px;width:8px;height:8px;border-radius:999px;background:#B42318;border:1.5px solid #fff;"></span>`
      : ''
    const showPeakPulse = v.ga_status >= 3 || store.selectedVolcanoCode === v.ga_code

    const icon = L.divIcon({
      className: '',
      html: `<div style="display:flex;flex-direction:column;align-items:flex-start;transform:translate(-11px,-11px);">
        <div style="display:flex;align-items:center;gap:6px;">
          <div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
            ${showPeakPulse ? `<span class="ps-peak-halo" style="left:-7px;top:-7px;width:36px;height:36px;--c:${c.hex};"></span>` : ''}
            <div class="volcano-pin" style="position:relative;width:22px;height:22px;background:${c.hex};border:2.5px solid #ffffff;box-shadow:0 3px 9px rgba(24,26,25,.32);">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="white"><path d="M12 3L2 21h20L12 3z"/></svg>
              ${venDot}
            </div>
          </div>
          <span class="volcano-label">${v.ga_nama_gapi} · L${v.ga_status}</span>
        </div>
        ${chips.length ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;margin-left:28px;max-width:220px;">${chips.join('')}</div>` : ''}
      </div>`,
      iconSize: [22, 22],
    })

    L.marker([v.ga_lat_gapi, v.ga_lon_gapi], { icon })
      .on('click', () => store.selectVolcano(v.ga_code, true))
      .addTo(layerGroups.volcano)
  })
}

function renderStaticHazardLayers() {
  layerGroups.krb.clearLayers()
  layerGroups.quake.clearLayers()
  layerGroups.landslide.clearLayers()

  store.areas.forEach((a) => {
    const bg = a.krbClass === 3 ? '#B42318' : a.krbClass === 2 ? '#B54708' : '#0F6E56'
    const shortKrb = a.krbClass === 3 ? 'KRB III' : a.krbClass === 2 ? 'KRB II' : 'Luar KRB'
    const krbPin = L.divIcon({
      className: '',
      html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <div style="background:${bg};color:#fff;font:700 10px/1.1 'JetBrains Mono',monospace;padding:3px 7px;border-radius:999px;border:1.5px solid #fff;box-shadow:0 3px 8px rgba(24,26,25,.25);white-space:nowrap;">${shortKrb} · ${a.name}</div>
        <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${bg};margin-top:-1px;"></div>
        <div style="width:8px;height:8px;border-radius:999px;background:${bg};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3);"></div>
      </div>`,
      iconSize: [0, 0],
    })
    L.marker([a.lat, a.lng], { icon: krbPin })
      .bindPopup(
        `<strong>${a.name}</strong><br/><span style="font-size:11px;">${a.krb}<br/>Sumber: MAGMA Indonesia, PVMBG (/my-location)</span>`,
      )
      .on('click', () => {
        store.setPanelTab('desa')
        store.selectArea(a.id, false)
      })
      .addTo(layerGroups.krb)
  })

  store.events
    .filter((e) => e.type === 'quake')
    .forEach((q) => {
      const mag = q.title.split('·')[0].trim()
      const quakeIcon = L.divIcon({
        className: '',
        html: `<div style="position:relative;display:flex;align-items:center;gap:6px;transform:translate(-14px,-14px);">
          <div style="position:relative;width:28px;height:28px;border-radius:999px;background:#0F6E56;border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(24,26,25,.3);display:flex;align-items:center;justify-content:center;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round">
              <circle cx="12" cy="12" r="9" stroke-opacity="0.45"/>
              <circle cx="12" cy="12" r="5" stroke-opacity="0.8"/>
              <circle cx="12" cy="12" r="2" fill="#ffffff"/>
            </svg>
          </div>
          <span style="background:#0F6E56;color:#fff;font:700 10px/1 'JetBrains Mono',monospace;font-variant-numeric:tabular-nums;padding:3.5px 7.5px;border-radius:999px;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.24);white-space:nowrap;">${mag}</span>
        </div>`,
        iconSize: [28, 28],
      })
      eventMarkers[q.id] = L.marker([q.lat, q.lng], { icon: quakeIcon })
        .bindPopup(
          `<strong>${q.title}</strong><br/><span style="font-size:11px;">${q.detail}<br/>${q.time} · MAGMA Indonesia, PVMBG</span>`,
        )
        .addTo(layerGroups.quake)
    })

  store.areas.forEach((a) => {
    const mmiText = a.quakeMmi.split('(')[0].trim()
    const mmiPin = L.divIcon({
      className: '',
      html: `<div style="display:flex;align-items:center;gap:5px;transform:translate(-8px,16px);">
        <span style="width:16px;height:16px;border-radius:999px;background:#0F6E56;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(24,26,25,.26);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
          <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5" fill="#ffffff"/></svg>
        </span>
        <span style="background:rgba(255,255,255,0.96);color:#0F6E56;border:1px solid rgba(15,110,86,0.35);font:700 10px/1 'JetBrains Mono',monospace;font-variant-numeric:tabular-nums;padding:3px 7px;border-radius:999px;box-shadow:0 2px 6px rgba(24,26,25,.16);white-space:nowrap;">${mmiText} · ${a.name}</span>
      </div>`,
      iconSize: [0, 0],
    })
    L.marker([a.lat, a.lng], { icon: mmiPin })
      .bindPopup(
        `<strong>${a.name}</strong><br/><span style="font-size:11px;">KRB Gempabumi: <b>${a.quakeMmi}</b><br/>Sumber: MAGMA Indonesia, PVMBG</span>`,
      )
      .addTo(layerGroups.quake)
  })

  store.events
    .filter((e) => e.type === 'landslide')
    .forEach((g) => {
      const slideIcon = L.divIcon({
        className: '',
        html: `<div style="position:relative;display:flex;align-items:center;gap:6px;transform:translate(-13px,-13px);">
          <div style="position:relative;width:26px;height:26px;border-radius:999px;background:#A16207;border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(24,26,25,.3);display:flex;align-items:center;justify-content:center;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h6l9 10h3"/><circle cx="14" cy="9" r="2" fill="#FEF08A" stroke="none"/></svg>
          </div>
          <span style="background:#A16207;color:#fff;font:700 10px/1 'Plus Jakarta Sans',sans-serif;padding:3.5px 8px;border-radius:999px;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.24);white-space:nowrap;">Longsor · ${g.title.split(',')[0]}</span>
        </div>`,
        iconSize: [26, 26],
      })
      eventMarkers[g.id] = L.marker([g.lat, g.lng], { icon: slideIcon })
        .bindPopup(
          `<strong>${g.title}</strong><br/><span style="font-size:11px;">${g.detail}<br/>${g.time} · MAGMA Indonesia, PVMBG</span>`,
        )
        .addTo(layerGroups.landslide)
    })

  store.areas
    .filter((a) => /tinggi|menengah/i.test(a.groundMove))
    .forEach((a) => {
      const bg = /tinggi/i.test(a.groundMove) ? '#B54708' : '#A16207'
      const shortLvl = a.groundMove.replace('Kerentanan ', '')
      const areaSlidePin = L.divIcon({
        className: '',
        html: `<div style="display:flex;align-items:center;gap:5px;transform:translate(-8px,2px);">
          <span style="width:16px;height:16px;border-radius:999px;background:${bg};border:2px solid #ffffff;box-shadow:0 2px 6px rgba(24,26,25,.26);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"><path d="M3 7h6l9 10h3"/></svg>
          </span>
          <span style="background:rgba(255,255,255,0.96);color:${bg};border:1px solid rgba(161,98,7,0.35);font:700 10px/1 'Plus Jakarta Sans',sans-serif;padding:3px 7px;border-radius:999px;box-shadow:0 2px 6px rgba(24,26,25,.16);white-space:nowrap;">Longsor ${shortLvl} · ${a.name}</span>
        </div>`,
        iconSize: [0, 0],
      })
      L.marker([a.lat, a.lng], { icon: areaSlidePin })
        .bindPopup(
          `<strong>${a.name}</strong><br/><span style="font-size:11px;">Kerentanan Gerakan Tanah: <b>${a.groundMove}</b><br/>Sumber: MAGMA Indonesia, PVMBG</span>`,
        )
        .addTo(layerGroups.landslide)
    })
}

function syncMapLayers() {
  if (!map) return
  Object.keys(layerGroups).forEach((k) => {
    const active = !!store.layerState[k]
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
  if (areaFocusLayer && map) {
    map.removeLayer(areaFocusLayer)
    areaFocusLayer = null
  }
  areaPinMarker = null
  areaFocusMeta = null
  if (map) map.getContainer().classList.remove('ps-focus')
  focusedAreaChip.value = null
}

function buildAreaPinIcon(label) {
  return tagIcon(
    `<div class="ps-pin"><span class="ps-pin-halo"></span><svg viewBox="0 0 32 42"><path d="M16 41 C16 41 3 26 3 16 A13 13 0 1 1 29 16 C29 26 16 41 16 41Z" fill="#0F6E56" stroke="#fff" stroke-width="2.2"/><circle cx="16" cy="16" r="5" fill="#fff"/></svg><span class="ps-pin-name">${label}</span></div>`,
  )
}

function buildAreaPopupHtml(a, g, v, c, liveData) {
  const krbLabel = liveData
    ? liveData.volcano?.namobj || 'Di luar KRB Gunung Api yang terpetakan'
    : a.krb
  return `
    <div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:200px;">
      <div style="font-weight:800;font-size:13px;color:#181A19;">${a.name}</div>
      <div style="font-size:11px;color:#575B58;">${a.regency}</div>
      <div style="margin-top:6px;font-size:11.5px;line-height:1.5;color:#181A19;">
        <b>${fmtNum(g.D)} km</b> dari puncak G. ${v.ga_nama_gapi} (${arahLabel(g.brg)})<br/>
        Radius resmi ${g.R} km · <b style="color:${g.inside ? c.hex : '#0F6E56'}">${g.inside ? 'di dalam' : 'di luar'} radius</b><br/>
        ${krbLabel}
      </div>
      <div style="margin-top:5px;font-size:10px;color:#575B58;">Sumber: MAGMA Indonesia, PVMBG</div>
    </div>`
}

const tagIcon = (html) => L.divIcon({ className: '', html, iconSize: [0, 0] })

function focusAreaLocal(id) {
  const a =
    id === 'custom-map-point' && store.selectedArea?.id === 'custom-map-point'
      ? store.selectedArea
      : store.areas.find((x) => x.id === id)
  if (!a || !map) return
  const g = areaGeo(a, store.volcanoes)
  const v = g.v
  const c = levelMeta(v.ga_status)
  const V = [v.ga_lat_gapi, v.ga_lon_gapi]
  const P = [a.lat, a.lng]

  clearAreaFocusLocal()
  if (window.innerWidth < 1024) store.leftSheetOpen = false
  map.getContainer().classList.add('ps-focus')
  const grp = (areaFocusLayer = L.layerGroup().addTo(map))

  if (!g.far) {
    const ext = Math.max(g.D, g.R) * 1.15
    const step = niceStep(ext)
    for (let i = 1; i <= 6; i++) {
      const k = +(i * step).toFixed(2)
      if (k > ext) break
      L.circle(V, {
        radius: k * 1000,
        color: '#3F4341',
        weight: 1.2,
        opacity: 0.45,
        dashArray: '2 7',
        fill: false,
        interactive: false,
      }).addTo(grp)
      if (Math.abs(k - g.R) > step * 0.3) {
        L.marker(destPoint(V[0], V[1], g.brg + 90, k), {
          icon: tagIcon(`<span class="ps-tag ps-ring-tag">${k} km</span>`),
          interactive: false,
          keyboard: false,
        }).addTo(grp)
      }
    }
  }

  L.circle(V, {
    radius: g.R * 1000,
    color: c.hex,
    weight: 14,
    opacity: 0.12,
    fill: false,
    interactive: false,
  }).addTo(grp)

  const zone = L.circle(V, {
    radius: g.R * 1000,
    color: c.hex,
    weight: 3,
    dashArray: '10 8',
    className: 'ps-dash',
    fillColor: c.hex,
    fillOpacity: 0.2,
    interactive: false,
  }).addTo(grp)

  const ob = toRad(g.brg + 180)
  const ox = Math.sin(ob) * 18
  const oy = -Math.cos(ob) * 18
  L.marker(destPoint(V[0], V[1], g.brg + 180, g.R), {
    icon: tagIcon(
      `<span class="ps-tag ps-rad-tag lg" style="background:${c.hex};transform:translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))">Radius resmi ${g.R} km</span>`,
    ),
    interactive: false,
    keyboard: false,
  }).addTo(grp)

  const E = destPoint(V[0], V[1], g.brg, g.R)
  if (g.inside) {
    L.polyline([V, P], { color: '#FFFFFF', weight: 8, opacity: 0.9, interactive: false }).addTo(grp)
    L.polyline([V, P], {
      color: c.hex,
      weight: 4,
      dashArray: '10 10',
      className: 'ps-flow',
      interactive: false,
    }).addTo(grp)
  } else {
    L.polyline([V, E], {
      color: c.hex,
      weight: 3,
      dashArray: '1 8',
      lineCap: 'round',
      interactive: false,
    }).addTo(grp)
    L.polyline([E, P], { color: '#FFFFFF', weight: 9, opacity: 0.9, interactive: false }).addTo(grp)
    L.polyline([E, P], {
      color: '#0F6E56',
      weight: 4.5,
      dashArray: '10 10',
      className: 'ps-flow',
      interactive: false,
    }).addTo(grp)
    L.circleMarker(E, {
      radius: 5.5,
      color: c.hex,
      weight: 3,
      fillColor: '#FFFFFF',
      fillOpacity: 1,
      interactive: false,
    }).addTo(grp)
  }

  const mid = [(V[0] + P[0]) / 2, (V[1] + P[1]) / 2]
  L.marker(mid, {
    icon: tagIcon(
      `<span class="ps-tag ps-dist-tag"><b>${fmtNum(g.D)} km</b> dari puncak<i></i><em style="color:${g.inside ? c.hex : '#0F6E56'}">${fmtNum(g.margin)} km ${g.inside ? 'di dalam' : 'di luar'} radius</em></span>`,
    ),
    interactive: false,
    keyboard: false,
    zIndexOffset: 500,
  }).addTo(grp)

  L.marker(V, {
    icon: tagIcon(`<span class="ps-peak-halo" style="--c:${c.hex}"></span>`),
    interactive: false,
    keyboard: false,
    zIndexOffset: -500,
  }).addTo(grp)

  const liveData = store.areaLiveHazards[a.id]?.data || null
  areaFocusMeta = { g, v, c }

  const pin = L.marker(P, {
    icon: buildAreaPinIcon(a.name),
    zIndexOffset: 1000,
    title: a.name,
  }).addTo(grp)

  pin.bindPopup(buildAreaPopupHtml(a, g, v, c, liveData), { offset: [0, -36], maxWidth: 250 })
  areaPinMarker = pin

  focusedAreaChip.value = {
    name: a.name,
    volName: v.ga_nama_gapi,
    distKm: fmtNum(g.D),
    radiusKm: g.R,
    inside: g.inside,
    hex: c.hex,
  }

  setTimeout(() => {
    if (!map) return
    map.invalidateSize({ animate: false, pan: false })
    const pad = getVisibleMapPadding()
    map.fitBounds(zone.getBounds().extend(P), {
      paddingTopLeft: [pad.left, pad.top],
      paddingBottomRight: [pad.right, pad.bottom],
      maxZoom: 13,
    })
  }, 220)
}

function handleToggleLayer(k) {
  store.toggleLayer(k)
  if (!map) return
  if (store.layerState[k]) {
    const b = map.getBounds()
    let pts = []
    if (k === 'krb') pts = store.areas.map((a) => [a.lat, a.lng])
    else if (k === 'vona') {
      pts = store.volcanoes.filter((v) => v.has_vona).map((v) => [v.ga_lat_gapi, v.ga_lon_gapi])
    } else if (k === 'landslide') {
      pts = [
        ...store.events.filter((e) => e.type === 'landslide').map((e) => [e.lat, e.lng]),
        ...store.areas
          .filter((a) => /tinggi|menengah/i.test(a.groundMove))
          .map((a) => [a.lat, a.lng]),
      ]
    } else if (k === 'quake') {
      pts = [
        ...store.events.filter((e) => e.type === 'quake').map((e) => [e.lat, e.lng]),
        ...store.areas.map((a) => [a.lat, a.lng]),
      ]
    }
    const anyVisible = pts.some((p) => b.contains(p))
    if (pts.length && !anyVisible) {
      const pad = getVisibleMapPadding()
      map.fitBounds(L.latLngBounds(pts), {
        paddingTopLeft: [pad.left, pad.top],
        paddingBottomRight: [pad.right, pad.bottom],
        maxZoom: 9,
      })
    }
  }
}

function setVolcanoFilter(mode) {
  store.volcanoMapFilter = mode
  store.layerState.volcano = true
}

function onResize() {
  if (map) map.invalidateSize({ animate: false, pan: false })
}

watch(
  () => store.layerState,
  () => {
    renderVolcanoMarkers()
    syncMapLayers()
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
  () => [store.volcanoes, store.selectedVolcanoCode],
  () => {
    renderVolcanoMarkers()
  },
  { deep: true },
)

watch(
  () => store.panCommand,
  (cmd) => {
    if (!cmd || !map) return
    nextTick(() => {
      setTimeout(() => {
        if (!map) return
        map.invalidateSize({ animate: false, pan: false })
        const targetZoom = cmd.useMaxZoom ? Math.max(map.getZoom(), cmd.zoom) : cmd.zoom
        safePanTo(cmd.lat, cmd.lng, targetZoom, cmd.animate)
        if (store.openEventPopupId && eventMarkers[store.openEventPopupId]) {
          const evId = store.openEventPopupId
          store.openEventPopupId = null
          setTimeout(() => eventMarkers[evId]?.openPopup(), 450)
        }
      }, 60)
    })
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
    if (focusedAreaChip.value) {
      focusedAreaChip.value = { ...focusedAreaChip.value, name: a.name }
    }
    if (areaPinMarker && areaFocusMeta) {
      const liveData = store.areaLiveHazards[a.id]?.data || null
      areaPinMarker.setIcon(buildAreaPinIcon(a.name))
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
    fitIndonesiaCenter(true)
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
  () => [store.trayMode, store.leftSheetOpen],
  () => {
    nextTick(() => {
      if (map) map.invalidateSize({ animate: false, pan: false })
      setTimeout(() => {
        if (!map) return
        map.invalidateSize({ animate: false, pan: false })
        if (map.getZoom() <= 6 && !store.focusedAreaId && !store.selectedVolcanoCode) {
          fitIndonesiaCenter(true)
        }
      }, 150)
    })
  },
)

watch(
  () => store.isPickingMapLocation,
  (picking) => {
    if (!map) return
    map.getContainer().style.cursor = picking ? 'crosshair' : ''
  },
)

onMounted(() => {
  injectZoomRuleCss()
  map = L.map(mapEl.value, {
    center: [-2.5, 118.0],
    zoom: 5,
    minZoom: 5,
    maxZoom: 17,
    maxBounds: MAP_PAN_BOUNDS,
    maxBoundsViscosity: 1.0,
    worldCopyJump: false,
    zoomControl: false,
  })
  fitIndonesiaCenter(false)
  applyBasemap()
  renderVolcanoMarkers()
  renderStaticHazardLayers()

  const zoomCls = () => {
    if (!map) return
    const el = map.getContainer()
    el.className = el.className.replace(/\bpsz\d+\b/g, '').trim() + ' psz' + Math.round(map.getZoom())
  }
  map.on('zoomend', zoomCls)
  map.on('moveend', () => {
    if (map) emit('bounds-change', map.getBounds())
  })
  map.on('click', (e) => {
    const lat = Number(e.latlng.lat.toFixed(5))
    const lng = Number(e.latlng.lng.toFixed(5))
    if (store.isPickingMapLocation) {
      store.handleMapPickLocation(lat, lng)
      return
    }
    if (store.activePanelTab === 'desa') {
      store.selectCustomMapArea(lat, lng, 'map')
    }
  })
  zoomCls()
  syncMapLayers()
  emit('bounds-change', map.getBounds())

  if (typeof ResizeObserver !== 'undefined' && mapEl.value) {
    resizeObserver = new ResizeObserver(() => {
      if (map) map.invalidateSize({ animate: false, pan: false })
    })
    resizeObserver.observe(mapEl.value)
  }
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (map) {
    map.remove()
    map = null
  }
})
</script>

<template>
  <div class="relative flex-1 min-h-0 w-full">
    <div ref="mapEl" class="w-full h-full"></div>

    <!-- SUBTLE WMS LOADING INDICATOR -->
    <div
      v-if="wmsLoadingCount > 0 && !store.isPickingMapLocation"
      class="absolute top-14 left-1/2 -translate-x-1/2 z-20 bg-white/95 backdrop-blur-md border border-black/5 text-ink text-[11px] font-semibold px-3 py-1.5 rounded-full shadow-float flex items-center gap-2 pointer-events-none"
    >
      <svg
        class="w-3.5 h-3.5 text-basalt animate-spin"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.2"
      >
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
      </svg>
      <span>Memuat layer WMS PVMBG...</span>
    </div>

    <!-- MAP PICK LOCATION BANNER -->
    <div
      v-if="store.isPickingMapLocation"
      class="absolute top-14 left-1/2 -translate-x-1/2 z-30 bg-ink text-white text-xs font-semibold px-3.5 py-2 rounded-full shadow-float flex items-center gap-3 whitespace-nowrap"
    >
      <span>Klik titik mana saja di peta Indonesia untuk cek zona siaga</span>
      <button
        type="button"
        class="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold cursor-pointer"
        @click="store.cancelPickMapLocation()"
      >
        Batal
      </button>
    </div>

    <!-- TOP-LEFT & TOP-RIGHT MAP CONTROLS -->
    <div
      :class="[
        'absolute top-2.5 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none transition-all',
        store.leftSheetOpen ? 'left-3 lg:left-[312px] xl:left-[324px]' : 'left-3',
      ]"
    >
      <div class="flex flex-wrap items-center gap-2 pointer-events-auto">
        <button
          v-if="!store.leftSheetOpen"
          type="button"
          class="h-9 px-3.5 rounded-full bg-white/95 backdrop-blur-md border border-black/5 shadow-float text-xs font-bold text-ink hover:border-basalt/40 flex items-center gap-2 transition-colors cursor-pointer"
          @click="store.leftSheetOpen = true"
        >
          <svg
            class="w-3.5 h-3.5 text-basalt"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
          >
            <path d="M3 12h18M3 6h18M3 18h18" />
          </svg>
          <span>Buka Panel</span>
        </button>

        <div
          class="bg-white/95 backdrop-blur-md border border-black/5 rounded-full shadow-float p-1 flex items-center gap-0.5 text-[11px] font-semibold tabular-nums"
        >
          <button
            type="button"
            :class="
              store.volcanoMapFilter === 'all'
                ? 'px-2.5 py-1 rounded-full bg-ink text-white transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer'
                : 'px-2.5 py-1 rounded-full text-slatex hover:bg-paper transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer'
            "
            @click="setVolcanoFilter('all')"
          >
            Semua ({{ volcanoCounts.total }})
          </button>
          <button
            type="button"
            :class="
              store.volcanoMapFilter === 'active'
                ? 'px-2.5 py-1 rounded-full bg-ink text-white transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer'
                : 'px-2.5 py-1 rounded-full text-slatex hover:bg-paper transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer'
            "
            @click="setVolcanoFilter('active')"
          >
            <span class="w-2 h-2 rounded-full bg-lvl3"></span>Aktif ({{ volcanoCounts.active }})
          </button>
          <button
            type="button"
            :class="
              store.volcanoMapFilter === 'normal'
                ? 'px-2.5 py-1 rounded-full bg-ink text-white transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer'
                : 'px-2.5 py-1 rounded-full text-slatex hover:bg-paper transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer'
            "
            @click="setVolcanoFilter('normal')"
          >
            <span class="w-2 h-2 rounded-full bg-lvl1"></span>Normal ({{ volcanoCounts.normal }})
          </button>
        </div>
      </div>

      <div class="flex items-center gap-1.5 pointer-events-auto">
        <button
          type="button"
          title="Lihat arti warna & simbol peta"
          class="h-9 px-3 rounded-full bg-white/95 backdrop-blur-md border border-black/5 shadow-float hover:border-basalt/40 text-[11px] font-semibold text-ink flex items-center gap-1.5 transition-colors cursor-pointer"
          @click="store.legendOpen = !store.legendOpen"
        >
          <span
            class="w-4 h-4 rounded-full bg-basalt-soft text-basalt font-bold text-[10px] flex items-center justify-center"
          >
            ?
          </span>
          <span class="hidden sm:inline">Legenda</span>
        </button>
      </div>
    </div>

    <!-- LEGEND POPOVER -->
    <div
      v-if="store.legendOpen"
      :class="[
        'absolute top-13 right-3 z-30 w-[248px] overflow-y-auto thin-scroll bg-white/96 backdrop-blur-md border border-black/5 rounded-2xl shadow-float p-2.5 text-[10.5px] space-y-2',
        store.trayMode === 'closed' ? 'max-h-[48vh]' : 'max-h-[38vh]',
      ]"
    >
      <div class="flex items-center justify-between border-b border-hairline pb-1.5">
        <strong class="text-ink text-[11px] font-extrabold">Arti Simbol &amp; Warna</strong>
        <button
          type="button"
          aria-label="Tutup legenda"
          class="w-6 h-6 rounded-md hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          @click="store.legendOpen = false"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Bagian 1: Status Gunung Api (Grid 2 Kolom Ringkas) -->
      <div class="space-y-1">
        <div class="text-[9.5px] font-bold uppercase tracking-wide text-slatex">
          Status Gunung Api
        </div>
        <div class="grid grid-cols-2 gap-1 text-ink font-semibold text-[10px]">
          <div class="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-lvl4/10">
            <span class="w-2 h-2 rounded-full bg-lvl4 shrink-0"></span>
            <span>L4 · Awas</span>
          </div>
          <div class="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-lvl3/10">
            <span class="w-2 h-2 rounded-full bg-lvl3 shrink-0"></span>
            <span>L3 · Siaga</span>
          </div>
          <div class="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-lvl2/10">
            <span class="w-2 h-2 rounded-full bg-lvl2 shrink-0"></span>
            <span>L2 · Waspada</span>
          </div>
          <div class="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-lvl1/10">
            <span class="w-2 h-2 rounded-full bg-lvl1 shrink-0"></span>
            <span>L1 · Normal</span>
          </div>
        </div>
      </div>

      <!-- Bagian 2: Layer Peta (Grid 2 Kolom Ringkas & Jelas) -->
      <div class="space-y-1 pt-1.5 border-t border-hairline text-slatex">
        <div class="text-[9.5px] font-bold uppercase tracking-wide text-slatex">Layer Peta</div>
        <div class="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px]">
          <div class="flex items-center gap-1.5">
            <span
              class="w-2.5 h-2.5 rounded-full border-2 border-dashed border-lvl3 bg-lvl3/10 shrink-0"
            ></span>
            <span class="truncate">Radius Resmi</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded bg-lvl4/10 border border-lvl4 shrink-0"></span>
            <span class="truncate">KRB Gunungapi</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded bg-basalt-soft border border-basalt shrink-0"></span>
            <span class="truncate">VAR Kegempaan</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full border-2 border-lvl3 bg-lvl3/20 shrink-0"></span>
            <span class="truncate">VONA &amp; Angin</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-amber-400 border border-amber-800 shrink-0"></span>
            <span class="truncate">Longsor / ZKGT</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-basalt/30 border-2 border-basalt shrink-0"></span>
            <span class="truncate">Gempa MMI</span>
          </div>
        </div>
      </div>

      <!-- Lipatan Collapsible: Legenda Teknis WMS (PVMBG) -->
      <details v-if="activeWmsLegends.length" class="pt-1.5 border-t border-hairline group">
        <summary
          class="cursor-pointer list-none flex items-center justify-between text-[10px] font-bold text-ink hover:text-basalt transition-colors"
        >
          <span>Legenda Teknis WMS (PVMBG)</span>
          <svg
            class="w-3 h-3 text-slatex transition-transform group-open:rotate-180"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <p class="text-[9.5px] text-slatex mt-1 leading-snug">
          Simbol teknis bawaan server peta PVMBG untuk layer WMS aktif.
        </p>
        <div class="mt-1.5 space-y-1.5">
          <div v-for="leg in activeWmsLegends" :key="leg.layer" class="space-y-1">
            <div class="text-[9.5px] font-semibold text-ink">{{ leg.label }}</div>
            <img
              :src="leg.url"
              :alt="leg.label"
              class="max-w-full max-h-24 object-contain rounded-lg border border-hairline bg-paper p-1"
              loading="lazy"
            />
          </div>
        </div>
      </details>
    </div>

    <!-- AREA FOCUS OVERLAY CHIP -->
    <div
      v-if="focusedAreaChip"
      :class="[
        'ps-focus-chip transition-all',
        store.leftSheetOpen ? 'lg:!left-[312px] xl:!left-[324px]' : '',
      ]"
    >
      <span
        style="width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0"
        :style="{ background: focusedAreaChip.inside ? focusedAreaChip.hex : '#0F6E56' }"
      ></span>
      <div style="min-width: 0">
        <b>{{ focusedAreaChip.name }}</b>
        <small>
          {{ focusedAreaChip.distKm }} km dari G. {{ focusedAreaChip.volName }} ·
          {{ focusedAreaChip.inside ? 'di dalam' : 'di luar' }} radius
          {{ focusedAreaChip.radiusKm }} km
        </small>
      </div>
      <button
        type="button"
        aria-label="Tutup fokus wilayah"
        title="Tutup"
        class="flex items-center justify-center cursor-pointer"
        @click="store.clearAreaFocus()"
      >
        <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- BOTTOM-CENTER FLOATING FILTER BAR -->
    <div
      :class="[
        'absolute -translate-x-1/2 z-20 max-w-[calc(100%-7.5rem)] transition-all',
        store.leftSheetOpen
          ? 'left-1/2 lg:left-[calc(50%+130px)] lg:max-w-[calc(100%-410px)]'
          : 'left-1/2',
        store.trayMode === 'closed'
          ? 'bottom-3'
          : store.trayMode === 'minimized'
            ? 'bottom-[64px]'
            : store.trayMode === 'expanded'
              ? 'hidden'
              : 'bottom-[256px] hidden sm:block',
      ]"
    >
      <div
        class="bg-white/95 backdrop-blur border border-black/5 rounded-full shadow-float p-1 flex items-center gap-1 text-[11px] font-semibold overflow-x-auto thin-scroll"
      >
        <button
          v-for="pill in [
            { key: 'volcano', label: 'Gunung Api', dot: 'bg-white' },
            { key: 'radius', label: 'Radius', dot: 'border border-dashed border-current' },
            { key: 'krb', label: 'KRB', dot: 'bg-lvl4' },
            { key: 'var', label: 'VAR', dot: 'bg-basalt' },
            { key: 'vona', label: 'VONA', dot: 'bg-lvl3' },
            { key: 'landslide', label: 'Longsor', dot: 'bg-amber-400' },
            { key: 'quake', label: 'Gempa MMI', dot: 'bg-emerald-300' },
            { key: 'tsunami', label: 'Tsunami', dot: 'bg-sky-500' },
          ]"
          :key="pill.key"
          type="button"
          :class="
            store.layerState[pill.key]
              ? 'px-2.5 py-1 rounded-full bg-basalt text-white transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer'
              : 'px-2.5 py-1 rounded-full bg-transparent text-slatex hover:bg-paper transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer'
          "
          @click="handleToggleLayer(pill.key)"
        >
          <span :class="['w-2 h-2 rounded-full shrink-0', pill.dot]"></span>
          {{ pill.label }}
        </button>
      </div>
    </div>

    <!-- BOTTOM-RIGHT GPS, RESET & ZOOM CONTROLS -->
    <div class="absolute bottom-3 right-3 z-20 flex flex-col gap-1.5">
      <button
        type="button"
        title="Deteksi Lokasi GPS Saya"
        aria-label="Deteksi Lokasi GPS Saya"
        :disabled="store.gpsLocating"
        :class="
          store.selectedArea?.id === 'custom-map-point' && store.selectedArea?.sourceType === 'gps'
            ? 'w-9 h-9 rounded-xl bg-basalt text-white border border-basalt shadow-float flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60'
            : 'w-9 h-9 rounded-xl bg-white/95 backdrop-blur-md border border-black/5 shadow-float flex items-center justify-center text-slatex hover:text-basalt hover:border-basalt/40 transition-colors cursor-pointer disabled:opacity-60'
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
        title="Reset Peta & Hapus Titik Lokasi"
        aria-label="Reset Peta dan Hapus Titik Lokasi"
        class="w-9 h-9 rounded-xl bg-white/95 backdrop-blur-md border border-black/5 shadow-float flex items-center justify-center text-slatex hover:text-lvl4 hover:border-lvl4/40 transition-colors cursor-pointer"
        @click="store.resetMapView()"
      >
        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      </button>
      <div
        class="bg-white/95 backdrop-blur-md border border-black/5 rounded-xl shadow-float flex flex-col overflow-hidden text-ink"
      >
        <button
          type="button"
          title="Perbesar peta"
          aria-label="Perbesar peta"
          class="w-9 h-9 flex items-center justify-center hover:bg-paper border-b border-hairline font-bold text-base cursor-pointer"
          @click="store.zoomMap(1)"
        >
          +
        </button>
        <button
          type="button"
          title="Perkecil peta"
          aria-label="Perkecil peta"
          class="w-9 h-9 flex items-center justify-center hover:bg-paper font-bold text-base cursor-pointer"
          @click="store.zoomMap(-1)"
        >
          −
        </button>
      </div>
    </div>
  </div>
</template>
