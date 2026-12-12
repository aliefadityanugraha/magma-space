import { createServiceClient, getApiLockUntil } from '../core/httpClient'
import { MAGMA_ENDPOINTS, MAGMA_VERSIONS } from '../endpoints/magmaEndpoints'
import {
  adaptVolcanoList,
  adaptVenList,
  adaptVonaList,
  adaptVolcanoVisualList,
  adaptVarHistoryList,
  extractCollection,
} from '../adapters/magmaAdapter'
import volcanoVarSnapshot from '@/features/education/data/volcanoVarSnapshot.json'

const VAR_CACHE_KEY = 'geopulse_magma_var_cache_v1'
const VAR_CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 Jam
const VAR_REFRESH_COOLDOWN_MS = 5 * 60 * 1000 // 5 Menit

let inflightVarPromise = null

function readVarStorageCache() {
  try {
    const raw = window?.localStorage?.getItem(VAR_CACHE_KEY)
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

function writeVarStorageCache(data, source) {
  const payload = { timestamp: Date.now(), source, data }
  try {
    window?.localStorage?.setItem(VAR_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Abaikan jika localStorage diblokir
  }
  return payload
}

function getClient(version = 'v2') {
  return createServiceClient(MAGMA_VERSIONS[version] || version)
}

/**
 * Modul API gunung api MAGMA OPEN API v2.
 */
export const volcanoApi = {
  /** GET /api/v2/volcano/list -> daftar seluruh gunung api */
  getList({ version = 'v2', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.VOLCANO.LIST, config, adaptVolcanoList)
  },

  /** GET /api/v2/volcano/list (raw array untuk merge dengan VAR) */
  getRawList({ version = 'v2', ...config } = {}) {
    return getClient(version).get(MAGMA_ENDPOINTS.VOLCANO.LIST, config, extractCollection)
  },

  /**
   * GET /api/v2/volcano/var -> laporan VAR terakhir tiap gunung api.
   * Dilengkapi persistent browser cache (TTL 6 jam, jeda manual refresh 5 menit),
   * single-flight deduplication, 429/401 guard, serta silent fallback ke snapshot lokal.
   */
  getVarList({ version = 'v2', forceRefresh = false, ...config } = {}) {
    const now = Date.now()
    const cached = readVarStorageCache()

    // 1. Jika cache masih dalam masa TTL 6 jam dan tidak dipaksa refresh -> langsung return tanpa network
    if (!forceRefresh && cached && now - cached.timestamp < VAR_CACHE_TTL_MS) {
      return Promise.resolve({
        ok: true,
        status: 200,
        message: 'OK (Cache Browser)',
        data: cached.data,
        fromCache: true,
        timestamp: cached.timestamp,
        source: cached.source,
      })
    }

    // 2. Patuhi jeda minimal 5 menit untuk pembaruan manual (forceRefresh)
    if (forceRefresh && cached && now - cached.timestamp < VAR_REFRESH_COOLDOWN_MS) {
      return Promise.resolve({
        ok: true,
        status: 200,
        message: 'OK (Cooldown Refresh)',
        data: cached.data,
        fromCache: true,
        cooldownBlocked: true,
        timestamp: cached.timestamp,
        source: cached.source,
      })
    }

    // 3. Single-Flight Deduplication: request bersamaan berbagi 1 Promise
    if (inflightVarPromise) return inflightVarPromise

    const fallbackList = Array.isArray(volcanoVarSnapshot) ? volcanoVarSnapshot : []
    const isLocked = getApiLockUntil() > now

    // 4. Jika sedang rate-limited (429) -> langsung silent fallback lokal tanpa menyentuh jaringan
    if (isLocked) {
      const saved = writeVarStorageCache(fallbackList, 'Mode Simulasi / Cache Lokal')
      return Promise.resolve({
        ok: true,
        status: 200,
        message: 'OK (Fallback Lokal)',
        data: saved.data,
        fromCache: false,
        isFallback: true,
        timestamp: saved.timestamp,
        source: saved.source,
      })
    }

    inflightVarPromise = getClient(version)
      .get(MAGMA_ENDPOINTS.VOLCANO.VAR, config, extractCollection)
      .then((res) => {
        if (res?.ok && Array.isArray(res.data) && res.data.length > 0) {
          const saved = writeVarStorageCache(res.data, 'MAGMA API v2 (Live)')
          return {
            ...res,
            fromCache: false,
            isFallback: false,
            timestamp: saved.timestamp,
            source: saved.source,
          }
        }

        // Silent fallback jika jaringan gagal / 401 / 403 / 429 / respons kosong
        const fallbackData = cached?.data?.length ? cached.data : fallbackList
        const saved = writeVarStorageCache(fallbackData, 'Mode Simulasi / Cache Lokal')
        return {
          ok: true,
          status: 200,
          message: 'OK (Fallback Lokal)',
          data: saved.data,
          fromCache: false,
          isFallback: true,
          timestamp: saved.timestamp,
          source: saved.source,
        }
      })
      .finally(() => {
        inflightVarPromise = null
      })

    return inflightVarPromise
  },

  /** GET /api/v2/volcano/ven?page=1 -> daftar letusan (VEN) */
  getVenList({ version = 'v2', page = 1, ...config } = {}) {
    return getClient(version).get(
      MAGMA_ENDPOINTS.VOLCANO.VEN,
      { ...config, params: { page, ...(config.params || {}) } },
      adaptVenList,
    )
  },

  /** GET /api/v2/volcano/vona?page=1 -> daftar VONA */
  getVonaList({ version = 'v2', page = 1, ...config } = {}) {
    return getClient(version).get(
      MAGMA_ENDPOINTS.VOLCANO.VONA,
      { ...config, params: { page, ...(config.params || {}) } },
      adaptVonaList,
    )
  },

  /** GET /api/v2/volcano/var/:code -> riwayat laporan VAR per gunung api (terbaru dulu) */
  getVarHistory(code, { version = 'v2', page = 1, ...config } = {}) {
    return getClient(version).get(
      `${MAGMA_ENDPOINTS.VOLCANO.VAR}/${encodeURIComponent(String(code || '').toUpperCase())}`,
      { ...config, params: { page, ...(config.params || {}) } },
      adaptVarHistoryList,
    )
  },

  /** GET /api/v2/volcano/visual?volcano_code=CODE&page=0&size=20 -> daftar CCTV/IRCAM/Thermal resmi */
  getVisualList(code, { version = 'v2', page = 0, size = 20, ...config } = {}) {
    return getClient(version).get(
      MAGMA_ENDPOINTS.VOLCANO.VISUAL,
      {
        ...config,
        params: {
          volcano_code: String(code || '').toUpperCase(),
          page,
          size,
          ...(config.params || {}),
        },
      },
      adaptVolcanoVisualList,
    )
  },
}
