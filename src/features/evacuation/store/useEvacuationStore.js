import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import offlinePack from '../data/offlineEmergencyPack.json'
import { useInformationStore } from '@/features/information/store/useInformationStore'
import {
  generateSecureFamilyToken,
  haversineKm,
  normalizeCapacityStatus,
  toApiCapacityStatus,
  validateAssemblyPointPayload,
  validateLocationPayload,
} from '../utils/evacuationSecurity'
import {
  isFirebaseConfigured,
  loginWithEmail,
  loginWithGoogle,
  logoutFirebase,
  mapFirebaseAuthError,
  registerWithEmail,
  subscribeAuthState,
} from '../services/firebaseAuth'
import {
  createFamilyCircle,
  createMeetingPoint,
  fetchAuthorizedLocations,
  fetchMeetingPoints,
  fetchPublicLiveLocations,
  fetchPublicZoneAggregates,
  joinFamilyCircle,
  postActiveLocation,
  postHazardsContext,
  postMarkSafe,
  registerUserProfile,
  revokeFamilyCircle,
  verifyUserSession,
} from '../services/evacuationApi'

const PREFS_KEY = 'geopulse_evac_state_v1'
const POINTS_KEY = 'geopulse_evac_points_v1'
const HAZARD_SYNC_META_KEY = 'geopulse_evac_hazard_sync_v1'
const MAGMA_VAR_CACHE_KEY = 'geopulse_magma_var_cache_v1'
const MAGMA_TTL_MS = 6 * 60 * 60 * 1000 // 6 Jam
const HAZARD_CONTEXT_TTL_MS = 30 * 60 * 1000 // 30 Menit (selaras TTL cache memori backend)
const SHARE_RETENTION_MS = 24 * 60 * 60 * 1000 // Maksimal 24 jam (UU PDP)

function readJson(key, fallback) {
  try {
    const raw = window?.localStorage?.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  try {
    window?.localStorage?.setItem(key, JSON.stringify(value))
  } catch {
    // Abaikan quota/private browsing
  }
}

function mapApiMeetingPoint(item) {
  const isEstimate = item.sourceType === 'MAGMA_SAFE_RADIUS_ESTIMATE'
  return {
    id: String(item.id || `mp-${Date.now().toString(36)}`),
    name: String(item.name || 'Titik Kumpul'),
    lat: Number(item.lat),
    lng: Number(item.lng),
    capacityStatus: normalizeCapacityStatus(item.capacityStatus),
    sourceType: isEstimate ? 'MAGMA_SAFE_RADIUS_ESTIMATE' : 'VOLUNTEER_VERIFIED',
    hazardRef: item.hazardRef || null,
    accessNote: String(
      item.notes ||
        item.accessNote ||
        (isEstimate
          ? 'Titik estimasi di luar radius bahaya MAGMA.'
          : 'Akses terbuka untuk kendaraan roda 2 & roda 4.'),
    ),
    verifiedBy: isEstimate
      ? 'Estimasi Luar Radius MAGMA'
      : item.verifiedBy || 'Terverifikasi Relawan',
    updatedAt: item.updatedAt ? new Date(item.updatedAt).toISOString() : new Date().toISOString(),
  }
}

/**
 * Menghitung titik tujuan pada bearing (derajat, 0=Utara) dan jarak (km) dari titik asal.
 */
function destinationPointKm(lat, lng, bearingDeg, distanceKm) {
  const R = 6371
  const toRad = (d) => (d * Math.PI) / 180
  const toDeg = (r) => (r * 180) / Math.PI
  const ang = distanceKm / R
  const brng = toRad(bearingDeg)
  const lat1 = toRad(lat)
  const lng1 = toRad(lng)
  const sinLat2 = Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(brng)
  const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)))
  const y = Math.sin(brng) * Math.sin(ang) * Math.cos(lat1)
  const x = Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2)
  const lng2 = lng1 + Math.atan2(y, x)
  return {
    lat: Number(toDeg(lat2).toFixed(6)),
    lng: Number((((toDeg(lng2) + 540) % 360) - 180).toFixed(6)),
  }
}

/**
 * Menghitung arah bearing (derajat 0..360) dari titik 1 menuju titik 2.
 */
function bearingDegBetween(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180
  const toDeg = (r) => (r * 180) / Math.PI
  const dLng = toRad(lng2 - lng1)
  const y = Math.sin(dLng) * Math.cos(toRad(lat2))
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng)
  return (toDeg(Math.atan2(y, x)) + 360) % 360
}

function compassSectorName(deg) {
  const sectors = [
    'Utara',
    'Timur Laut',
    'Timur',
    'Tenggara',
    'Selatan',
    'Barat Daya',
    'Barat',
    'Barat Laut',
  ]
  return sectors[Math.round((((deg % 360) + 360) % 360) / 45) % 8]
}

/**
 * Membaca seluruh gunung api dari state/cache Vue yang sudah ada (useInformationStore)
 * mendukung field format MAGMA (`ga_nama_gapi`, `ga_lat_gapi`, `ga_lon_gapi`, `ga_status`)
 * maupun format normalisasi (`name`, `lat`, `lng`, `level`), tanpa fetch API tambahan.
 */
// Referensi gunung api utama Indonesia (hanya dipakai jika belum ada di state/cache useInformationStore)
const FALLBACK_KEY_VOLCANOES = [
  { id: 'KLD', name: 'Gunung Kelud', lat: -7.93, lng: 112.308, level: 1, radiusKm: 2.5 },
  { id: 'ARJ', name: 'Gunung Arjuno-Welirang', lat: -7.725, lng: 112.575, level: 1, radiusKm: 2.5 },
  { id: 'SLA', name: 'Gunung Slamet', lat: -7.242, lng: 109.208, level: 2, radiusKm: 3.0 },
  { id: 'GDE', name: 'Gunung Gede', lat: -6.788, lng: 106.982, level: 1, radiusKm: 2.5 },
  { id: 'TKP', name: 'Gunung Tangkuban Parahu', lat: -6.76, lng: 107.615, level: 1, radiusKm: 2.5 },
  { id: 'AGU', name: 'Gunung Agung', lat: -8.343, lng: 115.508, level: 1, radiusKm: 2.5 },
  { id: 'RIN', name: 'Gunung Rinjani', lat: -8.411, lng: 116.457, level: 1, radiusKm: 2.5 },
  { id: 'SIN', name: 'Gunung Sinabung', lat: 3.17, lng: 98.392, level: 2, radiusKm: 3.0 },
  { id: 'KER', name: 'Gunung Kerinci', lat: -1.696, lng: 101.267, level: 2, radiusKm: 3.0 },
]

function extractAllVueVolcanoes({ minLevel = 1 } = {}) {
  const result = []
  const seen = new Set()

  const addVolcano = (v) => {
    const level = Number(v?.level ?? v?.ga_status ?? 1) || 1
    const lat = Number(v?.lat ?? v?.ga_lat_gapi)
    const lng = Number(v?.lng ?? v?.ga_lon_gapi)
    if (level < minLevel || !Number.isFinite(lat) || !Number.isFinite(lng)) return

    const rawName = String(v?.name || v?.ga_nama_gapi || '').trim()
    const id = String(v?.code || v?.ga_code || v?.id || rawName)
      .trim()
      .toUpperCase()
    if (!id || seen.has(id)) return
    seen.add(id)

    const displayName = rawName
      ? /^gunung\b/i.test(rawName)
        ? rawName
        : `Gunung ${rawName}`
      : 'Gunung Api'
    const rawRadius = Number(v?.radiusKm)
    const radiusKm =
      Number.isFinite(rawRadius) && rawRadius >= 0.5 && rawRadius <= 50
        ? rawRadius
        : level >= 4
          ? 10
          : level === 3
            ? 7
            : level === 2
              ? 4
              : 2.5
    const krbRadiusKm = Number(Math.max(radiusKm * 1.45, radiusKm + 3.5).toFixed(1))

    result.push({
      id: id.slice(0, 48),
      name: displayName.slice(0, 80),
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      level: Math.min(4, Math.max(1, Math.round(level))),
      radiusKm,
      krbRadiusKm,
      updatedAt: Date.now(),
    })
  }

  try {
    const infoStore = useInformationStore()
    const list = Array.isArray(infoStore?.volcanoes) ? infoStore.volcanoes : []
    list.forEach(addVolcano)
  } catch {
    // Abaikan bila informationStore belum siap
  }

  // Lengkapi dengan cache sessionStorage peta informasi bila tersedia
  try {
    const raw = window?.sessionStorage?.getItem('petaSiagaMagmaCache_v6')
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed?.volcanoes)) {
        parsed.volcanoes.forEach(addVolcano)
      }
    }
  } catch {
    // Abaikan error sessionStorage
  }

  // Lengkapi referensi gunung utama (mis. Kelud, Slamet, Agung) jika belum ada di daftar
  FALLBACK_KEY_VOLCANOES.forEach(addVolcano)

  return result.slice(0, 140)
}

function extractExistingVueHazards() {
  return extractAllVueVolcanoes({ minLevel: 2 }).slice(0, 100)
}

export const useEvacuationStore = defineStore('evacuation', () => {
  // Kontrak state existing (kompatibel dengan LogisticsAccessView)
  const evacuationRoutes = ref([])
  const logisticsMissions = ref([])
  const isolatedAreas = ref([])

  // Muat preferensi ringan & cek retensi 24 jam (auto-hapus jika kedaluwarsa)
  const saved = readJson(PREFS_KEY, {})
  const now = Date.now()
  const validSavedShare =
    saved?.activeShare && Number(saved.activeShare.expiresAt) > now ? saved.activeShare : null
  const validFamily =
    saved?.familyCircle && Number(saved.familyCircle.expiresAt) > now ? saved.familyCircle : null

  // Akun terautentikasi (Firebase Auth + profil RTDB /users/{uid})
  const currentUser = ref(
    saved?.currentUser && typeof saved.currentUser === 'object' ? saved.currentUser : null,
  )
  const userRole = ref(
    ['visitor', 'citizen', 'family', 'volunteer', 'officer'].includes(saved?.userRole)
      ? saved.userRole
      : 'visitor',
  )
  const isAuthenticated = computed(() => Boolean(currentUser.value?.uid))
  const authLoading = ref(false)
  const authError = ref('')
  const backendStatus = ref('idle') // 'idle' | 'online' | 'offline'

  // State siaran lokasi darurat aktif (OPT-IN, tidak pernah aktif otomatis saat load)
  const activeShare = ref(validSavedShare)
  const pendingOfflineSync = ref(Boolean(saved?.pendingOfflineSync && validSavedShare))
  const familyCircle = ref(validFamily)

  // Lokasi live terotorisasi dari GET /api/v1/locations (scope=responders atau scope=family)
  const authorizedPeerLocations = ref([])
  // Lokasi live publik dari GET /api/v1/locations/public-live (mode umum)
  const publicLiveLocations = ref([])
  const activePeerScope = ref(null) // 'responders' | 'family' | null
  const activeCircleCode = ref(String(saved?.activeCircleCode || ''))
  const isLoadingPeerLocations = ref(false)
  const peerLocationError = ref('')

  // Daftar pin lokasi orang lain yang tampil di peta (hindari duplikasi pin diri sendiri)
  const visiblePeerLocations = computed(() => {
    const source =
      activePeerScope.value && authorizedPeerLocations.value.length > 0
        ? authorizedPeerLocations.value
        : publicLiveLocations.value
    const selfUid = currentUser.value?.uid || null
    if (!selfUid || !activeShare.value) return source
    return source.filter((item) => item.uid !== selfUid)
  })

  // Titik Kumpul Relawan + Estimasi Luar Radius MAGMA (fallback luring ditandai VOLUNTEER_VERIFIED & isSeed)
  const storedPoints = readJson(POINTS_KEY, null)
  const defaultOfflinePoints = offlinePack.assemblyPoints.map((pt) => ({
    ...pt,
    sourceType: pt.sourceType || 'VOLUNTEER_VERIFIED',
    isSeed: true,
  }))
  const assemblyPoints = ref(
    Array.isArray(storedPoints) && storedPoints.length
      ? storedPoints.map((pt) => ({
          ...pt,
          sourceType: pt.sourceType || 'VOLUNTEER_VERIFIED',
        }))
      : defaultOfflinePoints,
  )

  // Data luring statis (UU PDP: tampilan publik hanya agregat per zona, tanpa identitas/koordinat individu)
  const publicZoneAggregates = ref(offlinePack.publicZoneAggregates)
  const emergencyContacts = ref(offlinePack.emergencyContacts)
  const offlineSafetyGuides = ref(offlinePack.offlineSafetyGuides)

  // Rute aktif & titik tujuan terpilih
  const selectedPointId = ref(assemblyPoints.value[0]?.id || null)
  const activeRoute = ref(null)
  const isNavigating = ref(false)
  const userCoords = ref(
    validSavedShare
      ? {
          lat: validSavedShare.lat,
          lng: validSavedShare.lng,
          accuracy: validSavedShare.accuracy || 35,
        }
      : null,
  )
  const userCoordsSource = ref(validSavedShare ? 'gps' : null)

  function setUserOrigin({ lat, lng, accuracy = null }) {
    const nLat = Number(lat)
    const nLng = Number(lng)
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return false
    userCoords.value = {
      lat: Number(nLat.toFixed(6)),
      lng: Number(nLng.toFixed(6)),
      accuracy: Number.isFinite(Number(accuracy)) ? Math.round(Number(accuracy)) : null,
    }
    userCoordsSource.value = 'gps'
    return true
  }

  const canManageAssemblyPoints = computed(() => isAuthenticated.value)

  /**
   * Daftar seluruh gunung api (Level I–IV) dari state/cache Vue beserta jarak ke Lokasi Saya.
   */
  const knownVolcanoes = computed(() => {
    const all = extractAllVueVolcanoes({ minLevel: 1 })
    const coords = userCoords.value
    return all
      .map((v) => ({
        ...v,
        distKm:
          coords && Number.isFinite(Number(coords.lat)) && Number.isFinite(Number(coords.lng))
            ? Number(haversineKm(coords.lat, coords.lng, v.lat, v.lng).toFixed(1))
            : null,
      }))
      .sort((a, b) => {
        if (a.distKm == null && b.distKm == null) return b.level - a.level
        if (a.distKm == null) return 1
        if (b.distKm == null) return -1
        return a.distKm - b.distKm
      })
  })

  /**
   * Mengevaluasi apakah posisi "Lokasi Saya" saat ini berada di dalam zona bahaya / KRB aktif
   * serta mengidentifikasi gunung api terdekat dari Lokasi Saya (termasuk Level I–IV).
   */
  const userHazardStatus = computed(() => {
    const coords = userCoords.value
    if (!coords || !Number.isFinite(Number(coords.lat)) || !Number.isFinite(Number(coords.lng))) {
      return {
        hasLocation: false,
        inDangerZone: false,
        activeHazard: null,
        nearestHazard: null,
        nearestVolcano: null,
      }
    }

    const all = knownVolcanoes.value
    const nearestVolcano = all[0] || null
    const activeList = all.filter((v) => v.level >= 2)
    const nearestHazard = activeList[0] || nearestVolcano

    let activeDanger = null
    for (const v of all) {
      // Zona bahaya aktif: berada di dalam radius KRB gunung Level II–IV, atau sangat dekat kawah Level I
      const dangerRadius = v.level >= 2 ? v.krbRadiusKm : v.radiusKm
      if (v.distKm !== null && v.distKm <= dangerRadius) {
        if (!activeDanger || v.level > activeDanger.level || v.distKm < activeDanger.distKm) {
          activeDanger = v
        }
      }
    }

    return {
      hasLocation: true,
      inDangerZone: Boolean(activeDanger),
      activeHazard: activeDanger,
      nearestHazard,
      nearestVolcano,
    }
  })

  /**
   * Mengecek apakah suatu titik evakuasi berada di luar radius KRB bahaya aktif.
   */
  function isPointOutsideActiveHazards(point) {
    if (!point || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lng))) {
      return false
    }
    const hazards = knownVolcanoes.value.filter((v) => v.level >= 2)
    for (const h of hazards) {
      if (haversineKm(Number(point.lat), Number(point.lng), h.lat, h.lng) < h.krbRadiusKm) {
        return false
      }
    }
    return true
  }

  /**
   * Gabungan titik kumpul resmi + estimasi luar radius MAGMA.
   * Jika belum ada titik dalam radius 50 km dari Lokasi Saya tetapi ada gunung api terdekat,
   * otomatis buat 2 titik estimasi aman di luar radius KRB gunung api terdekat agar daftar
   * terdekat tidak kosong dan tombol "Rute Keluar" tetap siap pakai.
   */
  const effectiveAssemblyPoints = computed(() => {
    const base = assemblyPoints.value
    const coords = userCoords.value
    if (!coords || !Number.isFinite(Number(coords.lat)) || !Number.isFinite(Number(coords.lng))) {
      return base
    }

    const hasNearby = base.some(
      (pt) => haversineKm(coords.lat, coords.lng, Number(pt.lat), Number(pt.lng)) <= 50,
    )
    if (hasNearby) return base

    const targetVolcano =
      userHazardStatus.value.activeHazard || userHazardStatus.value.nearestVolcano
    if (!targetVolcano || targetVolcano.distKm === null || targetVolcano.distKm > 120) {
      return base
    }

    const bearingToUser = bearingDegBetween(
      targetVolcano.lat,
      targetVolcano.lng,
      coords.lat,
      coords.lng,
    )
    const safeDistKm = Number(Math.max(targetVolcano.krbRadiusKm + 2.0, 9.5).toFixed(1))
    const candidateBearings = [
      (bearingToUser + 25) % 360,
      (bearingToUser - 25 + 360) % 360,
      (bearingToUser + 70) % 360,
      (bearingToUser - 70 + 360) % 360,
    ]

    const autoEstimates = []
    for (const brng of candidateBearings) {
      if (autoEstimates.length >= 2) break
      const dest = destinationPointKm(targetVolcano.lat, targetVolcano.lng, brng, safeDistKm)
      if (!isPointOutsideActiveHazards(dest)) continue
      const sector = compassSectorName(brng)
      autoEstimates.push({
        id: `est-local-${targetVolcano.id.toLowerCase()}-${Math.round(brng)}`,
        name: `Estimasi Titik Aman ${sector} ${targetVolcano.name}`,
        lat: dest.lat,
        lng: dest.lng,
        capacityStatus: 'available',
        sourceType: 'MAGMA_SAFE_RADIUS_ESTIMATE',
        verifiedBy: 'Estimasi Luar Radius MAGMA',
        hazardRef: {
          id: targetVolcano.id,
          name: targetVolcano.name,
          level: targetVolcano.level,
          radiusKm: targetVolcano.radiusKm,
          krbRadiusKm: targetVolcano.krbRadiusKm,
          safeDistanceKm: safeDistKm,
        },
        accessNote: `Titik estimasi aman ~${safeDistKm} km arah ${sector.toLowerCase()} ${targetVolcano.name} (di luar zona merah KRB ${targetVolcano.krbRadiusKm} km). Prioritaskan posko resmi BPBD/relawan jika tersedia di lapangan.`,
        updatedAt: new Date().toISOString(),
      })
    }

    return [...autoEstimates, ...base]
  })

  const selectedPoint = computed(
    () => effectiveAssemblyPoints.value.find((p) => p.id === selectedPointId.value) || null,
  )

  const familyLinkUrl = computed(() => {
    if (!familyCircle.value?.token || typeof window === 'undefined') return ''
    return `${window.location.origin}/evakuasi?family_token=${familyCircle.value.token}`
  })

  let unsubscribeAuth = null
  let authInitialized = false

  function persistLightState() {
    writeJson(PREFS_KEY, {
      currentUser: currentUser.value,
      userRole: userRole.value,
      activeShare: activeShare.value,
      pendingOfflineSync: pendingOfflineSync.value,
      familyCircle: familyCircle.value,
      activeCircleCode: activeCircleCode.value,
    })
  }

  function applyAuthenticatedUser(fbUser, backendProfile = null) {
    const role = ['citizen', 'volunteer', 'officer'].includes(backendProfile?.role)
      ? backendProfile.role
      : ['citizen', 'volunteer', 'officer'].includes(userRole.value)
        ? userRole.value
        : 'citizen'
    const displayName =
      backendProfile?.displayName ||
      fbUser?.displayName ||
      fbUser?.email?.split('@')[0] ||
      'Warga Siaga'

    currentUser.value = {
      uid: fbUser?.uid || backendProfile?.uid || '',
      name: displayName,
      displayName,
      email: fbUser?.email || '',
      photoURL: fbUser?.photoURL || '',
      provider: fbUser?.provider || 'password',
      role,
      signedInAt: Date.now(),
    }
    userRole.value = role
    persistLightState()
  }

  /**
   * Sinkronisasi profil dengan backend Fastify setelah Firebase Auth berhasil.
   * Selalu memanggil POST /api/v1/auth/register-profile terlebih dahulu (idempoten di backend)
   * agar node /users/{uid} pasti tersimpan di Firebase RTDB baik untuk login Email maupun Google.
   */
  async function syncProfileWithBackend(fbUser, preferredRole = 'citizen') {
    try {
      const displayName = fbUser.displayName || fbUser.email?.split('@')[0] || 'Warga Siaga'
      const regRes = await registerUserProfile({
        displayName,
        role: preferredRole === 'volunteer' ? 'volunteer' : 'citizen',
      })
      const verifyRes = await verifyUserSession().catch(() => null)
      backendStatus.value = 'online'
      applyAuthenticatedUser(fbUser, verifyRes?.user || regRes?.user)
      return {
        ok: true,
        user: currentUser.value,
        activeSharing: Boolean(verifyRes?.activeSharing),
        backendSynced: true,
      }
    } catch (err) {
      console.warn('[EvacAPI] syncProfileWithBackend failed:', err?.message || err)
      backendStatus.value = 'offline'
      applyAuthenticatedUser(fbUser, {
        uid: fbUser.uid,
        displayName: fbUser.displayName,
        role: preferredRole === 'volunteer' ? 'volunteer' : 'citizen',
      })
      return {
        ok: true,
        user: currentUser.value,
        backendSynced: false,
        warning: err?.message || 'Masuk Firebase berhasil, menunggu koneksi server evakuasi.',
      }
    }
  }

  /**
   * Inisialisasi listener Firebase Auth & sinkronisasi awal data publik (Titik Kumpul + Zona Agregat).
   */
  function initAuthAndBackendSync() {
    if (!authInitialized) {
      authInitialized = true
      if (isFirebaseConfigured) {
        unsubscribeAuth = subscribeAuthState(async (fbUser) => {
          if (!fbUser) {
            // Hanya kosongkan bila sebelumnya memang sesi Firebase (punya uid)
            if (currentUser.value?.uid) {
              currentUser.value = null
              userRole.value = 'visitor'
              authorizedPeerLocations.value = []
              activePeerScope.value = null
              persistLightState()
            }
            return
          }
          await syncProfileWithBackend(
            fbUser,
            userRole.value === 'volunteer' ? 'volunteer' : 'citizen',
            false,
          )
        })
      }
    }

    // Muat data publik dari backend tanpa memblokir render awal
    syncMeetingPointsFromApi()
    syncPublicZonesFromApi()
    syncPublicLiveLocationsFromApi()
  }

  function disposeAuthListener() {
    if (unsubscribeAuth) {
      unsubscribeAuth()
      unsubscribeAuth = null
      authInitialized = false
    }
  }

  /**
   * Daftar akun baru via Firebase Email/Password + POST /api/v1/auth/register-profile.
   */
  async function registerWithEmailAccount({ displayName, email, password, role = 'citizen' }) {
    authLoading.value = true
    authError.value = ''
    try {
      const cleanName = String(displayName || '').trim()
      if (cleanName.length < 2) {
        throw new Error('Nama pengguna minimal 2 karakter.')
      }
      const { user } = await registerWithEmail({ email, password, displayName: cleanName })
      return await syncProfileWithBackend(user, role, true)
    } catch (err) {
      const message = mapFirebaseAuthError(err)
      authError.value = message
      return { ok: false, error: message }
    } finally {
      authLoading.value = false
    }
  }

  /**
   * Login via Firebase Email/Password + POST /api/v1/auth/session-verify.
   */
  async function loginWithEmailAccount({ email, password }) {
    authLoading.value = true
    authError.value = ''
    try {
      const { user } = await loginWithEmail({ email, password })
      return await syncProfileWithBackend(user, 'citizen', false)
    } catch (err) {
      const message = mapFirebaseAuthError(err)
      authError.value = message
      return { ok: false, error: message }
    } finally {
      authLoading.value = false
    }
  }

  /**
   * Login / Daftar via Google Sign-In (GoogleAuthProvider) + sinkronisasi profil backend.
   */
  async function loginWithGoogleAccount({ role = 'citizen' } = {}) {
    authLoading.value = true
    authError.value = ''
    try {
      const { user } = await loginWithGoogle()
      return await syncProfileWithBackend(user, role, false)
    } catch (err) {
      const message = mapFirebaseAuthError(err)
      authError.value = message
      return { ok: false, error: message }
    } finally {
      authLoading.value = false
    }
  }

  async function signOutAccount() {
    authLoading.value = true
    try {
      if (activeShare.value) {
        await markSafeAndStopSharing()
      }
      await logoutFirebase()
    } catch {
      // Tetap bersihkan state lokal meskipun offline
    } finally {
      currentUser.value = null
      userRole.value = 'visitor'
      authorizedPeerLocations.value = []
      activePeerScope.value = null
      authError.value = ''
      persistLightState()
      authLoading.value = false
    }
  }

  /**
   * Mengambil daftar gabungan titik kumpul resmi + estimasi luar radius MAGMA.
   * Jika data bahaya MAGMA sudah ada di state/cache Vue dan belum disinkronkan dalam siklus TTL 30 mnt,
   * kirimkan ringkasan bahaya via POST /api/v1/meeting-points/hazards-context (maks 1x per TTL)
   * lalu ambil hasil gabungannya agar backend tidak perlu memanggil API MAGMA secara terpisah.
   */
  async function syncMeetingPointsFromApi({ forceHazardSync = false } = {}) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    try {
      const hazards = extractExistingVueHazards()
      const syncMeta = readJson(HAZARD_SYNC_META_KEY, { signature: '', syncedAt: 0 })
      const signature = hazards.map((h) => `${h.id}:${h.level}:${h.radiusKm || ''}`).join('|')
      const ttlExpired = Date.now() - Number(syncMeta.syncedAt || 0) >= HAZARD_CONTEXT_TTL_MS
      const shouldPushContext =
        hazards.length > 0 && (forceHazardSync || signature !== syncMeta.signature || ttlExpired)

      let res = null
      if (shouldPushContext) {
        try {
          res = await postHazardsContext(hazards)
          if (res?.ok) {
            writeJson(HAZARD_SYNC_META_KEY, { signature, syncedAt: Date.now() })
          }
        } catch {
          // Jika endpoint hazards-context gagal, tetap lanjut ambil GET meeting-points
        }
      }

      if (!res?.ok || !Array.isArray(res.items)) {
        res = await fetchMeetingPoints({ includeMagmaEstimate: true })
      }

      if (res?.ok && Array.isArray(res.items) && res.items.length > 0) {
        backendStatus.value = 'online'
        const mapped = res.items.map(mapApiMeetingPoint)
        assemblyPoints.value = mapped
        if (!mapped.some((p) => p.id === selectedPointId.value)) {
          selectedPointId.value = mapped[0].id
        }
        writeJson(POINTS_KEY, mapped)
      }
    } catch {
      // Tetap gunakan cache localStorage / offlinePack jika backend tidak terjangkau
    }
  }

  /**
   * Mengambil agregat zona publik (tanpa identitas, UU PDP) dari GET /api/v1/locations/public-zones.
   */
  async function syncPublicZonesFromApi() {
    try {
      const res = await fetchPublicZoneAggregates()
      if (res?.ok && Array.isArray(res.zones) && res.zones.length > 0) {
        backendStatus.value = 'online'
        // Cocokkan koordinat pusat zona dari offlinePack bila ada, agar tetap tampil di Leaflet
        const baseByKey = new Map(
          offlinePack.publicZoneAggregates.map((z) => [z.zoneKey || z.id, z]),
        )
        const merged = res.zones
          .map((z) => {
            const needCount = Number(z.activeCount ?? 0)
            if (needCount <= 0) return null
            const fallback = baseByKey.get(z.zoneKey)
            if (!fallback && (z.centerLat == null || z.centerLng == null)) return null
            return {
              id: z.zoneKey,
              zoneKey: z.zoneKey,
              zoneName: z.zoneName || fallback?.zoneName || z.zoneKey,
              centerLat: Number(z.centerLat ?? fallback.centerLat),
              centerLng: Number(z.centerLng ?? fallback.centerLng),
              radiusMeters: Number(z.radiusMeters ?? fallback?.radiusMeters ?? 2200),
              needCount,
              sosCount: Number(z.sosCount ?? 0),
              priority: Number(z.sosCount ?? 0) > 0 ? 'high' : 'medium',
              updatedAt: z.updatedAt || Date.now(),
            }
          })
          .filter(Boolean)

        publicZoneAggregates.value = merged
      }
    } catch {
      // Tetap gunakan agregat offlinePack bila server offline
    }
  }

  /**
   * Mengambil lokasi live aktif semua pengguna (mode umum) via GET /api/v1/locations/public-live.
   */
  async function syncPublicLiveLocationsFromApi() {
    try {
      const res = await fetchPublicLiveLocations()
      if (res?.ok && Array.isArray(res.items)) {
        backendStatus.value = 'online'
        publicLiveLocations.value = res.items
      }
    } catch {
      // Abaikan jika perangkat sedang offline
    }
  }

  /**
   * Membuat tautan & kode privat lingkar keluarga di Firebase RTDB (POST /api/v1/family-circles).
   */
  async function generateFamilyLink() {
    if (isAuthenticated.value) {
      try {
        const res = await createFamilyCircle()
        if (res?.ok && res.circle?.circleCode) {
          backendStatus.value = 'online'
          familyCircle.value = {
            token: res.circle.circleCode,
            circleCode: res.circle.circleCode,
            createdAt: Date.now(),
            expiresAt: Number(res.circle.expiresAt) || Date.now() + SHARE_RETENTION_MS,
          }
          persistLightState()
          return familyLinkUrl.value
        }
      } catch (err) {
        console.warn('[EvacAPI] createFamilyCircle failed:', err?.message || err)
      }
    }
    const token = generateSecureFamilyToken().slice(0, 8).toUpperCase()
    familyCircle.value = {
      token,
      circleCode: token,
      createdAt: Date.now(),
      expiresAt: Date.now() + SHARE_RETENTION_MS,
    }
    persistLightState()
    return familyLinkUrl.value
  }

  /**
   * Mencabut (revoke) tautan privat keluarga seketika di Firebase RTDB (POST /api/v1/family-circles/revoke).
   */
  async function revokeFamilyLink() {
    const code = familyCircle.value?.circleCode || familyCircle.value?.token
    if (code && isAuthenticated.value) {
      try {
        await revokeFamilyCircle(code)
      } catch (err) {
        console.warn('[EvacAPI] revokeFamilyCircle failed:', err?.message || err)
      }
    }
    familyCircle.value = null
    persistLightState()
  }

  /**
   * Mengirim/mengaktifkan siaran lokasi darurat setelah persetujuan eksplisit (Opt-In UU PDP).
   * Terhubung ke POST /api/v1/locations dengan fallback antrean luring.
   */
  async function shareEmergencyLocation(payload, { isOnline = true } = {}) {
    if (payload?.consentGiven !== true) {
      return { ok: false, error: 'Persetujuan eksplisit berbagi lokasi (UU PDP) wajib dicentang.' }
    }
    const check = validateLocationPayload(payload)
    if (!check.ok) return check

    const timestamp = Date.now()
    let updatedAt = timestamp
    let expiresAt = timestamp + SHARE_RETENTION_MS
    let deliveryStatus = 'queued_offline'
    let syncError = ''

    if (isOnline && isAuthenticated.value) {
      try {
        const res = await postActiveLocation({
          consentGiven: true,
          lat: check.data.lat,
          lng: check.data.lng,
          accuracy: check.data.accuracy,
          status: check.data.status,
          note: check.data.note,
          zoneKey: check.data.zoneKey,
        })
        backendStatus.value = 'online'
        updatedAt = Number(res?.updatedAt) || timestamp
        expiresAt = Number(res?.expiresAt) || timestamp + SHARE_RETENTION_MS
        deliveryStatus = 'sent'
        syncPublicZonesFromApi()
        syncPublicLiveLocationsFromApi()
      } catch (err) {
        console.warn('[EvacAPI] postActiveLocation failed:', err?.message || err)
        syncError = err?.message || 'Gagal mengirim ke server, disimpan ke antrean luring.'
        deliveryStatus = 'queued_offline'
      }
    }

    activeShare.value = {
      ...check.data,
      sharedAt: timestamp,
      lastUpdatedAt: updatedAt,
      expiresAt,
      recipients: [
        'Relawan & Petugas Terautentikasi',
        ...(familyCircle.value ? ['Lingkar Keluarga Privat Aktif'] : []),
      ],
      deliveryStatus,
    }
    userCoords.value = { lat: check.data.lat, lng: check.data.lng, accuracy: check.data.accuracy }
    userCoordsSource.value = 'gps'
    pendingOfflineSync.value = deliveryStatus !== 'sent'
    persistLightState()

    return { ok: true, data: activeShare.value, warning: syncError }
  }

  /**
   * Memperbarui koordinat lokasi darurat aktif secara berkala (interval 15 detik)
   * ke POST /api/v1/locations tanpa menyimpan riwayat pergerakan panjang (UU PDP).
   */
  async function refreshActiveSharePosition(
    { lat, lng, accuracy = 25, isFallback = false },
    { isOnline = true } = {},
  ) {
    if (!activeShare.value) return false
    if (Date.now() > activeShare.value.expiresAt) {
      await markSafeAndStopSharing()
      return false
    }
    const check = validateLocationPayload({
      lat,
      lng,
      accuracy,
      status: activeShare.value.status,
      note: activeShare.value.note || activeShare.value.label,
      zoneKey: activeShare.value.zoneKey || 'umum',
    })
    if (!check.ok) return false

    let updatedAt = Date.now()
    let expiresAt = activeShare.value.expiresAt
    let deliveryStatus = 'queued_offline'

    if (isOnline && isAuthenticated.value) {
      try {
        const res = await postActiveLocation({
          consentGiven: true,
          lat: check.data.lat,
          lng: check.data.lng,
          accuracy: check.data.accuracy,
          status: check.data.status,
          note: check.data.note,
          zoneKey: check.data.zoneKey,
        })
        backendStatus.value = 'online'
        updatedAt = Number(res?.updatedAt) || updatedAt
        expiresAt = Number(res?.expiresAt) || expiresAt
        deliveryStatus = 'sent'
      } catch {
        deliveryStatus = 'queued_offline'
      }
    }

    activeShare.value = {
      ...activeShare.value,
      lat: check.data.lat,
      lng: check.data.lng,
      accuracy: check.data.accuracy,
      lastUpdatedAt: updatedAt,
      expiresAt,
      deliveryStatus,
    }
    userCoords.value = { lat: check.data.lat, lng: check.data.lng, accuracy: check.data.accuracy }
    userCoordsSource.value = 'gps'
    pendingOfflineSync.value = deliveryStatus !== 'sent'
    persistLightState()
    return true
  }

  /**
   * Menyinkronkan antrean lokasi luring ke POST /api/v1/locations saat koneksi kembali online.
   */
  async function flushOfflineShareQueue() {
    if (!pendingOfflineSync.value || !activeShare.value) return false
    if (Date.now() > activeShare.value.expiresAt) {
      await markSafeAndStopSharing()
      return false
    }
    if (!isAuthenticated.value) return false

    try {
      const res = await postActiveLocation({
        consentGiven: true,
        lat: activeShare.value.lat,
        lng: activeShare.value.lng,
        accuracy: activeShare.value.accuracy,
        status: activeShare.value.status,
        note: activeShare.value.note || activeShare.value.label || '',
        zoneKey: activeShare.value.zoneKey || 'umum',
      })
      backendStatus.value = 'online'
      activeShare.value = {
        ...activeShare.value,
        deliveryStatus: 'sent',
        lastUpdatedAt: Number(res?.updatedAt) || Date.now(),
        expiresAt: Number(res?.expiresAt) || activeShare.value.expiresAt,
        syncedAt: Date.now(),
      }
      pendingOfflineSync.value = false
      persistLightState()
      return true
    } catch {
      return false
    }
  }

  /**
   * Tombol "Saya Sudah Aman": mengirim POST /api/v1/locations/safe lalu menghapus data lokasi aktif (UU PDP).
   */
  async function markSafeAndStopSharing() {
    if (isAuthenticated.value && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        await postMarkSafe('SAFE')
        syncPublicZonesFromApi()
        syncPublicLiveLocationsFromApi()
      } catch {
        // Tetap hapus state lokal agar privasi pengguna di perangkat langsung terjaga
      }
    }
    activeShare.value = null
    pendingOfflineSync.value = false
    isNavigating.value = false
    persistLightState()
  }

  /**
   * Mengambil lokasi live warga/keluarga terotorisasi via GET /api/v1/locations
   * untuk ditampilkan pada peta Leaflet EvacuationMap.vue.
   */
  async function fetchAuthorizedPeerLocations({ scope = 'responders', circleCode = '' } = {}) {
    if (!isAuthenticated.value) {
      peerLocationError.value = 'Masuk akun terlebih dahulu untuk memantau lokasi terotorisasi.'
      return { ok: false, error: peerLocationError.value }
    }
    if (scope === 'responders' && !canManageAssemblyPoints.value) {
      peerLocationError.value = 'Akses pantauan relawan hanya untuk akun Relawan atau Petugas.'
      return { ok: false, error: peerLocationError.value }
    }
    if (scope === 'family' && (!circleCode || String(circleCode).trim().length < 6)) {
      peerLocationError.value = 'Masukkan kode lingkar keluarga (6–16 karakter).'
      return { ok: false, error: peerLocationError.value }
    }

    isLoadingPeerLocations.value = true
    peerLocationError.value = ''
    try {
      if (scope === 'family' && circleCode) {
        await joinFamilyCircle(circleCode).catch(() => {})
      }
      const res = await fetchAuthorizedLocations({ scope, circleCode })
      backendStatus.value = 'online'
      authorizedPeerLocations.value = Array.isArray(res?.items) ? res.items : []
      activePeerScope.value = scope
      if (scope === 'family') {
        activeCircleCode.value = String(circleCode).trim()
        persistLightState()
      }
      return {
        ok: true,
        count: authorizedPeerLocations.value.length,
        items: authorizedPeerLocations.value,
      }
    } catch (err) {
      peerLocationError.value = err?.message || 'Gagal memuat lokasi live dari server.'
      return { ok: false, error: peerLocationError.value }
    } finally {
      isLoadingPeerLocations.value = false
    }
  }

  function clearAuthorizedPeerLocations() {
    authorizedPeerLocations.value = []
    activePeerScope.value = null
    peerLocationError.value = ''
  }

  /**
   * Menambahkan Titik Kumpul Relawan via POST /api/v1/meeting-points (khusus volunteer / officer).
   */
  async function publishAssemblyPoint(payload) {
    if (!canManageAssemblyPoints.value) {
      return {
        ok: false,
        error:
          'Akses ditolak: hanya peran Relawan atau Petugas terautentikasi yang dapat menambah Titik Kumpul.',
      }
    }
    const check = validateAssemblyPointPayload(payload)
    if (!check.ok) return check

    try {
      const res = await createMeetingPoint({
        name: check.data.name,
        lat: check.data.lat,
        lng: check.data.lng,
        capacityStatus: toApiCapacityStatus(check.data.capacityStatus),
        notes: check.data.accessNote,
      })
      backendStatus.value = 'online'
      const savedPoint = res?.item
        ? mapApiMeetingPoint(res.item)
        : {
            id: `tk-${Date.now().toString(36)}`,
            ...check.data,
            sourceType: 'VOLUNTEER_VERIFIED',
            verifiedBy:
              userRole.value === 'officer'
                ? 'Petugas BPBD Terautentikasi'
                : 'Relawan Terautentikasi',
            updatedAt: new Date().toISOString(),
          }
      assemblyPoints.value = [
        savedPoint,
        ...assemblyPoints.value.filter((p) => p.id !== savedPoint.id),
      ]
      selectedPointId.value = savedPoint.id
      writeJson(POINTS_KEY, assemblyPoints.value)
      return { ok: true, data: savedPoint }
    } catch (err) {
      if (err?.status === 403 || err?.status === 401 || err?.status === 400) {
        return { ok: false, error: err.message }
      }
      // Fallback simpan lokal bila server sementara tidak terjangkau
      const localPoint = {
        id: `tk-${Date.now().toString(36)}`,
        ...check.data,
        sourceType: 'VOLUNTEER_VERIFIED',
        verifiedBy:
          userRole.value === 'officer'
            ? 'Petugas BPBD (Tersimpan Lokal)'
            : 'Relawan (Tersimpan Lokal)',
        updatedAt: new Date().toISOString(),
      }
      assemblyPoints.value = [localPoint, ...assemblyPoints.value]
      selectedPointId.value = localPoint.id
      writeJson(POINTS_KEY, assemblyPoints.value)
      return {
        ok: true,
        data: localPoint,
        warning: 'Disimpan secara lokal karena server sedang tidak terjangkau.',
      }
    }
  }

  /**
   * Membaca status kesegaran cache MAGMA (TTL 6 jam) untuk menampilkan penanda "Data tidak terkini" bila kedaluwarsa.
   */
  function getMagmaCacheFreshness() {
    const cached = readJson(MAGMA_VAR_CACHE_KEY, null)
    if (!cached?.timestamp) {
      return {
        hasCache: false,
        isStale: true,
        timestamp: 0,
        source: 'Snapshot Luring Lokal',
        updatedText: 'Belum pernah disinkronkan',
      }
    }
    const ageMs = Math.max(0, Date.now() - Number(cached.timestamp))
    const isStale = ageMs >= MAGMA_TTL_MS
    const dt = new Date(Number(cached.timestamp))
    const updatedText = dt.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
    return {
      hasCache: true,
      isStale,
      timestamp: Number(cached.timestamp),
      source: String(cached.source || 'Cache MAGMA'),
      updatedText,
    }
  }

  return {
    evacuationRoutes,
    logisticsMissions,
    isolatedAreas,
    currentUser,
    isAuthenticated,
    isFirebaseConfigured,
    authLoading,
    authError,
    backendStatus,
    userRole,
    canManageAssemblyPoints,
    activeShare,
    pendingOfflineSync,
    familyCircle,
    familyLinkUrl,
    authorizedPeerLocations,
    publicLiveLocations,
    visiblePeerLocations,
    activePeerScope,
    activeCircleCode,
    isLoadingPeerLocations,
    peerLocationError,
    assemblyPoints,
    effectiveAssemblyPoints,
    knownVolcanoes,
    publicZoneAggregates,
    emergencyContacts,
    offlineSafetyGuides,
    selectedPointId,
    selectedPoint,
    activeRoute,
    isNavigating,
    userCoords,
    userCoordsSource,
    userHazardStatus,
    isPointOutsideActiveHazards,
    setUserOrigin,
    initAuthAndBackendSync,
    disposeAuthListener,
    registerWithEmailAccount,
    loginWithEmailAccount,
    loginWithGoogleAccount,
    signOutAccount,
    syncMeetingPointsFromApi,
    syncPublicZonesFromApi,
    syncPublicLiveLocationsFromApi,
    generateFamilyLink,
    revokeFamilyLink,
    shareEmergencyLocation,
    refreshActiveSharePosition,
    flushOfflineShareQueue,
    markSafeAndStopSharing,
    fetchAuthorizedPeerLocations,
    clearAuthorizedPeerLocations,
    publishAssemblyPoint,
    getMagmaCacheFreshness,
  }
})
