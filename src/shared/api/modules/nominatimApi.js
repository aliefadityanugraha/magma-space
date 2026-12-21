/**
 * Service geocoding publik berbasis OpenStreetMap Nominatim (tanpa API key).
 * Memakai cache in-memory + sessionStorage (TTL 30 menit) agar hemat request.
 */

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org'
const STORAGE_PREFIX = 'petaSiagaNom_'
const CACHE_TTL_MS = 30 * 60 * 1000 // 30 menit

const memoryCache = new Map()

function readCache(key) {
  const now = Date.now()
  const mem = memoryCache.get(key)
  if (mem && now - mem.ts < CACHE_TTL_MS) return mem.data

  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && now - parsed.ts < CACHE_TTL_MS) {
      memoryCache.set(key, parsed)
      return parsed.data
    }
  } catch {
    // Abaikan error sessionStorage
  }
  return null
}

function writeCache(key, data) {
  const entry = { ts: Date.now(), data }
  memoryCache.set(key, entry)
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(entry))
  } catch {
    // Abaikan jika kuota penuh
  }
}

function formatReverseAddress(addr = {}, displayName = '') {
  const local =
    addr.village ||
    addr.suburb ||
    addr.hamlet ||
    addr.town ||
    addr.city_district ||
    addr.county ||
    addr.city ||
    ''

  const regencyPart = addr.county || addr.city || addr.town || ''
  const statePart = addr.state || addr.region || ''

  let title = local
  if (
    addr.city_district &&
    regencyPart &&
    local === addr.city_district &&
    addr.city_district !== regencyPart
  ) {
    title = `${addr.city_district}, ${regencyPart}`
  }
  if (!title && displayName) {
    title = displayName.split(',')[0]?.trim() || ''
  }

  const subtitleParts = []
  if (regencyPart && regencyPart.toLowerCase() !== title.toLowerCase()) {
    subtitleParts.push(regencyPart)
  }
  if (statePart && statePart.toLowerCase() !== title.toLowerCase()) {
    subtitleParts.push(statePart)
  }

  return {
    title: title || 'Lokasi Terdeteksi',
    subtitle: subtitleParts.join(', '),
  }
}

/**
 * Reverse geocoding koordinat Indonesia via OSM Nominatim.
 *
 * @param {number} lat
 * @param {number} lng
 * @returns {Promise<{ title: string, subtitle: string, displayName: string } | null>}
 */
export async function reverseGeocodeId(lat, lng, { signal } = {}) {
  const numLat = Number(lat)
  const numLng = Number(lng)
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return null

  const cacheKey = `rev:${numLat.toFixed(4)},${numLng.toFixed(4)}`
  const cached = readCache(cacheKey)
  if (cached) return cached

  try {
    const url = `${NOMINATIM_BASE}/reverse?format=jsonv2&lat=${encodeURIComponent(
      numLat,
    )}&lon=${encodeURIComponent(numLng)}&zoom=14&addressdetails=1&accept-language=id`
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!res.ok) return null
    const json = await res.json()
    if (!json || json.error) return null

    const formatted = formatReverseAddress(json.address || {}, json.display_name || '')
    const result = {
      ...formatted,
      displayName: json.display_name || '',
    }
    writeCache(cacheKey, result)
    return result
  } catch {
    return null
  }
}

/**
 * Pencarian nama desa/kecamatan/kota di seluruh Indonesia via OSM Nominatim.
 *
 * @param {string} query
 * @returns {Promise<Array<{ id: string, name: string, regency: string, lat: number, lng: number, displayName: string }>>}
 */
export async function searchLocationId(query, { signal } = {}) {
  const clean = String(query || '').trim()
  if (clean.length < 3) return []

  const cacheKey = `q:${clean.toLowerCase()}`
  const cached = readCache(cacheKey)
  if (cached) return cached

  try {
    const url = `${NOMINATIM_BASE}/search?format=jsonv2&countrycodes=id&addressdetails=1&limit=6&accept-language=id&q=${encodeURIComponent(
      clean,
    )}`
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!res.ok) return []
    const list = await res.json()
    if (!Array.isArray(list)) return []

    const mapped = list
      .map((item) => {
        const lat = Number(item.lat)
        const lng = Number(item.lon)
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
        const formatted = formatReverseAddress(item.address || {}, item.display_name || '')
        return {
          id: `nom-${item.place_id}`,
          name: item.name || formatted.title,
          regency: formatted.subtitle || item.display_name || '',
          lat: Number(lat.toFixed(5)),
          lng: Number(lng.toFixed(5)),
          displayName: item.display_name || '',
        }
      })
      .filter(Boolean)

    writeCache(cacheKey, mapped)
    return mapped
  } catch {
    return []
  }
}
