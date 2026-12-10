import axios from 'axios'
import { buildUrl, joinPaths } from './urlBuilder'

const TOKEN_KEY = 'magma_auth_token'
let cachedToken = null

/**
 * Mengambil token autentikasi dari memori atau `localStorage`.
 *
 * @returns {string | null} Token Bearer yang tersimpan, atau `null` jika belum login.
 */
export function getAuthToken() {
  if (cachedToken) return cachedToken
  try {
    return window?.localStorage?.getItem(TOKEN_KEY) || null
  } catch {
    return null
  }
}

/**
 * Menyimpan atau menghapus token autentikasi di memori dan `localStorage`.
 *
 * @param {string | null} token - Token JWT/Bearer. Kirim `null` untuk menghapus token.
 * @returns {void}
 */
export function setAuthToken(token) {
  cachedToken = typeof token === 'string' && token.trim() ? token.trim() : null
  try {
    if (cachedToken) {
      window?.localStorage?.setItem(TOKEN_KEY, cachedToken)
    } else {
      window?.localStorage?.removeItem(TOKEN_KEY)
    }
  } catch {
    // Abaikan jika browser memblokir akses localStorage
  }
}

/**
 * Menghapus token autentikasi yang sedang tersimpan.
 *
 * @returns {void}
 */
export function clearAuthToken() {
  setAuthToken(null)
}

/**
 * Instance Axios inti (single core) yang dipakai bersama oleh seluruh modul API.
 */
export const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: Number(import.meta.env.VITE_API_TIMEOUT) || 15000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

// Sisipkan Bearer token secara otomatis jika belum diisi manual di header request
httpClient.interceptors.request.use((config) => {
  const token = getAuthToken()
  if (token && !config.headers?.Authorization) {
    config.headers = { ...config.headers, Authorization: `Bearer ${token}` }
  }
  return config
})

/**
 * Menormalisasi semua error Axios maupun error validasi menjadi objek aman anti-crash.
 *
 * @param {any} error - Objek error dari Axios atau blok `try/catch`.
 * @returns {{ ok: false, status: number, message: string, data: null, isCanceled?: boolean }} Format error standar.
 */
export function normalizeApiError(error) {
  if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
    return { ok: false, status: 0, message: 'Permintaan dibatalkan.', data: null, isCanceled: true }
  }

  if (error?.code === 'ECONNABORTED') {
    return { ok: false, status: 408, message: 'Koneksi timeout. Silakan coba lagi.', data: null }
  }

  if (error?.response) {
    const { status, data } = error.response
    const message = data?.message || data?.error || error.message || 'Terjadi kesalahan server.'
    return { ok: false, status: status ?? 500, message: String(message), data: null }
  }

  if (error?.request) {
    return { ok: false, status: 0, message: 'Tidak dapat terhubung ke server.', data: null }
  }

  return {
    ok: false,
    status: 400,
    message: error?.message || 'Terjadi kesalahan saat memproses permintaan.',
    data: null,
  }
}

/**
 * Membuat wrapper client berbasis prefix/versi (misal `'/auth'`, `'/v1'`, `'/v2/volcano'`)
 * di atas satu `httpClient` inti tanpa menduplikasi konfigurasi Axios.
 *
 * @param {string} [prefix=''] - Prefix atau versi path API.
 * @returns {{
 *   request: Function,
 *   get: Function,
 *   post: Function,
 *   put: Function,
 *   patch: Function,
 *   delete: Function
 * }} Client siap pakai dengan respons standar `{ ok, status, message, data }`.
 */
export function createServiceClient(prefix = '') {
  /**
   * Menjalankan request HTTP secara aman, menggabungkan prefix, memproses `pathParams`,
   * lalu meneruskan respons mentah ke `adapter` (jika ada).
   *
   * @param {string} method - Metode HTTP (`'GET'`, `'POST'`, `'PUT'`, `'PATCH'`, `'DELETE'`).
   * @param {string} path - Path endpoint (bisa mengandung placeholder seperti `'/volcano/:id'`).
   * @param {object} [options={}] - Opsi request (`body`, `config`, `adapter`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>} Hasil request standar.
   */
  async function request(method, path, { body = null, config = {}, adapter = null } = {}) {
    try {
      const { pathParams, ...axiosConfig } = config || {}
      const fullPath = joinPaths(prefix, path)
      const url = pathParams ? buildUrl(fullPath, pathParams) : fullPath

      const response = await httpClient.request({
        method,
        url,
        ...(body !== null && body !== undefined ? { data: body } : {}),
        ...axiosConfig,
      })

      const data = typeof adapter === 'function' ? adapter(response.data) : (response.data ?? null)
      return { ok: true, status: response.status, message: 'OK', data }
    } catch (error) {
      return normalizeApiError(error)
    }
  }

  return {
    request,

    /**
     * Mengirim request HTTP `GET`.
     *
     * @param {string} path - Path endpoint.
     * @param {object} [config={}] - Konfigurasi Axios (`params`, `headers`, `signal`, `pathParams`).
     * @param {Function | null} [adapter=null] - Fungsi adapter untuk menormalisasi respons mentah.
     * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
     */
    get: (path, config = {}, adapter = null) => request('GET', path, { config, adapter }),

    /**
     * Mengirim request HTTP `POST`.
     *
     * @param {string} path - Path endpoint.
     * @param {any} [body=null] - Payload data yang dikirim.
     * @param {object} [config={}] - Konfigurasi Axios tambahan.
     * @param {Function | null} [adapter=null] - Fungsi adapter opsional.
     * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
     */
    post: (path, body = null, config = {}, adapter = null) =>
      request('POST', path, { body, config, adapter }),

    /**
     * Mengirim request HTTP `PUT`.
     *
     * @param {string} path - Path endpoint.
     * @param {any} [body=null] - Payload data yang dikirim.
     * @param {object} [config={}] - Konfigurasi Axios tambahan.
     * @param {Function | null} [adapter=null] - Fungsi adapter opsional.
     * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
     */
    put: (path, body = null, config = {}, adapter = null) =>
      request('PUT', path, { body, config, adapter }),

    /**
     * Mengirim request HTTP `PATCH`.
     *
     * @param {string} path - Path endpoint.
     * @param {any} [body=null] - Payload perubahan parsial.
     * @param {object} [config={}] - Konfigurasi Axios tambahan.
     * @param {Function | null} [adapter=null] - Fungsi adapter opsional.
     * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
     */
    patch: (path, body = null, config = {}, adapter = null) =>
      request('PATCH', path, { body, config, adapter }),

    /**
     * Mengirim request HTTP `DELETE`.
     *
     * @param {string} path - Path endpoint.
     * @param {object} [config={}] - Konfigurasi Axios tambahan.
     * @param {Function | null} [adapter=null] - Fungsi adapter opsional.
     * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
     */
    delete: (path, config = {}, adapter = null) => request('DELETE', path, { config, adapter }),
  }
}
