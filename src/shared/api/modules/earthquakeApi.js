import { createServiceClient } from '../core/httpClient'
import { MAGMA_ENDPOINTS, MAGMA_VERSIONS } from '../endpoints/magmaEndpoints'
import { adaptEarthquakeItem, adaptEarthquakeList } from '../adapters/magmaAdapter'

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
 * Modul API gempa bumi dan peringatan tsunami.
 */
export const earthquakeApi = {
  /**
   * Mengambil daftar kejadian gempa bumi.
   *
   * @param {object} [options={}] - Opsi request (`version`: `'v1' | 'v2'`, `params`, `headers`, `signal`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: Array<object> | null }>}
   */
  getList({ version = 'v1', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.EARTHQUAKE.LIST, config, adaptEarthquakeList)
  },

  /**
   * Mengambil detail satu kejadian gempa bumi berdasarkan ID.
   *
   * @param {string | number} id - ID kejadian gempa bumi.
   * @param {object} [options={}] - Opsi request (`version`, `params`, `headers`, `signal`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: object | null }>}
   */
  getById(id, { version = 'v1', ...config } = {}) {
    return getClient(version).get(
      MAGMA_ENDPOINTS.EARTHQUAKE.DETAIL,
      { ...config, pathParams: { id } },
      adaptEarthquakeItem,
    )
  },

  /**
   * Mengambil daftar peringatan dini tsunami.
   *
   * @param {object} [options={}] - Opsi request (`version`, `params`, `headers`, `signal`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: Array<object> | null }>}
   */
  getTsunamiAlerts({ version = 'v1', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.EARTHQUAKE.TSUNAMI, config, adaptEarthquakeList)
  },
}
