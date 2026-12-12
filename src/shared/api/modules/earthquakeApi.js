import { createServiceClient } from '../core/httpClient'
import { MAGMA_ENDPOINTS, MAGMA_VERSIONS } from '../endpoints/magmaEndpoints'
import { adaptEarthquakeList, extractCollection } from '../adapters/magmaAdapter'

function getClient(version = 'v2') {
  return createServiceClient(MAGMA_VERSIONS[version] || version)
}

/**
 * Modul API gempa bumi dan peringatan tsunami MAGMA OPEN API v2.
 */
export const earthquakeApi = {
  /** GET /api/v2/earthquake-tsunami */
  getList({ version = 'v2', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.EARTHQUAKE.LIST, config, adaptEarthquakeList)
  },

  /** GET /api/v2/earthquake-tsunami (raw array sesuai skema MAGMA v2 untuk simulator edukasi) */
  getRawList({ version = 'v2', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.EARTHQUAKE.LIST, config, extractCollection)
  },
}
