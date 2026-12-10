const ABSOLUTE_URL = /^https?:\/\//i

/**
 * Menggabungkan prefix dan path endpoint tanpa menghasilkan double-slash (`//`).
 * Jika `path` sudah berupa URL penuh (`http://...`), path dipakai langsung.
 *
 * @param {string} [prefix=''] - Prefix/versi API (misal: `'/v1'` atau `'/auth'`).
 * @param {string} [path=''] - Path endpoint (misal: `'/volcano'` atau `'/login'`).
 * @returns {string} Path gabungan yang bersih (misal: `'/v1/volcano'`).
 */
export function joinPaths(prefix = '', path = '') {
  const cleanPrefix = String(prefix || '').trim().replace(/\/+$/, '')
  const cleanPath = String(path || '').trim()

  if (!cleanPath) return cleanPrefix
  if (ABSOLUTE_URL.test(cleanPath)) return cleanPath

  const normalizedPath = cleanPath.replace(/^\/+/, '')
  if (!cleanPrefix) return `/${normalizedPath}`

  const normalizedPrefix =
    ABSOLUTE_URL.test(cleanPrefix) || cleanPrefix.startsWith('/')
      ? cleanPrefix
      : `/${cleanPrefix}`

  return `${normalizedPrefix}/${normalizedPath}`
}

/**
 * Mengubah objek parameter menjadi query string yang aman.
 * Nilai `null`, `undefined`, dan string kosong (`''`) otomatis dilewati.
 *
 * @param {Record<string, any>} [query={}] - Objek query parameter (misal: `{ page: 1, limit: 10 }`).
 * @returns {string} Query string tanpa tanda `?` (misal: `'page=1&limit=10'`).
 */
export function serializeQuery(query = {}) {
  if (!query || typeof query !== 'object') return ''

  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue

    const list = Array.isArray(value) ? value : [value]
    for (const item of list) {
      if (item !== undefined && item !== null && item !== '') {
        params.append(key, String(item))
      }
    }
  }

  return params.toString()
}

/**
 * Mengganti placeholder dinamis (`:id`, `:slug`, dll.) pada template URL
 * dengan `encodeURIComponent` agar URL aman dari karakter spesial.
 *
 * @param {string} template - Template path endpoint (misal: `'/volcano/:id'`).
 * @param {Record<string, string | number>} [params={}] - Nilai pengganti placeholder (misal: `{ id: 'merapi' }`).
 * @param {Record<string, any> | null} [query=null] - Query parameter opsional untuk ditempel di akhir URL.
 * @returns {string} URL final yang siap dipakai request (misal: `'/volcano/merapi?page=1'`).
 */
export function buildUrl(template, params = {}, query = null) {
  if (typeof template !== 'string' || !template.trim()) {
    throw new Error('Template URL tidak valid.')
  }

  const resolvedPath = template.replace(/:([a-zA-Z0-9_]+)/g, (_, key) => {
    const value = params?.[key]
    if (value === undefined || value === null || String(value).trim() === '') {
      throw new Error(`Parameter URL ":${key}" wajib diisi.`)
    }
    return encodeURIComponent(String(value).trim())
  })

  const queryString = serializeQuery(query)
  if (!queryString) return resolvedPath

  const separator = resolvedPath.includes('?') ? '&' : '?'
  return `${resolvedPath}${separator}${queryString}`
}
