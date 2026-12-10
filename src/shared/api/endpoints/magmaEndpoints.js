/**
 * Daftar prefix versi API MAGMA yang didukung.
 */
export const MAGMA_VERSIONS = {
  v1: '/v1',
  v2: '/v2',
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
