import { getApiLockUntil } from '@/shared/api/core/httpClient'
import { volcanoApi } from '@/shared/api/modules/volcanoApi'
import { landslideApi } from '@/shared/api/modules/landslideApi'
import { earthquakeApi } from '@/shared/api/modules/earthquakeApi'
import { geohazardApi } from '@/shared/api/modules/geohazardApi'
import volcanoVarSnapshot from '../data/volcanoVarSnapshot.json'
import multiHazardSnapshot from '../data/multiHazardSnapshot.json'
import { formatRelativeAge } from './volcanoVarCache'
import { informationVolcanoToVarReport } from '../three/varSimulationMapper'

const INFO_SESSION_CACHE_KEY = 'petaSiagaMagmaCache_v6'
const INFO_SESSION_TTL_MS = 10 * 60 * 1000 // 10 menit sesuai cache Peta Siaga

/**
 * Membaca daftar gunung dari `sessionStorage` milik Peta Siaga (`/informasi`)
 * jika masih dalam TTL 10 menit agar cold reload pada `/edukasi/simulasi?code=...`
 * tidak perlu melakukan request API ganda.
 */
export function readInformationSessionVolcanoCache() {
  try {
    const raw = window?.sessionStorage?.getItem(INFO_SESSION_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.volcanoes) || !parsed.volcanoes.length) return null
    const fetchedAt = Number(parsed.fetchedAt) || 0
    if (!fetchedAt || Date.now() - fetchedAt > INFO_SESSION_TTL_MS) return null
    const converted = parsed.volcanoes.map(informationVolcanoToVarReport).filter(Boolean)
    if (!converted.length) return null
    return {
      data: converted,
      timestamp: fetchedAt,
      source: 'MAGMA Indonesia, PVMBG (Cache Peta Siaga)',
      fromCache: true,
      isFallback: false,
    }
  } catch {
    return null
  }
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 Jam
const REFRESH_COOLDOWN_MS = 5 * 60 * 1000 // 5 Menit

const DOMAIN_CACHE_KEYS = {
  volcano: 'geopulse_magma_var_cache_v1',
  landslide: 'geopulse_magma_landslide_cache_v1',
  earthquake: 'geopulse_magma_earthquake_cache_v1',
  pressRelease: 'geopulse_magma_press_cache_v1',
}

// Single-flight deduplication per domain & in-memory detail cache per ID
const inflightDomainPromises = new Map()
const landslideDetailCache = new Map()
const inflightDetailPromises = new Map()

function readDomainCache(domain) {
  const key = DOMAIN_CACHE_KEYS[domain]
  if (!key) return null
  try {
    const raw = window?.localStorage?.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.data) || !parsed.data.length) return null
    return {
      timestamp: Number(parsed.timestamp) || 0,
      source: String(parsed.source || 'Cache Browser'),
      data: parsed.data,
    }
  } catch {
    return null
  }
}

function writeDomainCache(domain, data, source) {
  const key = DOMAIN_CACHE_KEYS[domain]
  const payload = { timestamp: Date.now(), source, data }
  if (key) {
    try {
      window?.localStorage?.setItem(key, JSON.stringify(payload))
    } catch {
      // Abaikan error quota / private browsing
    }
  }
  return payload
}

/**
 * Mengecek apakah cache domain tertentu sudah melewati TTL 6 jam (atau belum ada sama sekali).
 *
 * @param {'volcano' | 'landslide' | 'earthquake'} domain
 * @returns {boolean}
 */
export function isDomainCacheExpired(domain) {
  const cached = readDomainCache(domain)
  if (!cached?.timestamp) return true
  return Date.now() - cached.timestamp >= CACHE_TTL_MS
}

/**
 * Menghitung sisa waktu jeda cooldown (ms) pembaruan manual per domain bahaya.
 *
 * @param {'volcano' | 'landslide' | 'earthquake'} domain
 * @returns {number}
 */
export function getDomainCooldownMs(domain) {
  const cached = readDomainCache(domain)
  if (!cached?.timestamp) return 0
  return Math.max(0, REFRESH_COOLDOWN_MS - (Date.now() - cached.timestamp))
}

function getFallbackData(domain) {
  if (domain === 'volcano') {
    return Array.isArray(volcanoVarSnapshot) ? volcanoVarSnapshot : []
  }
  if (domain === 'landslide') {
    return Array.isArray(multiHazardSnapshot?.groundMovement)
      ? multiHazardSnapshot.groundMovement
      : []
  }
  if (domain === 'earthquake') {
    return Array.isArray(multiHazardSnapshot?.earthquakeTsunami)
      ? multiHazardSnapshot.earthquakeTsunami
      : []
  }
  return []
}

async function fetchDomainRaw(domain) {
  if (domain === 'landslide') {
    return landslideApi.getRawList({ version: 'v2' })
  }
  if (domain === 'earthquake') {
    return earthquakeApi.getRawList({ version: 'v2' })
  }
  return { ok: false, data: [] }
}

/**
 * Memuat data simulasi untuk salah satu dari 3 domain bahaya geologi (`volcano`, `landslide`, `earthquake`)
 * dengan aturan ketat:
 * - Browser cache TTL 6 jam (`21600000 ms`) di `localStorage`.
 * - Manual refresh cooldown 5 menit (`300000 ms`).
 * - Single-flight deduplication untuk request bersamaan.
 * - 429/401/403 lock guard & silent fallback ke snapshot lokal.
 *
 * @param {'volcano' | 'landslide' | 'earthquake'} domain
 * @param {{ forceRefresh?: boolean }} [options]
 */
export async function loadHazardSimulationData(domain, { forceRefresh = false } = {}) {
  // Domain Gunung Api: prioritaskan cache session Peta Siaga sebelum panggil volcanoApi.getVarList()
  if (domain === 'volcano') {
    if (!forceRefresh) {
      const infoSession = readInformationSessionVolcanoCache()
      if (infoSession) {
        return {
          ...infoSession,
          cooldownBlocked: false,
          cooldownRemainingMs: Math.max(
            0,
            REFRESH_COOLDOWN_MS - (Date.now() - infoSession.timestamp),
          ),
        }
      }
    }
    const res = await volcanoApi.getVarList({ version: 'v2', forceRefresh })
    const usedFallback = !(Array.isArray(res?.data) && res.data.length)
    const list = usedFallback ? getFallbackData('volcano') : res.data
    const timestamp = Number(res?.timestamp) || Date.now()
    return {
      data: list,
      timestamp,
      source: usedFallback
        ? 'Snapshot Lokal PVMBG (Bukan Data Terkini)'
        : res?.source || 'MAGMA Open API v2 (Cache Browser)',
      fromCache: Boolean(res?.fromCache),
      isFallback: usedFallback,
      cooldownBlocked: Boolean(res?.cooldownBlocked),
      cooldownRemainingMs: Math.max(0, REFRESH_COOLDOWN_MS - (Date.now() - timestamp)),
    }
  }

  const now = Date.now()
  const cached = readDomainCache(domain)

  // 1. Cache masih valid (< 6 jam) dan bukan forceRefresh -> langsung kembalikan tanpa network
  if (!forceRefresh && cached && now - cached.timestamp < CACHE_TTL_MS) {
    return {
      data: cached.data,
      timestamp: cached.timestamp,
      source: cached.source,
      fromCache: true,
      cooldownBlocked: false,
      cooldownRemainingMs: Math.max(0, REFRESH_COOLDOWN_MS - (now - cached.timestamp)),
    }
  }

  // 2. Patuhi jeda minimal 5 menit untuk pembaruan manual
  if (forceRefresh && cached && now - cached.timestamp < REFRESH_COOLDOWN_MS) {
    return {
      data: cached.data,
      timestamp: cached.timestamp,
      source: cached.source,
      fromCache: true,
      cooldownBlocked: true,
      cooldownRemainingMs: Math.max(0, REFRESH_COOLDOWN_MS - (now - cached.timestamp)),
    }
  }

  // 3. Single-flight deduplication
  if (inflightDomainPromises.has(domain)) {
    return inflightDomainPromises.get(domain)
  }

  const fallback = getFallbackData(domain)
  const isLocked = getApiLockUntil() > now

  // 4. Jika API sedang rate-limited (429/401/403) -> silent fallback
  if (isLocked) {
    const saved = writeDomainCache(domain, fallback, 'Mode Simulasi / Cache Lokal')
    return {
      data: saved.data,
      timestamp: saved.timestamp,
      source: saved.source,
      fromCache: false,
      cooldownBlocked: false,
      cooldownRemainingMs: REFRESH_COOLDOWN_MS,
    }
  }

  const promise = fetchDomainRaw(domain)
    .then((res) => {
      if (res?.ok && Array.isArray(res.data) && res.data.length > 0) {
        const saved = writeDomainCache(domain, res.data, 'MAGMA Open API v2 (Cache Browser)')
        return {
          data: saved.data,
          timestamp: saved.timestamp,
          source: saved.source,
          fromCache: false,
          cooldownBlocked: false,
          cooldownRemainingMs: REFRESH_COOLDOWN_MS,
        }
      }
      const saved = writeDomainCache(domain, fallback, 'Mode Simulasi / Cache Lokal')
      return {
        data: saved.data,
        timestamp: saved.timestamp,
        source: saved.source,
        fromCache: false,
        cooldownBlocked: false,
        cooldownRemainingMs: REFRESH_COOLDOWN_MS,
      }
    })
    .catch(() => {
      const saved = writeDomainCache(domain, fallback, 'Mode Simulasi / Cache Lokal')
      return {
        data: saved.data,
        timestamp: saved.timestamp,
        source: saved.source,
        fromCache: false,
        cooldownBlocked: false,
        cooldownRemainingMs: REFRESH_COOLDOWN_MS,
      }
    })
    .finally(() => {
      inflightDomainPromises.delete(domain)
    })

  inflightDomainPromises.set(domain, promise)
  return promise
}

/**
 * Mengambil detail lengkap laporan gerakan tanah (`GET /api/v2/ground-movement/{id}`)
 * dengan cache in-memory per ID agar tidak dipanggil berulang kali.
 *
 * @param {string} id
 * @returns {Promise<object | null>}
 */
export async function loadLandslideDetail(id) {
  if (!id || String(id).startsWith('gt-')) return null
  if (landslideDetailCache.has(id)) return landslideDetailCache.get(id)
  if (getApiLockUntil() > Date.now()) return null
  if (inflightDetailPromises.has(id)) return inflightDetailPromises.get(id)

  const p = landslideApi
    .getDetail(id, { version: 'v2' })
    .then((res) => {
      if (res?.ok && res.data?.data) {
        landslideDetailCache.set(id, res.data.data)
        return res.data.data
      }
      return null
    })
    .catch(() => null)
    .finally(() => {
      inflightDetailPromises.delete(id)
    })

  inflightDetailPromises.set(id, p)
  return p
}

/**
 * Memuat postingan Press Release / Laporan Khusus PVMBG (`GET /api/v2/press-release`)
 * dengan aturan cache browser TTL 6 jam, single-flight deduplication, 429 guard, dan fallback senyap `[]`.
 *
 * @param {{ forceRefresh?: boolean }} [options]
 */
export async function loadPressReleasesCached({ forceRefresh = false } = {}) {
  const domain = 'pressRelease'
  const now = Date.now()
  const cached = readDomainCache(domain)

  if (!forceRefresh && cached && now - cached.timestamp < CACHE_TTL_MS) {
    return {
      data: cached.data,
      timestamp: cached.timestamp,
      source: cached.source,
      fromCache: true,
    }
  }

  if (forceRefresh && cached && now - cached.timestamp < REFRESH_COOLDOWN_MS) {
    return {
      data: cached.data,
      timestamp: cached.timestamp,
      source: cached.source,
      fromCache: true,
    }
  }

  if (inflightDomainPromises.has(domain)) {
    return inflightDomainPromises.get(domain)
  }

  if (getApiLockUntil() > now) {
    return {
      data: cached?.data || [],
      timestamp: cached?.timestamp || now,
      source: 'Cache Lokal',
      fromCache: true,
    }
  }

  const promise = geohazardApi
    .getPressReleases({ version: 'v2' })
    .then((res) => {
      if (res?.ok && Array.isArray(res.data) && res.data.length > 0) {
        const saved = writeDomainCache(domain, res.data, 'MAGMA Open API v2 (Press Release)')
        return {
          data: saved.data,
          timestamp: saved.timestamp,
          source: saved.source,
          fromCache: false,
        }
      }
      return {
        data: cached?.data || [],
        timestamp: cached?.timestamp || now,
        source: 'Cache Lokal',
        fromCache: true,
      }
    })
    .catch(() => ({
      data: cached?.data || [],
      timestamp: cached?.timestamp || now,
      source: 'Cache Lokal',
      fromCache: true,
    }))
    .finally(() => {
      inflightDomainPromises.delete(domain)
    })

  inflightDomainPromises.set(domain, promise)
  return promise
}

export { formatRelativeAge }
