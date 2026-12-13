import { createServiceClient } from '../core/httpClient'
import { MAGMA_ENDPOINTS, MAGMA_VERSIONS } from '../endpoints/magmaEndpoints'
import {
  adaptLandslideList,
  adaptLandslideDetail,
  extractCollection,
} from '../adapters/magmaAdapter'

function getClient(version = 'v2') {
  return createServiceClient(MAGMA_VERSIONS[version] || version)
}

/**
 * Modul API gerakan tanah (longsor) MAGMA OPEN API v2.
 */
export const landslideApi = {
  /** GET /api/v2/ground-movement */
  getList({ version = 'v2', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.LANDSLIDE.LIST, config, adaptLandslideList)
  },

  /** GET /api/v2/ground-movement (raw array sesuai skema MAGMA v2 untuk simulator edukasi) */
  getRawList({ version = 'v2', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.LANDSLIDE.LIST, config, extractCollection)
  },

  /** GET /api/v2/ground-movement/:id (detail laporan lengkap gerakan tanah) */
  getDetail(id, { version = 'v2', ...config } = {}) {
    if (!id) return Promise.resolve({ ok: false, status: 400, message: 'ID kosong', data: null })
    const safeId = encodeURIComponent(String(id))
    return getClient(version).get(
      `${MAGMA_ENDPOINTS.LANDSLIDE.LIST}/${safeId}`,
      config,
      adaptLandslideDetail,
    )
  },
}
