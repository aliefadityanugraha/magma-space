import {
  clearAuthToken,
  createServiceClient,
  getAuthSession,
  setAuthSession,
} from '../core/httpClient'
import { AUTH_ENDPOINTS, AUTH_PREFIX } from '../endpoints/authEndpoints'
import { adaptAuthSession } from '../adapters/magmaAdapter'

const client = createServiceClient(AUTH_PREFIX)

// Mencegah request login ganda bersamaan agar tidak terkena batas 1 login sukses/jam (429)
let pendingLogin = null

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

    const requestConfig = {
      ...config,
      params: {
        ...config.params,
        app_id: appId,
        secret_key: secretKey,
      },
    }

    const result = await client.post(AUTH_ENDPOINTS.LOGIN, null, requestConfig, adaptAuthSession)
    if (result.ok && result.data?.token) {
      setAuthSession(result.data)
    }

    return result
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
