import { createServiceClient } from '../core/httpClient'
import { MAGMA_ENDPOINTS, MAGMA_VERSIONS } from '../endpoints/magmaEndpoints'
import { adaptLandslideList } from '../adapters/magmaAdapter'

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
}
