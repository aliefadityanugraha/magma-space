import { clearAuthToken, createServiceClient, setAuthToken } from '../core/httpClient'
import { AUTH_ENDPOINTS, AUTH_PREFIX } from '../endpoints/authEndpoints'
import { adaptAuthSession, adaptAuthUser } from '../adapters/magmaAdapter'

const client = createServiceClient(AUTH_PREFIX)

/**
 * Modul API khusus autentikasi pengguna (login, logout, refresh token, profil).
 */
export const authApi = {
  /**
   * Melakukan login dan menyimpan token secara otomatis jika berhasil.
   *
   * @param {{ email?: string, username?: string, password: string }} [credentials={}] - Kredensial login.
   * @param {object} [config={}] - Konfigurasi Axios tambahan (`headers`, `signal`, dll.).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: object | null }>}
   */
  async login(credentials = {}, config = {}) {
    const result = await client.post(AUTH_ENDPOINTS.LOGIN, credentials, config, adaptAuthSession)
    if (result.ok && result.data?.token) {
      setAuthToken(result.data.token)
    }
    return result
  },

  /**
   * Melakukan logout ke server dan selalu membersihkan token lokal.
   *
   * @param {object} [config={}] - Konfigurasi Axios tambahan.
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: any }>}
   */
  async logout(config = {}) {
    const result = await client.post(AUTH_ENDPOINTS.LOGOUT, null, config)
    clearAuthToken()
    return result
  },

  /**
   * Memperbarui token akses menggunakan refresh token.
   *
   * @param {object} [payload={}] - Payload refresh token (misal `{ refreshToken }`).
   * @param {object} [config={}] - Konfigurasi Axios tambahan.
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: object | null }>}
   */
  async refreshToken(payload = {}, config = {}) {
    const result = await client.post(AUTH_ENDPOINTS.REFRESH, payload, config, adaptAuthSession)
    if (result.ok && result.data?.token) {
      setAuthToken(result.data.token)
    }
    return result
  },

  /**
   * Mengambil data profil pengguna yang sedang login.
   *
   * @param {object} [config={}] - Konfigurasi Axios tambahan (misal custom `headers` atau `signal`).
   * @returns {Promise<{ ok: boolean, status: number, message: string, data: object | null }>}
   */
  getCurrentUser(config = {}) {
    return client.get(AUTH_ENDPOINTS.PROFILE, config, adaptAuthUser)
  },
}
