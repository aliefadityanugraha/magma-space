/**
 * Barrel file lapisan API modular.
 * Import seluruh modul API dari `@/shared/api` agar konsisten di seluruh fitur.
 */
export { authApi } from './modules/authApi'
export { volcanoApi } from './modules/volcanoApi'
export { earthquakeApi } from './modules/earthquakeApi'
export { landslideApi } from './modules/landslideApi'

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
