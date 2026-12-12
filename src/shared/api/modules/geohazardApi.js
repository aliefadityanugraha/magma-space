import { createServiceClient } from '../core/httpClient'
import { MAGMA_ENDPOINTS, MAGMA_VERSIONS } from '../endpoints/magmaEndpoints'
import {
  adaptPressReleaseList,
  adaptDashboardStatistics,
  adaptPublicMyLocation,
} from '../adapters/magmaAdapter'

/**
 * Modul API geohazard tambahan: Press Release, Dashboard Statistics, dan Public My-Location.
 */
export const geohazardApi = {
  /** GET /api/v2/press-release */
  getPressReleases({ version = 'v2', ...config } = {}) {
    const client = createServiceClient(MAGMA_VERSIONS[version] || version)
    return client.get(MAGMA_ENDPOINTS.PRESS_RELEASE.LIST, config, adaptPressReleaseList)
  },

  /** GET /api/v2/geohazard-dashboard/statistics?period=1 */
  getStatistics({ version = 'v2', period = 1, ...config } = {}) {
    const client = createServiceClient(MAGMA_VERSIONS[version] || version)
    return client.get(
      MAGMA_ENDPOINTS.DASHBOARD.STATISTICS,
      { ...config, params: { period, ...(config.params || {}) } },
      adaptDashboardStatistics,
    )
  },

  /** GET /api/public/geohazard/my-location?lat=...&lng=... (publik, tanpa Bearer) */
  getMyLocation(lat, lng, config = {}) {
    const client = createServiceClient(MAGMA_VERSIONS.public)
    return client.get(
      MAGMA_ENDPOINTS.PUBLIC.MY_LOCATION,
      { ...config, params: { lat, lng, ...(config.params || {}) } },
      adaptPublicMyLocation,
    )
  },
}
