/**
 * MAGMA OPEN API v2 & PVMBG Public WMS Endpoints
 * Referensi: Postman Collection MAGMA - OPEN API v2 (Public)
 * Catatan: Endpoint WMS publik (pmbgi:*) DILARANG memanggil GetCapabilities (ditolak 403).
 */

export const MAGMA_VERSIONS = {
  v1: '/api/v1',
  v2: '/api/v2',
  public: '/api/public',
}

export const WMS_PUBLIC_URL =
  'https://vsi.esdm.go.id/data/api/public/geohazard/map-layer/wms'

export const WMS_BOUNDS = [
  [-12.5, 92.0],
  [8.5, 148.0],
]

export const WMS_LAYERS = { 
  KRB_GUNUNGAPI: 'pmbgi:KRB_GA_2023_KSP',
  ZONA_REKOMENDASI_GA: 'pmbgi:ga_rek',
  GERAKAN_TANAH: 'pmbgi:zkgt_indonesia',
  KRB_GEMPA: 'pmbgi:krb_gempa_bumi_indonesia',
  KRB_TSUNAMI: 'pmbgi:krb_tsunami_indonesia',
  POTENSI_TSUNAMI: 'pmbgi:peta_potensi_tsunami_indonesia',
}

export const WMS_LAYER_LABELS = {
  [WMS_LAYERS.KRB_GUNUNGAPI]: 'KRB Gunungapi (PVMBG)',
  [WMS_LAYERS.ZONA_REKOMENDASI_GA]: 'Zona Rekomendasi Gunungapi',
  [WMS_LAYERS.GERAKAN_TANAH]: 'Zona Kerentanan Gerakan Tanah',
  [WMS_LAYERS.KRB_GEMPA]: 'KRB Gempabumi Indonesia',
  [WMS_LAYERS.KRB_TSUNAMI]: 'KRB Tsunami Indonesia',
  [WMS_LAYERS.POTENSI_TSUNAMI]: 'Peta Potensi Tsunami',
}

export function getWmsLegendUrl(layerName) {
  return `${WMS_PUBLIC_URL}?service=WMS&version=1.1.1&request=GetLegendGraphic&layer=${encodeURIComponent(layerName)}&format=image/png`
}

export const MAGMA_ENDPOINTS = {
  VOLCANO: {
    LIST: '/volcano/list',
    VAR: '/volcano/var',
    VEN: '/volcano/ven',
    VONA: '/volcano/vona',
    VISUAL: '/volcano/visual',
  },
  PRESS_RELEASE: {
    LIST: '/press-release',
  },
  EARTHQUAKE: {
    LIST: '/earthquake-tsunami',
  },
  LANDSLIDE: {
    LIST: '/ground-movement',
  },
  DASHBOARD: {
    STATISTICS: '/geohazard-dashboard/statistics',
  },
  PUBLIC: {
    MY_LOCATION: '/geohazard/my-location',
  },
}
