import axios from 'axios'
import { buildUrl, joinPaths } from './urlBuilder'

const SESSION_KEY = 'magma_auth_session'
const RATE_LIMIT_KEY = 'magma_api_locked_until'
let cachedSession = null

// Single-flight map untuk mencegah GET identik dikirim ganda bersamaan
const inflightGetRequests = new Map()

/**
 * Membaca timestamp `lockedUntil` (ms) jika server sebelumnya mengembalikan HTTP 429.
 *
 * @returns {number} Timestamp ms (`0` jika tidak sedang terkunci).
 */
export function getApiLockUntil() {
  try {
    const raw = window?.localStorage?.getItem(RATE_LIMIT_KEY)
    const ts = Number(raw) || 0
    if (ts > Date.now()) return ts
    if (raw) window?.localStorage?.removeItem(RATE_LIMIT_KEY)
    return 0
  } catch {
    return 0
  }
}

/**
 * Menyimpan batas waktu tunggu (`lockedUntil`) akibat HTTP 429 / 401 / 403 ke `localStorage`.
 *
 * @param {number} seconds - Durasi tunggu dalam detik.
 * @returns {number} Timestamp ms akhir masa kunci.
 */
export function setApiLockSeconds(seconds = 300) {
  const safeSec = Math.max(10, Number(seconds) || 300)
  const lockedUntil = Date.now() + safeSec * 1000
  try {
    window?.localStorage?.setItem(RATE_LIMIT_KEY, String(lockedUntil))
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
  return lockedUntil
}

/**
 * Menghapus status kunci rate-limit dari `localStorage`.
 */
export function clearApiLock() {
  try {
    window?.localStorage?.removeItem(RATE_LIMIT_KEY)
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

/**
 * Mengecek apakah token sudah melewati batas kedaluwarsa PVMBG.
 * Sesuai dokumentasi, token habis pada akhir hari `expired_at`: `00:00 UTC` (`07:00 WIB`) keesokan harinya.
 *
 * @param {string | null | undefined} expiredAt - Tanggal kedaluwarsa dari API (misal `'2026-12-31'`).
 * @returns {boolean} `true` jika token sudah kedaluwarsa, `false` jika masih berlaku.
 */
export function isTokenExpired(expiredAt) {
  if (!expiredAt || typeof expiredAt !== 'string') return false

  const match = expiredAt.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  // 00:00:00 UTC pada hari berikutnya (= 07:00 WIB hari berikutnya)
  const expiresAtMs = Date.UTC(year, month - 1, day + 1, 0, 0, 0)
  return Date.now() >= expiresAtMs
}

/**
 * Mengambil sesi autentikasi aktif (`token`, `type`, `daysRemaining`, `expiredAt`)
 * dari memori atau `localStorage`. Jika sudah kedaluwarsa, sesi otomatis dihapus.
 *
 * @returns {{ token: string, type: string, daysRemaining: number | null, expiredAt: string } | null}
 */
export function getAuthSession() {
  if (!cachedSession) {
    try {
      const saved = window?.localStorage?.getItem(SESSION_KEY)
      cachedSession = saved ? JSON.parse(saved) : null
    } catch {
      cachedSession = null
    }
  }

  if (!cachedSession?.token) return null

  if (isTokenExpired(cachedSession.expiredAt)) {
    clearAuthToken()
    return null
  }

  return cachedSession
}

/**
 * Menyimpan sesi autentikasi lengkap ke memori dan `localStorage`.
 *
 * @param {{ token: string, type?: string, daysRemaining?: number | null, expiredAt?: string } | null} session - Data sesi dari login.
 * @returns {void}
 */
export function setAuthSession(session) {
  if (!session?.token) {
    clearAuthToken()
    return
  }

  cachedSession = {
    token: String(session.token).trim(),
    type: session.type || 'Bearer',
    daysRemaining: session.daysRemaining ?? null,
    expiredAt: session.expiredAt || '',
  }

  try {
    window?.localStorage?.setItem(SESSION_KEY, JSON.stringify(cachedSession))
  } catch {
    // Abaikan jika browser memblokir akses localStorage
  }
}

/**
 * Mengambil string Bearer token yang masih aktif.
 *
 * @returns {string | null} Token Bearer aktif atau `null`.
 */
export function getAuthToken() {
  return getAuthSession()?.token || null
}

/**
 * Shortcut untuk menyimpan token Bearer saja (tanpa metadata tambahan).
 *
 * @param {string | null} token - Token Bearer, atau `null` untuk menghapus.
 * @returns {void}
 */
export function setAuthToken(token) {
  if (!token) {
    clearAuthToken()
    return
  }
  setAuthSession({ token, type: 'Bearer', daysRemaining: null, expiredAt: '' })
}

/**
 * Menghapus sesi dan token autentikasi dari memori serta `localStorage`.
 *
 * @returns {void}
 */
export function clearAuthToken() {
  cachedSession = null
  try {
    window?.localStorage?.removeItem(SESSION_KEY)
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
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

// Sisipkan header Authorization: Bearer {token} secara otomatis pada setiap request non-publik
httpClient.interceptors.request.use((config) => {
  const isPublic = config.skipAuth || String(config.url || '').includes('/api/public')
  const session = getAuthSession()
  if (!isPublic && session?.token && !config.headers?.Authorization) {
    config.headers = {
      ...config.headers,
      Authorization: `${session.type || 'Bearer'} ${session.token}`,
    }
  }
  return config
})

/**
 * Menormalisasi error Axios maupun error validasi menjadi objek aman anti-crash.
 * Mendukung deteksi `401` (token/app_id dicabut), `403` (app_id nonaktif/kedaluwarsa),
 * dan `429` (rate limit beserta detik tunggu dari header `Retry-After`).
 *
 * @param {any} error - Objek error dari Axios atau blok `try/catch`.
 * @returns {{ ok: false, status: number, message: string, data: null, retryAfter?: number | null, isCanceled?: boolean }}
 */
export function normalizeApiError(error) {
  if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
    return { ok: false, status: 0, message: 'Permintaan dibatalkan.', data: null, isCanceled: true }
  }

  if (error?.code === 'ECONNABORTED') {
    return { ok: false, status: 408, message: 'Koneksi timeout. Silakan coba lagi.', data: null }
  }

  if (error?.response) {
    const { status, data, headers } = error.response
    const serverMessage = data?.message || data?.error || error.message

    // Jika 401 saat sudah punya token (misal app_id dicabut/nonaktif), bersihkan token lokal
    if (status === 401 && error.config?.headers?.Authorization) {
      clearAuthToken()
    }

    if (status === 429) {
      const retryHeader = headers?.['retry-after'] ?? headers?.['Retry-After']
      const retryAfter = retryHeader ? Number(retryHeader) : null
      const safeRetry = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 300
      const lockedUntil = setApiLockSeconds(safeRetry)
      return {
        ok: false,
        status: 429,
        message: String(serverMessage || 'Batas percobaan API tercapai. Coba lagi nanti.'),
        retryAfter: safeRetry,
        lockedUntil,
        data: null,
      }
    }

    return {
      ok: false,
      status: status ?? 500,
      message: String(serverMessage || 'Terjadi kesalahan server.'),
      data: null,
    }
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
 * Membuat wrapper client berbasis prefix/versi (misal `'/api/v2'`, `'/api/v1'`)
 * di atas satu `httpClient` inti tanpa menduplikasi konfigurasi Axios.
 *
 * @param {string} [prefix=''] - Prefix atau versi path API.
 * @returns {{ request: Function, get: Function, post: Function, put: Function, patch: Function, delete: Function }}
 */
export function createServiceClient(prefix = '') {
  /**
   * Menjalankan request HTTP secara aman, menggabungkan prefix, memproses `pathParams`,
   * lalu meneruskan respons mentah ke `adapter` (jika ada).
   *
   * @param {string} method - Metode HTTP (`'GET'`, `'POST'`, `'PUT'`, `'PATCH'`, `'DELETE'`).
   * @param {string} path - Path endpoint (mendukung placeholder seperti `'/volcano/:id'`).
   * @param {object} [options={}] - Opsi request (`body`, `config`, `adapter`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
   */
  async function request(method, path, { body = null, config = {}, adapter = null } = {}) {
    const upperMethod = String(method || 'GET').toUpperCase()
    const { pathParams, ...axiosConfig } = config || {}
    const fullPath = joinPaths(prefix, path)
    const url = pathParams ? buildUrl(fullPath, pathParams) : fullPath

    // Single-Flight Deduplication untuk GET tanpa AbortSignal khusus
    const canDedupe = upperMethod === 'GET' && !axiosConfig.signal
    const flightKey = canDedupe
      ? `${upperMethod}:${url}:${JSON.stringify(axiosConfig.params || {})}`
      : null

    if (flightKey && inflightGetRequests.has(flightKey)) {
      return inflightGetRequests.get(flightKey)
    }

    const execute = (async () => {
      try {
        const response = await httpClient.request({
          method: upperMethod,
          url,
          ...(body !== null && body !== undefined ? { data: body } : {}),
          ...axiosConfig,
        })

        const data =
          typeof adapter === 'function' ? adapter(response.data) : (response.data ?? null)
        return { ok: true, status: response.status, message: 'OK', data }
      } catch (error) {
        return normalizeApiError(error)
      }
    })()

    if (flightKey) {
      inflightGetRequests.set(flightKey, execute)
      execute.finally(() => inflightGetRequests.delete(flightKey))
    }

    return execute
  }

  return {
    request,

    /**
     * Mengirim request HTTP `GET`.
     *
     * @param {string} path - Path endpoint.
     * @param {object} [config={}] - Konfigurasi Axios (`params`, `headers`, `signal`, `pathParams`).
     * @param {Function | null} [adapter=null] - Adapter normalisasi respons.
     * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
     */
    get: (path, config = {}, adapter = null) => request('GET', path, { config, adapter }),

    /**
     * Mengirim request HTTP `POST`.
     *
     * @param {string} path - Path endpoint.
     * @param {any} [body=null] - Payload body request.
     * @param {object} [config={}] - Konfigurasi Axios tambahan (`params`, `headers`, `signal`).
     * @param {Function | null} [adapter=null] - Adapter normalisasi respons.
     * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
     */
    post: (path, body = null, config = {}, adapter = null) =>
      request('POST', path, { body, config, adapter }),

    /**
     * Mengirim request HTTP `PUT`.
     *
     * @param {string} path - Path endpoint.
     * @param {any} [body=null] - Payload body request.
     * @param {object} [config={}] - Konfigurasi Axios tambahan.
     * @param {Function | null} [adapter=null] - Adapter normalisasi respons.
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
     * @param {Function | null} [adapter=null] - Adapter normalisasi respons.
     * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
     */
    patch: (path, body = null, config = {}, adapter = null) =>
      request('PATCH', path, { body, config, adapter }),

    /**
     * Mengirim request HTTP `DELETE`.
     *
     * @param {string} path - Path endpoint.
     * @param {object} [config={}] - Konfigurasi Axios tambahan.
     * @param {Function | null} [adapter=null] - Adapter normalisasi respons.
     * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
     */
    delete: (path, config = {}, adapter = null) => request('DELETE', path, { config, adapter }),
  }
}
