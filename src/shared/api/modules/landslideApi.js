import { createServiceClient } from '../core/httpClient'
import { MAGMA_ENDPOINTS, MAGMA_VERSIONS } from '../endpoints/magmaEndpoints'
import { adaptLandslideItem, adaptLandslideList } from '../adapters/magmaAdapter'

/**
 * Mengembalikan service client sesuai versi API (`'v1'`, `'v2'`, atau prefix kustom).
 *
 * @param {string} [version='v1'] - Kunci versi atau prefix path API.
 * @returns {ReturnType<typeof createServiceClient>} Client siap pakai.
 */
function getClient(version = 'v1') {
  return createServiceClient(MAGMA_VERSIONS[version] || version)
}

/**
 * Modul API gerakan tanah / longsor.
 */
export const landslideApi = {
  /**
   * Mengambil daftar laporan gerakan tanah.
   *
   * @param {object} [options={}] - Opsi request (`version`: `'v1' | 'v2'`, `params`, `headers`, `signal`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: Array<object> | null }>}
   */
  getList({ version = 'v1', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.LANDSLIDE.LIST, config, adaptLandslideList)
  },

  /**
   * Mengambil detail satu laporan gerakan tanah berdasarkan ID.
   *
   * @param {string | number} id - ID laporan gerakan tanah.
   * @param {object} [options={}] - Opsi request (`version`, `params`, `headers`, `signal`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: object | null }>}
   */
  getById(id, { version = 'v1', ...config } = {}) {
    return getClient(version).get(
      MAGMA_ENDPOINTS.LANDSLIDE.DETAIL,
      { ...config, pathParams: { id } },
      adaptLandslideItem,
    )
  },
}
