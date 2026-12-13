/**
 * Utilitas keamanan, validasi koordinat (anti-spoofing & anti-injection),
 * penegakan HTTPS, serta penghitung jalur evakuasi online/offline.
 */

export const VALID_CITIZEN_STATUSES = [
  'need_evacuation',
  'need_medical',
  'trapped',
  'heading_to_point',
]

export const VALID_CAPACITY_STATUSES = ['available', 'limited', 'full']

/**
 * Membersihkan teks input dari tag HTML / karakter kontrol berbahaya (anti-XSS/injection).
 *
 * @param {unknown} input
 * @param {number} [maxLen=120]
 * @returns {string}
 */
export function sanitizeLabel(input, maxLen = 120) {
  return String(input ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

/**
 * Memastikan seluruh endpoint API eksternal menggunakan HTTPS
 * atau path relatif `/api/...` pada origin aman.
 *
 * @param {string} url
 * @returns {{ ok: boolean, reason?: string }}
 */
export function assertSecureEndpoint(url) {
  const s = String(url || '').trim()
  if (!s) return { ok: false, reason: 'URL endpoint kosong.' }
  if (s.startsWith('/api/')) return { ok: true }
  if (s.startsWith('https://')) return { ok: true }
  return { ok: false, reason: 'Endpoint ditolak: wajib menggunakan protokol HTTPS.' }
}

/**
 * Validasi skema dan rentang koordinat payload lokasi darurat warga
 * sebelum dikirim ke backend atau disimpan ke antrean luring.
 *
 * @param {{ lat: number, lng: number, accuracy?: number, status: string, label?: string }} payload
 */
export function validateLocationPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Payload lokasi tidak valid.' }
  }

  const lat = Number(payload.lat)
  const lng = Number(payload.lng)
  const accuracy = Number(payload.accuracy ?? 50)
  const status = String(payload.status || '')
  const label = sanitizeLabel(payload.label || '', 100)

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, error: 'Koordinat latitude di luar rentang valid (-90 s/d 90).' }
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, error: 'Koordinat longitude di luar rentang valid (-180 s/d 180).' }
  }
  if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 50000) {
    return { ok: false, error: 'Nilai akurasi GPS tidak valid (0–50.000 meter).' }
  }
  if (!VALID_CITIZEN_STATUSES.includes(status)) {
    return { ok: false, error: 'Status kondisi darurat tidak dikenali.' }
  }

  return {
    ok: true,
    data: {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      accuracy: Math.round(accuracy),
      status,
      label,
    },
  }
}

/**
 * Validasi payload publikasi Titik Kumpul Relawan (khusus peran volunteer/officer).
 */
export function validateAssemblyPointPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Data titik kumpul tidak valid.' }
  }

  const name = sanitizeLabel(payload.name, 80)
  const lat = Number(payload.lat)
  const lng = Number(payload.lng)
  const capacityStatus = String(payload.capacityStatus || 'available')
  const accessNote = sanitizeLabel(payload.accessNote || '', 180)

  if (name.length < 3) {
    return { ok: false, error: 'Nama titik kumpul minimal 3 karakter.' }
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, error: 'Latitude titik kumpul tidak valid.' }
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, error: 'Longitude titik kumpul tidak valid.' }
  }
  if (!VALID_CAPACITY_STATUSES.includes(capacityStatus)) {
    return { ok: false, error: 'Status kapasitas tidak valid.' }
  }

  return {
    ok: true,
    data: {
      name,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      capacityStatus,
      accessNote: accessNote || 'Akses terbuka untuk kendaraan roda 2 & roda 4.',
    },
  }
}

/**
 * Menghasilkan token acak kriptografis untuk tautan privat keluarga (UU PDP).
 */
export function generateSecureFamilyToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12)
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Menghitung jarak garis lurus (Haversine) dalam kilometer.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/**
 * Menghitung jalur tercepat dari origin ke destination via OSRM (HTTPS) dengan
 * fallback otomatis ke jalur estimasi luring saat offline / timeout.
 *
 * @param {{ lat: number, lng: number }} origin
 * @param {{ lat: number, lng: number }} dest
 * @param {boolean} isOnline
 */
export async function computeFastestRoute(origin, dest, isOnline = true) {
  const straightKm = haversineKm(origin.lat, origin.lng, dest.lat, dest.lng)
  const fallbackKm = Number((straightKm * 1.25).toFixed(2))
  const fallbackMinutes = Math.max(2, Math.round((fallbackKm / 25) * 60))
  const fallbackCoords = [
    [origin.lat, origin.lng],
    [(origin.lat + dest.lat) / 2, (origin.lng + dest.lng) / 2],
    [dest.lat, dest.lng],
  ]

  if (!isOnline) {
    return {
      coords: fallbackCoords,
      distanceKm: fallbackKm,
      durationMin: fallbackMinutes,
      mode: 'offline_estimate',
      sourceLabel: 'Estimasi rute darurat tanpa sinyal',
    }
  }

  const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`
  const check = assertSecureEndpoint(url)
  if (!check.ok) {
    return {
      coords: fallbackCoords,
      distanceKm: fallbackKm,
      durationMin: fallbackMinutes,
      mode: 'offline_estimate',
      sourceLabel: 'Estimasi rute darurat tanpa sinyal',
    }
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 4500)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = await res.json()
    const route = json?.routes?.[0]
    if (!route?.geometry?.coordinates?.length) throw new Error('Empty route')

    const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng])
    return {
      coords,
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      mode: 'online_road',
      sourceLabel: 'Rute jalan raya tercepat • Terenkripsi',
    }
  } catch {
    return {
      coords: fallbackCoords,
      distanceKm: fallbackKm,
      durationMin: fallbackMinutes,
      mode: 'offline_estimate',
      sourceLabel: 'Estimasi rute darurat tanpa sinyal',
    }
  } finally {
    window.clearTimeout(timer)
  }
}
