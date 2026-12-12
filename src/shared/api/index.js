/**
 * Barrel file lapisan API modular.
 * Import seluruh modul API dari `@/shared/api` agar konsisten di seluruh fitur.
 */
export { authApi } from './modules/authApi'
export { volcanoApi } from './modules/volcanoApi'
export { earthquakeApi } from './modules/earthquakeApi'
export { landslideApi } from './modules/landslideApi'
export { geohazardApi } from './modules/geohazardApi'
export { reverseGeocodeId, searchLocationId } from './modules/nominatimApi'

export {
  WMS_PUBLIC_URL,
  WMS_BOUNDS,
  WMS_LAYERS,
  WMS_LAYER_LABELS,
  getWmsLegendUrl,
  MAGMA_VERSIONS,
  MAGMA_ENDPOINTS,
} from './endpoints/magmaEndpoints'

export {
  httpClient,
  createServiceClient,
  isTokenExpired,
  getAuthSession,
  setAuthSession,
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  normalizeApiError,
} from './core/httpClient'
export { buildUrl, joinPaths, serializeQuery } from './core/urlBuilder'
