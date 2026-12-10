/**
 * Prefix default untuk seluruh endpoint autentikasi.
 * Ubah ke `''` jika backend melayani `/login` langsung di root.
 */
export const AUTH_PREFIX = '/auth'

/**
 * Daftar path endpoint autentikasi.
 */
export const AUTH_ENDPOINTS = {
  LOGIN: '/login',
}
