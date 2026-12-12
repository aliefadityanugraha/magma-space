import { createServiceClient } from '../core/httpClient'
import { MAGMA_ENDPOINTS, MAGMA_VERSIONS } from '../endpoints/magmaEndpoints'
import {
  adaptVolcanoList,
  adaptVenList,
  adaptVonaList,
  extractCollection,
} from '../adapters/magmaAdapter'

function getClient(version = 'v2') {
  return createServiceClient(MAGMA_VERSIONS[version] || version)
}

/**
 * Modul API gunung api MAGMA OPEN API v2.
 */
export const volcanoApi = {
  /** GET /api/v2/volcano/list -> daftar seluruh gunung api */
  getList({ version = 'v2', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.VOLCANO.LIST, config, adaptVolcanoList)
  },

  /** GET /api/v2/volcano/list (raw array untuk merge dengan VAR) */
  getRawList({ version = 'v2', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.VOLCANO.LIST, config, extractCollection)
  },

  /** GET /api/v2/volcano/var -> laporan VAR terakhir tiap gunung api */
  getVarList({ version = 'v2', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.VOLCANO.VAR, config, extractCollection)
  },

  /** GET /api/v2/volcano/ven?page=1 -> daftar letusan (VEN) */
  getVenList({ version = 'v2', page = 1, ...config } = {}) {
    return getClient(version).get(
      MAGMA_ENDPOINTS.VOLCANO.VEN,
      { ...config, params: { page, ...(config.params || {}) } },
      adaptVenList,
    )
  },

  /** GET /api/v2/volcano/vona?page=1 -> daftar VONA */
  getVonaList({ version = 'v2', page = 1, ...config } = {}) {
    return getClient(version).get(
      MAGMA_ENDPOINTS.VOLCANO.VONA,
      { ...config, params: { page, ...(config.params || {}) } },
      adaptVonaList,
    )
  },
}
