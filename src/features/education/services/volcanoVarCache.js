import { volcanoApi } from '@/shared/api/modules/volcanoApi'
import snapshotData from '../data/volcanoVarSnapshot.json'

const CACHE_KEY = 'geopulse_magma_var_cache_v1'
const CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 Jam
const REFRESH_COOLDOWN_MS = 5 * 60 * 1000 // 5 Menit

/**
 * Membaca payload cache VAR dari `localStorage` secara aman (anti-crash bila JSON rusak/private mode).
 *
 * @returns {{ timestamp: number, source: string, data: Array<object> } | null}
 */
export function readVarCache() {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.data) || !parsed.data.length) return null
    return {
      timestamp: Number(parsed.timestamp) || 0,
      source: String(parsed.source || 'Cache Lokal'),
      data: parsed.data,
    }
  } catch {
    return null
  }
}

/**
 * Menyimpan data VAR beserta metadata sumber & timestamp ke `localStorage`.
 */
function writeVarCache(data, source) {
  const payload = {
    timestamp: Date.now(),
    source,
    data,
  }
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Abaikan quota/private-browsing error
  }
  return payload
}

/**
 * Menghitung sisa waktu jeda *cooldown* (ms) sebelum pengguna dapat menekan "Sinkronkan Data" lagi.
 */
export function getRefreshCooldownMs() {
  const cached = readVarCache()
  if (!cached?.timestamp) return 0
  const elapsed = Date.now() - cached.timestamp
  return Math.max(0, REFRESH_COOLDOWN_MS - elapsed)
}

/**
 * Mengubah timestamp (ms) menjadi teks relatif ramah pengguna (Bahasa Indonesia).
 *
 * @param {number} timestamp
 * @returns {string}
 */
export function formatRelativeAge(timestamp) {
  if (!timestamp) return 'Baru saja'
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSec < 60) return 'Baru saja'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins} menit lalu`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  return `${days} hari lalu`
}

/**
 * Memuat data VAR gunung api dengan strategi hemat kuota API:
 * 1. Jika cache browser berumur < 6 jam dan bukan `forceRefresh`, langsung kembalikan dari `localStorage`.
 * 2. Jika `forceRefresh`, patuhi batas *cooldown* 5 menit antar-request.
 * 3. Jika `VITE_MAGMA_PROXY_URL` dikonfigurasi, fetch `/api/v2/volcano/var` dengan timeout 8 detik.
 * 4. Jika proxy belum diatur / offline / gagal, otomatis fallback mulus ke `volcanoVarSnapshot.json`
 *    dengan label `Mode Simulasi / Cache Lokal`.
 *
 * @param {{ forceRefresh?: boolean }} [options={}]
 * @returns {Promise<{ data: Array<object>, timestamp: number, source: string, fromCache: boolean, cooldownBlocked: boolean, cooldownRemainingMs: number }>}
 */
export async function loadVolcanoVarData({ forceRefresh = false } = {}) {
  const res = await volcanoApi.getVarList({ version: 'v2', forceRefresh })
  const list = Array.isArray(res?.data) && res.data.length ? res.data : snapshotData
  const timestamp = Number(res?.timestamp) || Date.now()
  const elapsed = Math.max(0, Date.now() - timestamp)

  return {
    data: list,
    timestamp,
    source: res?.source || 'Mode Simulasi / Cache Lokal',
    fromCache: Boolean(res?.fromCache),
    cooldownBlocked: Boolean(res?.cooldownBlocked),
    cooldownRemainingMs: Math.max(0, REFRESH_COOLDOWN_MS - elapsed),
  }
}
