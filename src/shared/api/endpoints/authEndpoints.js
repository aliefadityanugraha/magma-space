/**
 * Prefix endpoint autentikasi PVMBG MAGMA API.
 * Sesuaikan jika server menggunakan prefix berbeda (misal `'/api/v2'` atau `'/api'`).
 */
export const AUTH_PREFIX = '/api/v2'

/**
 * Daftar path endpoint autentikasi token Bearer (`app_id` & `secret_key`).
 */
export const AUTH_ENDPOINTS = {
  LOGIN: '/login',
}
