/**
 * Mengonversi nilai mentah menjadi string yang aman (tidak null/undefined).
 *
 * @param {any} value - Nilai mentah dari API.
 * @param {string} [fallback=''] - Nilai cadangan jika kosong.
 * @returns {string} String bersih.
 */
function toText(value, fallback = '') {
  if (value === undefined || value === null) return fallback
  return String(value).trim() || fallback
}

/**
 * Mengonversi nilai mentah menjadi angka valid atau `null` jika tidak valid.
 *
 * @param {any} value - Nilai angka mentah dari API.
 * @returns {number | null} Angka valid atau `null`.
 */
function toNumber(value) {
  if (value === undefined || value === null || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

/**
 * Mengambil array data dari respons mentah (mendukung bentuk array langsung atau `{ data / items / results }`).
 *
 * @param {any} raw - Respons mentah dari backend.
 * @returns {Array<any>} Daftar item mentah (selalu mengembalikan array).
 */
export function extractCollection(raw) {
  if (Array.isArray(raw)) return raw
  if (Array.isArray(raw?.data)) return raw.data
  if (Array.isArray(raw?.items)) return raw.items
  if (Array.isArray(raw?.results)) return raw.results
  return []
}

/**
 * Mengambil satu objek data dari respons mentah secara aman.
 *
 * @param {any} raw - Respons mentah dari backend.
 * @returns {Record<string, any> | null} Objek data atau `null` jika tidak valid.
 */
export function extractObject(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  if (raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)) {
    return raw.data
  }
  return raw
}

/**
 * Menormalisasi level ancaman geologi ke 4 label standar (`Normal`, `Waspada`, `Siaga`, `Awas`).
 *
 * @param {string | number} rawLevel - Level mentah dari API (misal `3`, `'Siaga'`, `'Level III'`).
 * @returns {'Normal' | 'Waspada' | 'Siaga' | 'Awas'} Label level standar UI.
 */
export function normalizeLevel(rawLevel) {
  const text = toText(rawLevel).toLowerCase()
  if (text === '4' || text.includes('awas') || text.includes('level iv')) return 'Awas'
  if (text === '3' || text.includes('siaga') || text.includes('level iii')) return 'Siaga'
  if (text === '2' || text.includes('waspada') || text.includes('level ii')) return 'Waspada'
  return 'Normal'
}

/**
 * Menormalisasi satu item data gunung api ke format standar UI.
 *
 * @param {any} raw - Data mentah gunung api.
 * @returns {object | null} Data gunung api siap pakai atau `null`.
 */
export function adaptVolcanoItem(raw) {
  const item = extractObject(raw)
  if (!item) return null

  return {
    id: toText(item.id ?? item.code ?? item.slug),
    name: toText(item.name ?? item.volcano_name ?? item.nama, 'Gunung Api'),
    region: toText(item.region ?? item.province ?? item.wilayah),
    level: normalizeLevel(item.level ?? item.status ?? item.activity_level),
    summary: toText(item.summary ?? item.description ?? item.keterangan),
    latitude: toNumber(item.latitude ?? item.lat),
    longitude: toNumber(item.longitude ?? item.lng ?? item.lon),
    updatedAt: toText(item.updated_at ?? item.updatedAt ?? item.timestamp),
  }
}

/**
 * Menormalisasi daftar data gunung api.
 *
 * @param {any} raw - Respons mentah daftar gunung api.
 * @returns {Array<object>} Array data gunung api siap pakai.
 */
export function adaptVolcanoList(raw) {
  return extractCollection(raw).map(adaptVolcanoItem).filter(Boolean)
}

/**
 * Menormalisasi satu item data gempa bumi / tsunami ke format standar UI.
 *
 * @param {any} raw - Data mentah gempa bumi atau tsunami.
 * @returns {object | null} Data gempa/tsunami siap pakai atau `null`.
 */
export function adaptEarthquakeItem(raw) {
  const item = extractObject(raw)
  if (!item) return null

  return {
    id: toText(item.id ?? item.event_id),
    title: toText(item.title ?? item.region ?? item.wilayah, 'Gempa Bumi'),
    region: toText(item.region ?? item.wilayah),
    magnitude: toNumber(item.magnitude ?? item.mag),
    depthKm: toNumber(item.depth_km ?? item.depth ?? item.kedalaman),
    tsunamiPotential: Boolean(item.tsunami_potential ?? item.tsunamiPotential ?? false),
    level: normalizeLevel(item.level ?? item.status),
    summary: toText(item.summary ?? item.description ?? item.potensi),
    latitude: toNumber(item.latitude ?? item.lat),
    longitude: toNumber(item.longitude ?? item.lng ?? item.lon),
    occurredAt: toText(item.occurred_at ?? item.occurredAt ?? item.datetime ?? item.updated_at),
  }
}

/**
 * Menormalisasi daftar data gempa bumi / tsunami.
 *
 * @param {any} raw - Respons mentah daftar gempa/tsunami.
 * @returns {Array<object>} Array data gempa/tsunami siap pakai.
 */
export function adaptEarthquakeList(raw) {
  return extractCollection(raw).map(adaptEarthquakeItem).filter(Boolean)
}

/**
 * Menormalisasi satu item data gerakan tanah (longsor) ke format standar UI.
 *
 * @param {any} raw - Data mentah gerakan tanah.
 * @returns {object | null} Data gerakan tanah siap pakai atau `null`.
 */
export function adaptLandslideItem(raw) {
  const item = extractObject(raw)
  if (!item) return null

  return {
    id: toText(item.id ?? item.report_id),
    title: toText(item.title ?? item.location ?? item.lokasi, 'Gerakan Tanah'),
    region: toText(item.region ?? item.province ?? item.wilayah),
    level: normalizeLevel(item.level ?? item.risk_level ?? item.status),
    summary: toText(item.summary ?? item.description ?? item.dampak),
    latitude: toNumber(item.latitude ?? item.lat),
    longitude: toNumber(item.longitude ?? item.lng ?? item.lon),
    updatedAt: toText(item.updated_at ?? item.updatedAt ?? item.reported_at),
  }
}

/**
 * Menormalisasi daftar data gerakan tanah.
 *
 * @param {any} raw - Respons mentah daftar gerakan tanah.
 * @returns {Array<object>} Array data gerakan tanah siap pakai.
 */
export function adaptLandslideList(raw) {
  return extractCollection(raw).map(adaptLandslideItem).filter(Boolean)
}

/**
 * Menormalisasi data profil pengguna dari endpoint autentikasi.
 *
 * @param {any} raw - Data mentah profil pengguna.
 * @returns {object | null} Data user siap pakai atau `null`.
 */
export function adaptAuthUser(raw) {
  const item = extractObject(raw)
  if (!item) return null

  return {
    id: toText(item.id ?? item.user_id),
    name: toText(item.name ?? item.full_name ?? item.username),
    email: toText(item.email),
    role: toText(item.role, 'public'),
  }
}

/**
 * Menormalisasi data sesi login/refresh token dari endpoint autentikasi.
 *
 * @param {any} raw - Respons mentah login atau refresh token.
 * @returns {object | null} Objek sesi `{ token, refreshToken, user }` atau `null`.
 */
export function adaptAuthSession(raw) {
  const item = extractObject(raw)
  if (!item) return null

  return {
    token: toText(item.token ?? item.access_token ?? item.accessToken),
    refreshToken: toText(item.refresh_token ?? item.refreshToken),
    user: item.user ? adaptAuthUser(item.user) : null,
  }
}
