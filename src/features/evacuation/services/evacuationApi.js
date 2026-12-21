/**
 * Klien HTTP resmi untuk GEOPULSE / ARAHBUMI Evacuation & Emergency Coordination API
 * sesuai spesifikasi pada API_SPEC.md (/api/v1/*).
 *
 * Kepatuhan UU PDP & Keamanan:
 * - Seluruh endpoint eksternal wajib HTTPS (assertSecureEndpoint)
 * - Koordinat selalu dikirim via POST JSON body (bukan query string)
 * - Header Authorization: Bearer <FIREBASE_ID_TOKEN> pada endpoint [Auth Required]
 * - Hormati HTTP 429 RATE_LIMITED (tidak membanjiri server)
 */

import { assertSecureEndpoint } from '../utils/evacuationSecurity'
import { getFreshIdToken } from './firebaseAuth'

const RAW_BASE = String(import.meta.env.VITE_EVAC_API_BASE || '')
  .trim()
  .replace(/\/+$/, '')

// Guard rate-limit 429 untuk POST /api/v1/locations (maks 8 req/menit per uid)
let locationRateLimitedUntil = 0

function buildUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const fullUrl = RAW_BASE ? `${RAW_BASE}${normalizedPath}` : normalizedPath
  if (RAW_BASE) {
    const check = assertSecureEndpoint(fullUrl)
    if (!check.ok) {
      throw new Error(check.reason)
    }
  }
  return fullUrl
}

async function requestEvacApi(
  path,
  { method = 'GET', body, authRequired = false, timeoutMs = 8000 } = {},
) {
  const url = buildUrl(path)
  const headers = {
    Accept: 'application/json',
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (authRequired) {
    const token = await getFreshIdToken(false)
    if (!token) {
      const err = new Error('Sesi autentikasi tidak ditemukan. Silakan masuk terlebih dahulu.')
      err.code = 'UNAUTHORIZED'
      err.status = 401
      throw err
    }
    headers.Authorization = `Bearer ${token}`
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })

    let json = null
    try {
      json = await res.json()
    } catch {
      json = null
    }

    if (!res.ok) {
      if (res.status === 429) {
        const retryAfterSec = Number(res.headers.get('Retry-After')) || 15
        locationRateLimitedUntil = Date.now() + retryAfterSec * 1000
      }
      const err = new Error(json?.message || `Permintaan gagal (HTTP ${res.status})`)
      err.status = res.status
      err.code =
        json?.code ||
        (res.status === 401 ? 'UNAUTHORIZED' : res.status === 403 ? 'FORBIDDEN' : 'API_ERROR')
      throw err
    }

    return json
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('Koneksi ke server evakuasi melewati batas waktu.')
      timeoutErr.code = 'TIMEOUT'
      throw timeoutErr
    }
    throw err
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * GET /health [Public]
 */
export function checkEvacApiHealth() {
  return requestEvacApi('/health', { method: 'GET', authRequired: false, timeoutMs: 4000 })
}

/**
 * 1. POST /api/v1/auth/register-profile [Auth Required]
 * Peran pendaftaran mandiri dibatasi pada 'citizen' atau 'volunteer'.
 */
export function registerUserProfile({ displayName, role = 'citizen' }) {
  const safeRole = role === 'volunteer' ? 'volunteer' : 'citizen'
  return requestEvacApi('/api/v1/auth/register-profile', {
    method: 'POST',
    authRequired: true,
    body: {
      displayName: String(displayName || '')
        .trim()
        .slice(0, 60),
      role: safeRole,
    },
  })
}

/**
 * 2. POST /api/v1/auth/session-verify [Auth Required]
 */
export function verifyUserSession() {
  return requestEvacApi('/api/v1/auth/session-verify', {
    method: 'POST',
    authRequired: true,
    body: {},
  })
}

/**
 * 3. POST /api/v1/locations [Auth Required]
 * Siklus pembaruan 10-15 detik, consentGiven wajib true.
 */
export function postActiveLocation({
  consentGiven = true,
  lat,
  lng,
  accuracy = 20,
  status = 'SHARING',
  note = '',
  zoneKey = 'umum',
}) {
  if (Date.now() < locationRateLimitedUntil) {
    const err = new Error('Batas frekuensi pembaruan lokasi tercapai. Menunggu jeda otomatis.')
    err.code = 'RATE_LIMITED'
    err.status = 429
    return Promise.reject(err)
  }

  return requestEvacApi('/api/v1/locations', {
    method: 'POST',
    authRequired: true,
    body: {
      consentGiven: consentGiven === true,
      lat: Number(lat),
      lng: Number(lng),
      accuracy: Math.min(5000, Math.max(0.5, Number(accuracy) || 20)),
      status,
      note: String(note || '').slice(0, 140),
      zoneKey:
        String(zoneKey || 'umum')
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '-')
          .slice(0, 64) || 'umum',
    },
  })
}

/**
 * 4. GET /api/v1/locations [Auth Required]
 * scope: 'family' (wajib circleCode) | 'responders' (khusus volunteer / officer)
 */
export function fetchAuthorizedLocations({ scope = 'family', circleCode = '' } = {}) {
  const params = new URLSearchParams({ scope })
  if (scope === 'family' && circleCode) {
    params.set('circleCode', String(circleCode).trim())
  }
  return requestEvacApi(`/api/v1/locations?${params.toString()}`, {
    method: 'GET',
    authRequired: true,
  })
}

/**
 * 5. GET /api/v1/locations/public-zones [Public]
 */
export function fetchPublicZoneAggregates(zoneKey = '') {
  const qs = zoneKey ? `?zoneKey=${encodeURIComponent(zoneKey)}` : ''
  return requestEvacApi(`/api/v1/locations/public-zones${qs}`, {
    method: 'GET',
    authRequired: false,
  })
}

/**
 * 5b. GET /api/v1/locations/public-live [Public]
 * Mengambil lokasi live aktif semua warga di mode umum untuk ditampilkan di peta.
 */
export function fetchPublicLiveLocations() {
  return requestEvacApi('/api/v1/locations/public-live', {
    method: 'GET',
    authRequired: false,
  })
}

/**
 * 6. POST /api/v1/locations/safe [Auth Required]
 */
export function postMarkSafe(reason = 'SAFE') {
  return requestEvacApi('/api/v1/locations/safe', {
    method: 'POST',
    authRequired: true,
    body: { reason },
  })
}

/**
 * 7. GET /api/v1/meeting-points [Public]
 * Mengambil gabungan titik kumpul terverifikasi relawan + estimasi luar radius MAGMA.
 */
export function fetchMeetingPoints({ status = '', includeMagmaEstimate = true } = {}) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  params.set('includeMagmaEstimate', includeMagmaEstimate ? 'true' : 'false')
  return requestEvacApi(`/api/v1/meeting-points?${params.toString()}`, {
    method: 'GET',
    authRequired: false,
  })
}

/**
 * 7b. POST /api/v1/meeting-points/hazards-context [Public / Ringan]
 * Mengirim ringkasan bahaya aktif dari cache browser Vue ke backend agar backend menghitung
 * titik estimasi luar radius tanpa menembak API MAGMA dari dua tempat terpisah.
 */
export function postHazardsContext(hazards = []) {
  return requestEvacApi('/api/v1/meeting-points/hazards-context', {
    method: 'POST',
    authRequired: false,
    body: { hazards },
  })
}

/**
 * 8. POST /api/v1/meeting-points [Auth Required: volunteer | officer]
 */
export function createMeetingPoint({ name, lat, lng, capacityStatus = 'AVAILABLE', notes = '' }) {
  return requestEvacApi('/api/v1/meeting-points', {
    method: 'POST',
    authRequired: true,
    body: {
      name: String(name || '')
        .trim()
        .slice(0, 100),
      lat: Number(lat),
      lng: Number(lng),
      capacityStatus: String(capacityStatus || 'AVAILABLE').toUpperCase(),
      notes: String(notes || '')
        .trim()
        .slice(0, 200),
    },
  })
}

/**
 * 9. POST /api/v1/family-circles [Auth Required]
 * Membuat kode lingkar keluarga privat di Firebase RTDB (/familyCircles/{circleCode}).
 */
export function createFamilyCircle() {
  return requestEvacApi('/api/v1/family-circles', {
    method: 'POST',
    authRequired: true,
    body: {},
  })
}

/**
 * 10. POST /api/v1/family-circles/join [Auth Required]
 */
export function joinFamilyCircle(circleCode) {
  return requestEvacApi('/api/v1/family-circles/join', {
    method: 'POST',
    authRequired: true,
    body: {
      circleCode: String(circleCode || '')
        .trim()
        .toUpperCase(),
    },
  })
}

/**
 * 11. POST /api/v1/family-circles/revoke [Auth Required]
 */
export function revokeFamilyCircle(circleCode) {
  return requestEvacApi('/api/v1/family-circles/revoke', {
    method: 'POST',
    authRequired: true,
    body: {
      circleCode: String(circleCode || '')
        .trim()
        .toUpperCase(),
    },
  })
}
