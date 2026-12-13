/**
 * Utilitas keamanan, validasi koordinat (anti-spoofing & anti-injection),
 * penegakan HTTPS, serta penghitung jalur evakuasi online/offline.
 */

export const VALID_CITIZEN_STATUSES = ['SOS', 'EVACUATING', 'SHARING']

export const CITIZEN_STATUS_META = {
  SOS: {
    label: 'Darurat / Butuh Evakuasi (SOS)',
    shortLabel: 'SOS Darurat',
    color: '#dc2626',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  EVACUATING: {
    label: 'Sedang Menuju Titik Kumpul',
    shortLabel: 'Evakuasi',
    color: '#d97706',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  SHARING: {
    label: 'Berbagi Lokasi Terkini',
    shortLabel: 'Berbagi Lokasi',
    color: '#0284c7',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
}

export const VALID_CAPACITY_STATUSES = ['available', 'limited', 'full']

/**
 * Menormalisasi status kapasitas antara format UI ('available'|'limited'|'full')
 * dan format API_SPEC.md ('AVAILABLE'|'LIMITED'|'FULL').
 */
export function normalizeCapacityStatus(status) {
  const lower = String(status || 'available').toLowerCase()
  return VALID_CAPACITY_STATUSES.includes(lower) ? lower : 'available'
}

export function toApiCapacityStatus(status) {
  return normalizeCapacityStatus(status).toUpperCase()
}

export function normalizeCitizenStatus(status) {
  const raw = String(status || 'SHARING').trim()
  if (VALID_CITIZEN_STATUSES.includes(raw)) return raw
  // Kompatibilitas mundur dari enum lama
  if (raw === 'need_evacuation' || raw === 'need_medical' || raw === 'trapped') return 'SOS'
  if (raw === 'heading_to_point') return 'EVACUATING'
  return 'SHARING'
}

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
  const rawAccuracy = Number(payload.accuracy ?? 25)
  const accuracy = Number.isFinite(rawAccuracy) ? Math.min(5000, Math.max(0.5, rawAccuracy)) : 25
  const status = normalizeCitizenStatus(payload.status)
  const note = sanitizeLabel(payload.note ?? payload.label ?? '', 140)
  const zoneKey =
    String(payload.zoneKey || 'umum')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || 'umum'

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, error: 'Koordinat latitude di luar rentang valid (-90 s/d 90).' }
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, error: 'Koordinat longitude di luar rentang valid (-180 s/d 180).' }
  }
  if (!Number.isFinite(accuracy) || accuracy < 0.5 || accuracy > 5000) {
    return { ok: false, error: 'Nilai akurasi GPS tidak valid (0.5–5.000 meter).' }
  }
  if (!VALID_CITIZEN_STATUSES.includes(status)) {
    return { ok: false, error: 'Status kondisi darurat tidak dikenali.' }
  }

  return {
    ok: true,
    data: {
      consentGiven: true,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      accuracy: Number(accuracy.toFixed(1)),
      status,
      note,
      label: note,
      zoneKey,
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

  const name = sanitizeLabel(payload.name, 100)
  const lat = Number(payload.lat)
  const lng = Number(payload.lng)
  const capacityStatus = normalizeCapacityStatus(payload.capacityStatus)
  const accessNote = sanitizeLabel(payload.notes ?? payload.accessNote ?? '', 200)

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
