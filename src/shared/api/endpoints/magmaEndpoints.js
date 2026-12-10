/**
 * Daftar prefix versi API MAGMA (`/api/v1/**`, `/api/v2/**`).
 */
export const MAGMA_VERSIONS = {
  v1: '/api/v1',
  v2: '/api/v2',
}

/**
 * Daftar template path endpoint bencana geologi MAGMA.
 * Placeholder `:id` otomatis diisi melalui `buildUrl` / `pathParams`.
 */
export const MAGMA_ENDPOINTS = {
  VOLCANO: {
    LIST: '/volcano',
    DETAIL: '/volcano/:id',
    REPORTS: '/volcano/:id/reports',
  },
  EARTHQUAKE: {
    LIST: '/gempa',
    DETAIL: '/gempa/:id',
    TSUNAMI: '/tsunami',
  },
  LANDSLIDE: {
    LIST: '/gerakan-tanah',
    DETAIL: '/gerakan-tanah/:id',
  },
}
