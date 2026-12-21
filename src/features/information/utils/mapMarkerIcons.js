/**
 * Custom inline SVG map marker icons & Leaflet divIcon builders for Peta Siaga.
 * 100% open-source custom inline SVGs (0 external assets, 0 emojis, 0 network requests).
 *
 * Anti-bug Leaflet guarantee:
 * - Every marker uses `className: 'ps-leaflet-icon'` with explicit `iconSize: [size, size]`
 *   and `iconAnchor: [size / 2, size / 2]`.
 * - Hover/selected `scale(...)` and animations are ONLY applied to the inner `.ps-marker`
 *   child, NEVER to `.leaflet-marker-icon`, preserving exact PVMBG API coordinates.
 */

export function svgVolcanoL1(px = 12) {
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 4.5 3.5 19.5h8.5V4.5Z" fill="#FFFFFF"/>
    <path d="M12 4.5v15h8.5L12 4.5Z" fill="#FFFFFF" fill-opacity="0.76"/>
  </svg>`
}

export function svgVolcanoL2(px = 14) {
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9.2 7.5 3.5 19.5H12v-10l-2.8-2Z" fill="#FFFFFF"/>
    <path d="M14.8 7.5 20.5 19.5H12v-10l2.8-2Z" fill="#FFFFFF" fill-opacity="0.78"/>
    <path d="M9.2 7.5h5.6l-1.3 2.3h-3l-1.3-2.3Z" fill="#FEF08A"/>
  </svg>`
}

export function svgVolcanoL3(px = 16) {
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true">
    <g class="ps-plume-anim">
      <path d="M10.5 7.4c-1 0-1.8-.6-1.8-1.4 0-.6.4-1.1 1-1.3-.2-.3-.3-.6-.3-.9 0-1 .9-1.8 2.1-1.8.8 0 1.5.4 1.9 1 .3-.2.7-.3 1.1-.3 1.1 0 2 .8 2 1.8 0 .9-.7 1.6-1.6 1.7-.3.7-1 1.2-1.9 1.2h-2.5Z" fill="#FFFFFF" fill-opacity="0.92"/>
    </g>
    <path d="M9.2 10 3.5 20.5H12v-8.8L9.2 10Z" fill="#FFFFFF"/>
    <path d="M14.8 10 20.5 20.5H12v-8.8l2.8-1.7Z" fill="#FFFFFF" fill-opacity="0.78"/>
    <path d="M9.3 10h5.4l-1.2 2h-3l-1.2-2Z" fill="#FDE047"/>
  </svg>`
}

export function svgVolcanoL4(px = 17) {
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true">
    <g class="ps-plume-anim">
      <path d="M9.8 7.8c-1.1 0-2-.7-2-1.6 0-.6.4-1.2 1.1-1.4-.2-.3-.3-.6-.3-1 0-1.1 1-2 2.3-2 .9 0 1.7.5 2.1 1.2.4-.2.8-.3 1.3-.3 1.2 0 2.2.9 2.2 2 0 1-.8 1.8-1.8 1.9-.3.7-1.1 1.2-2.1 1.2H9.8Z" fill="#FFFFFF"/>
      <circle cx="6.2" cy="8.2" r="0.9" fill="#FEF08A"/>
      <circle cx="17.8" cy="7.5" r="0.9" fill="#FEF08A"/>
    </g>
    <path d="M9.2 10.2 3.3 20.8H12v-8.8l-2.8-1.8Z" fill="#FFFFFF"/>
    <path d="M14.8 10.2 20.7 20.8H12v-8.8l2.8-1.8Z" fill="#FFFFFF" fill-opacity="0.78"/>
    <path d="M9.2 10.2h5.6l-1.2 2.2h-3.2l-1.2-2.2Z" fill="#FEF08A"/>
  </svg>`
}

export function svgQuake(px = 14) {
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M2 12h4l2.4-6.2L12 18.2l2.6-8.4 1.8 2.2H22"/>
  </svg>`
}

export function svgLandslide(px = 14) {
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 20h15.5l-5.2-7.2-2.8 2.4-2.8-3.8L3 20Z" fill="#FFFFFF"/>
    <path d="M3 10.5l4.5 1.8 1.5-2.3L3 7.5v3Z" fill="#FFFFFF" fill-opacity="0.75"/>
    <circle cx="15.2" cy="7.2" r="2.2" fill="#FDE68A"/>
    <circle cx="19.4" cy="11.2" r="1.7" fill="#FFFFFF"/>
    <circle cx="18.2" cy="15.4" r="1.2" fill="#FDE68A"/>
  </svg>`
}

export const VOLCANO_MARKER_STYLES = {
  1: {
    gradient: 'linear-gradient(135deg, #10B981 0%, #067647 100%)',
    svgFn: svgVolcanoL1,
    svgPx: 12,
    legendSvgPx: 11,
  },
  2: {
    gradient: 'linear-gradient(135deg, #D97706 0%, #A16207 100%)',
    svgFn: svgVolcanoL2,
    svgPx: 14,
    legendSvgPx: 12,
  },
  3: {
    gradient: 'linear-gradient(135deg, #F97316 0%, #C2410C 100%)',
    svgFn: svgVolcanoL3,
    svgPx: 16,
    legendSvgPx: 12,
  },
  4: {
    gradient: 'linear-gradient(135deg, #EF4444 0%, #B42318 100%)',
    svgFn: svgVolcanoL4,
    svgPx: 17,
    legendSvgPx: 13,
  },
}

export const QUAKE_MARKER_TIERS = {
  major: {
    gradient: 'linear-gradient(135deg, #EF4444 0%, #B42318 100%)',
    waveColor: '#EF4444',
    hex: '#B42318',
    bg: '#FEF3F2',
    border: 'rgba(180,35,24,0.28)',
  },
  moderate: {
    gradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
    waveColor: '#F59E0B',
    hex: '#D97706',
    bg: '#FFFBEB',
    border: 'rgba(217,119,6,0.28)',
  },
  minor: {
    gradient: 'linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%)',
    waveColor: '#38BDF8',
    hex: '#0284C7',
    bg: '#F0F9FF',
    border: 'rgba(2,132,199,0.28)',
  },
}

export const LANDSLIDE_MARKER_GRADIENT = 'linear-gradient(135deg, #D97706 0%, #92400E 100%)'
export const CLUSTER_MARKER_GRADIENT = 'linear-gradient(135deg, #0F8A5F 0%, #065F46 100%)'

export function getQuakeMarkerTier(magnitude) {
  const m = Number(magnitude)
  if (Number.isFinite(m) && m >= 6.0) return QUAKE_MARKER_TIERS.major
  if (Number.isFinite(m) && m >= 5.0) return QUAKE_MARKER_TIERS.moderate
  return QUAKE_MARKER_TIERS.minor
}

export function getVolcanoPinSize(status, isLowZoom = false) {
  if (status === 4) return 30
  if (status === 3) return 27
  if (status === 2) return isLowZoom ? 22 : 24
  return isLowZoom ? 19 : 21
}

export function buildVolcanoMarkerIcon(
  L,
  {
    status = 1,
    isLowZoom = false,
    isSelected = false,
    hasRecentVen = false,
    selectedLabelHtml = '',
  },
) {
  const level = Math.min(4, Math.max(1, Number(status) || 1))
  const style = VOLCANO_MARKER_STYLES[level]
  const size = getVolcanoPinSize(level, isLowZoom)
  const pulseClass = level === 4 ? 'ps-pulse-l4' : level === 3 ? 'ps-pulse-l3' : ''
  const selectedClass = isSelected ? 'is-selected' : ''
  const venDotHtml = hasRecentVen
    ? '<span style="position:absolute;top:-2px;right:-2px;width:9px;height:9px;border-radius:9999px;background:#DC2626;border:1.5px solid #FFFFFF;box-shadow:0 1px 3px rgba(0,0,0,0.35);box-sizing:border-box;pointer-events:none;z-index:3;"></span>'
    : ''

  return L.divIcon({
    className: 'ps-leaflet-icon',
    html: `<div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;box-sizing:border-box;">
      <div class="ps-marker ps-badge-circle ${pulseClass} ${selectedClass}" style="width:${size}px;height:${size}px;box-sizing:border-box;background:${style.gradient};">
        ${style.svgFn(style.svgPx)}
        ${venDotHtml}
      </div>
      ${selectedLabelHtml}
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

export function buildClusterMarkerIcon(L, { count = 2 }) {
  const size = count >= 10 ? 28 : 24
  return L.divIcon({
    className: 'ps-leaflet-icon',
    html: `<div class="ps-marker ps-badge-circle ps-cluster-badge" style="width:${size}px;height:${size}px;box-sizing:border-box;background:${CLUSTER_MARKER_GRADIENT};">
      <span>${count}</span>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

export function buildQuakeMarkerIcon(
  L,
  { magnitude = null, shouldRipple = false, isSelected = false, selectedLabelHtml = '' },
) {
  const tier = getQuakeMarkerTier(magnitude)
  const m = Number(magnitude)
  const isSignificant = Number.isFinite(m) && m >= 5.0
  const size = isSignificant ? 27 : 23
  const svgPx = isSignificant ? 15 : 13
  const rippleClass = shouldRipple ? 'ps-quake-ripple' : ''
  const selectedClass = isSelected ? 'is-selected' : ''

  return L.divIcon({
    className: 'ps-leaflet-icon',
    html: `<div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;box-sizing:border-box;">
      <div class="ps-marker ps-badge-quake ${rippleClass} ${selectedClass}" style="width:${size}px;height:${size}px;box-sizing:border-box;background:${tier.gradient};--wave-color:${tier.waveColor};">
        ${svgQuake(svgPx)}
      </div>
      ${selectedLabelHtml}
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

export function buildLandslideMarkerIcon(L, { isSelected = false }) {
  const size = 24
  const selectedClass = isSelected ? 'is-selected' : ''

  return L.divIcon({
    className: 'ps-leaflet-icon',
    html: `<div class="ps-marker ps-badge-squircle ${selectedClass}" style="width:${size}px;height:${size}px;box-sizing:border-box;background:${LANDSLIDE_MARKER_GRADIENT};">
      ${svgLandslide(14)}
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

/**
 * Reusable static mini-symbol builders for the Legend popover so every legend symbol
 * uses the exact same SVG silhouette, shape, and gradient as its map marker.
 */
export function buildLegendVolcanoBadge(level = 1) {
  const style = VOLCANO_MARKER_STYLES[level] || VOLCANO_MARKER_STYLES[1]
  return `<span class="ps-badge-circle inline-flex items-center justify-center shrink-0" style="width:20px;height:20px;border-width:1.5px;background:${style.gradient};">${style.svgFn(style.legendSvgPx)}</span>`
}

export function buildLegendQuakeBadge(tierKey = 'minor') {
  const tier = QUAKE_MARKER_TIERS[tierKey] || QUAKE_MARKER_TIERS.minor
  return `<span class="ps-badge-quake inline-flex items-center justify-center shrink-0" style="width:19px;height:19px;border-width:1.5px;box-shadow:0 1px 4px rgba(0,0,0,0.25);background:${tier.gradient};">${svgQuake(11)}</span>`
}

export function buildLegendLandslideBadge() {
  return `<span class="ps-badge-squircle inline-flex items-center justify-center shrink-0" style="width:19px;height:19px;border-width:1.5px;box-shadow:0 1px 4px rgba(0,0,0,0.25);background:${LANDSLIDE_MARKER_GRADIENT};">${svgLandslide(11)}</span>`
}

export function buildLegendClusterBadge() {
  return `<span class="ps-badge-circle ps-cluster-badge inline-flex items-center justify-center shrink-0" style="width:19px;height:19px;border-width:1.5px;font-size:9.5px;box-shadow:0 1px 4px rgba(0,0,0,0.25);background:${CLUSTER_MARKER_GRADIENT};">5</span>`
}
