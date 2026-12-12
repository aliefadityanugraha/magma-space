import {
  clearApiLock,
  clearAuthToken,
  createServiceClient,
  getApiLockUntil,
  getAuthSession,
  setApiLockSeconds,
  setAuthSession,
} from '../core/httpClient'
import { AUTH_ENDPOINTS, AUTH_PREFIX } from '../endpoints/authEndpoints'
import { adaptAuthSession } from '../adapters/magmaAdapter'

const client = createServiceClient(AUTH_PREFIX)
const AUTH_LOCK_KEY = 'magma_auth_locked_until'

// Mencegah request login ganda bersamaan agar tidak terkena batas 1 login sukses/jam (429)
let pendingLogin = null

function getAuthLockUntil() {
  try {
    const raw = window?.localStorage?.getItem(AUTH_LOCK_KEY)
    const ts = Number(raw) || 0
    if (ts > Date.now()) return ts
    if (raw) window?.localStorage?.removeItem(AUTH_LOCK_KEY)
    return 0
  } catch {
    return 0
  }
}

function setAuthLockSeconds(seconds = 3600) {
  const safeSec = Math.max(30, Number(seconds) || 3600)
  const lockedUntil = Date.now() + safeSec * 1000
  try {
    window?.localStorage?.setItem(AUTH_LOCK_KEY, String(lockedUntil))
  } catch {
    // Abaikan jika localStorage diblokir
  }
  return lockedUntil
}

function clearAuthLock() {
  try {
    window?.localStorage?.removeItem(AUTH_LOCK_KEY)
  } catch {
    // Abaikan jika localStorage diblokir
  }
}

/**
 * Modul autentikasi token Bearer PVMBG MAGMA API (`app_id` & `secret_key`).
 * Gunakan `ensureToken()` agar token selalu dipakai ulang sampai kedaluwarsa.
 */
export const authApi = {
  /**
   * Meminta token Bearer baru ke endpoint login menggunakan query param `app_id` dan `secret_key`.
   * Jika parameter tidak dikirim, otomatis mengambil dari `VITE_MAGMA_APP_ID` dan `VITE_MAGMA_SECRET_KEY`.
   *
   * Catatan batas API: maks 1 login sukses/jam & 10 gagal/jam per `app_id` (429 + header `Retry-After`).
   *
   * @param {{ app_id?: string, secret_key?: string }} [credentials={}] - Kredensial aplikasi dari PVMBG.
   * @param {object} [config={}] - Konfigurasi Axios tambahan (`headers`, `signal`, dll.).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: object | null, retryAfter?: number | null }>}
   */
  async login(credentials = {}, config = {}) {
    // 1. Strict Token Reuse Guard: jangan pernah login ulang jika token masih aktif
    if (!config?.forceLogin) {
      const activeSession = getAuthSession()
      if (activeSession?.token) {
        return {
          ok: true,
          status: 200,
          message: 'Menggunakan token tersimpan.',
          data: activeSession,
          fromCache: true,
        }
      }
    }

    // 2. Strict Rate-Limit / 401 / 403 Cooldown Guard (tanpa retry otomatis)
    const lockedUntil = Math.max(getAuthLockUntil(), getApiLockUntil())
    if (lockedUntil > Date.now()) {
      const retryAfter = Math.ceil((lockedUntil - Date.now()) / 1000)
      return {
        ok: false,
        status: 429,
        message: 'Permintaan login ditahan sementara sesuai batas rate-limit PVMBG.',
        retryAfter,
        lockedUntil,
        data: null,
      }
    }

    const appId = (credentials.app_id ?? import.meta.env.VITE_MAGMA_APP_ID ?? '').trim()
    const secretKey = (credentials.secret_key ?? import.meta.env.VITE_MAGMA_SECRET_KEY ?? '').trim()

    if (!appId || !secretKey) {
      return {
        ok: false,
        status: 400,
        message: 'app_id dan secret_key wajib diisi sebelum login.',
        data: null,
      }
    }

    if (pendingLogin) return pendingLogin

    const { forceLogin: _forceLogin, ...axiosConfig } = config || {}
    const requestConfig = {
      ...axiosConfig,
      skipAuth: true,
      params: {
        ...axiosConfig.params,
        app_id: appId,
        secret_key: secretKey,
      },
    }

    pendingLogin = (async () => {
      const result = await client.post(AUTH_ENDPOINTS.LOGIN, null, requestConfig, adaptAuthSession)
      if (result.ok && result.data?.token) {
        clearAuthLock()
        clearApiLock()
        setAuthSession(result.data)
      } else if (result.status === 429) {
        const retrySec = result.retryAfter || 3600
        result.lockedUntil = setAuthLockSeconds(retrySec)
        setApiLockSeconds(retrySec)
      } else if (result.status === 401 || result.status === 403) {
        // Hentikan retry otomatis agar tidak memicu batas 10 gagal/jam (429)
        result.lockedUntil = setAuthLockSeconds(300)
      }
      return result
    })().finally(() => {
      pendingLogin = null
    })

    return pendingLogin
  },

  /**
   * Memastikan token Bearer tersedia sebelum memanggil endpoint `/api/v2/**`.
   * Jika token tersimpan masih berlaku, token langsung dipakai ulang tanpa memanggil API login.
   *
   * @param {{ app_id?: string, secret_key?: string }} [credentials={}] - Kredensial PVMBG opsional.
   * @param {object} [config={}] - Konfigurasi Axios tambahan.
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: object | null, fromCache?: boolean, retryAfter?: number | null }>}
   */
  async ensureToken(credentials = {}, config = {}) {
    const activeSession = getAuthSession()
    if (activeSession?.token) {
      return {
        ok: true,
        status: 200,
        message: 'Menggunakan token tersimpan.',
        data: activeSession,
        fromCache: true,
      }
    }

    if (!pendingLogin) {
      pendingLogin = this.login(credentials, config).finally(() => {
        pendingLogin = null
      })
    }

    return pendingLogin
  },

  /**
   * Mengambil data sesi token yang sedang tersimpan dan masih berlaku.
   *
   * @returns {{ token: string, type: string, daysRemaining: number | null, expiredAt: string } | null}
   */
  getSession() {
    return getAuthSession()
  },

  /**
   * Menghapus token dan sesi autentikasi lokal.
   *
   * @returns {void}
   */
  logout() {
    clearAuthToken()
  },
}
