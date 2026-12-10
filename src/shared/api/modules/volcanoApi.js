import { createServiceClient } from '../core/httpClient'
import { MAGMA_ENDPOINTS, MAGMA_VERSIONS } from '../endpoints/magmaEndpoints'
import { adaptVolcanoItem, adaptVolcanoList } from '../adapters/magmaAdapter'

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
 * Modul API gunung api (mendukung pemilihan versi `v1`/`v2` serta parameter dinamis `:id`).
 */
export const volcanoApi = {
  /**
   * Mengambil daftar gunung api.
   *
   * @param {object} [options={}] - Opsi request (`version`: `'v1' | 'v2'`, `params`, `headers`, `signal`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: Array<object> | null }>}
   */
  getList({ version = 'v1', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.VOLCANO.LIST, config, adaptVolcanoList)
  },

  /**
   * Mengambil detail satu gunung api berdasarkan ID.
   *
   * @param {string | number} id - ID atau kode gunung api.
   * @param {object} [options={}] - Opsi request (`version`, `params`, `headers`, `signal`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: object | null }>}
   */
  getById(id, { version = 'v1', ...config } = {}) {
    return getClient(version).get(
      MAGMA_ENDPOINTS.VOLCANO.DETAIL,
      { ...config, pathParams: { id } },
      adaptVolcanoItem,
    )
  },

  /**
   * Mengambil daftar laporan aktivitas terbaru untuk satu gunung api.
   *
   * @param {string | number} id - ID atau kode gunung api.
   * @param {object} [options={}] - Opsi request (`version`, `params`, `headers`, `signal`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: Array<object> | null }>}
   */
  getReports(id, { version = 'v1', ...config } = {}) {
    return getClient(version).get(
      MAGMA_ENDPOINTS.VOLCANO.REPORTS,
      { ...config, pathParams: { id } },
      adaptVolcanoList,
    )
  },
}
