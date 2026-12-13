import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import offlinePack from '../data/offlineEmergencyPack.json'
import {
  generateSecureFamilyToken,
  validateAssemblyPointPayload,
  validateLocationPayload,
} from '../utils/evacuationSecurity'

const PREFS_KEY = 'geopulse_evac_state_v1'
const POINTS_KEY = 'geopulse_evac_points_v1'
const MAGMA_VAR_CACHE_KEY = 'geopulse_magma_var_cache_v1'
const MAGMA_TTL_MS = 6 * 60 * 60 * 1000 // 6 Jam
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

  // Akun terautentikasi & peran akses (UU PDP role-based): 'visitor' | 'family' | 'volunteer' | 'officer'
  const currentUser = ref(
    saved?.currentUser && typeof saved.currentUser === 'object' ? saved.currentUser : null,
  )
  const userRole = ref(
    ['visitor', 'family', 'volunteer', 'officer'].includes(saved?.userRole)
      ? saved.userRole
      : 'visitor',
  )
  const isAuthenticated = computed(() => Boolean(currentUser.value))

  // State siaran lokasi darurat aktif (OPT-IN, tidak pernah aktif otomatis saat load)
  const activeShare = ref(validSavedShare)
  const pendingOfflineSync = ref(Boolean(saved?.pendingOfflineSync && validSavedShare))
  const familyCircle = ref(validFamily)

  // Titik Kumpul Relawan (bawaan luring + titik baru dari relawan/petugas)
  const storedPoints = readJson(POINTS_KEY, null)
  const assemblyPoints = ref(
    Array.isArray(storedPoints) && storedPoints.length
      ? storedPoints
      : offlinePack.assemblyPoints,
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
    validSavedShare ? { lat: validSavedShare.lat, lng: validSavedShare.lng } : null,
  )

  const canManageAssemblyPoints = computed(
    () =>
      isAuthenticated.value && (userRole.value === 'volunteer' || userRole.value === 'officer'),
  )

  const selectedPoint = computed(
    () => assemblyPoints.value.find((p) => p.id === selectedPointId.value) || null,
  )

  const familyLinkUrl = computed(() => {
    if (!familyCircle.value?.token || typeof window === 'undefined') return ''
    return `${window.location.origin}/evakuasi?family_token=${familyCircle.value.token}`
  })

  function persistLightState() {
    writeJson(PREFS_KEY, {
      currentUser: currentUser.value,
      userRole: userRole.value,
      activeShare: activeShare.value,
      pendingOfflineSync: pendingOfflineSync.value,
      familyCircle: familyCircle.value,
    })
  }

  function signInAccount({ name, role = 'visitor' } = {}) {
    const cleanName = String(name || '').trim().slice(0, 48) || 'Warga Siaga'
    const safeRole = ['visitor', 'family', 'volunteer', 'officer'].includes(role) ? role : 'visitor'
    currentUser.value = { name: cleanName, role: safeRole, signedInAt: Date.now() }
    userRole.value = safeRole
    persistLightState()
  }

  function signOutAccount() {
    currentUser.value = null
    userRole.value = 'visitor'
    markSafeAndStopSharing()
  }

  function setUserRole(role) {
    if (['visitor', 'family', 'volunteer', 'officer'].includes(role)) {
      userRole.value = role
      if (currentUser.value) {
        currentUser.value = { ...currentUser.value, role }
      }
      persistLightState()
    }
  }

  /**
   * Membuat tautan privat lingkar keluarga (berlaku 24 jam, dapat dicabut kapan saja).
   */
  function generateFamilyLink() {
    const token = generateSecureFamilyToken()
    familyCircle.value = {
      token,
      createdAt: Date.now(),
      expiresAt: Date.now() + SHARE_RETENTION_MS,
    }
    persistLightState()
    return familyLinkUrl.value
  }

  /**
   * Mencabut (revoke) tautan privat keluarga seketika.
   */
  function revokeFamilyLink() {
    familyCircle.value = null
    persistLightState()
  }

  /**
   * Mengirim/mengaktifkan siaran lokasi darurat setelah persetujuan eksplisit (Opt-In UU PDP).
   * Hanya menyimpan 1 titik lokasi terakhir (tanpa riwayat pergerakan) dengan masa retensi maks. 24 jam.
   */
  function shareEmergencyLocation(payload, { isOnline = true } = {}) {
    const check = validateLocationPayload(payload)
    if (!check.ok) return check

    const timestamp = Date.now()
    activeShare.value = {
      ...check.data,
      sharedAt: timestamp,
      lastUpdatedAt: timestamp,
      expiresAt: timestamp + SHARE_RETENTION_MS,
      recipients: [
        'Relawan & Petugas Terautentikasi',
        ...(familyCircle.value ? ['Lingkar Keluarga Privat Aktif'] : []),
      ],
      deliveryStatus: isOnline ? 'sent' : 'queued_offline',
    }
    userCoords.value = { lat: check.data.lat, lng: check.data.lng }
    pendingOfflineSync.value = !isOnline
    persistLightState()

    return { ok: true, data: activeShare.value }
  }

  /**
   * Memperbarui koordinat lokasi darurat aktif secara berkala (interval 15 detik)
   * tanpa menyimpan riwayat pergerakan panjang (UU PDP).
   */
  function refreshActiveSharePosition({ lat, lng, accuracy = 35 }, { isOnline = true } = {}) {
    if (!activeShare.value) return false
    if (Date.now() > activeShare.value.expiresAt) {
      markSafeAndStopSharing()
      return false
    }
    const check = validateLocationPayload({
      lat,
      lng,
      accuracy,
      status: activeShare.value.status,
      label: activeShare.value.label,
    })
    if (!check.ok) return false

    activeShare.value = {
      ...activeShare.value,
      lat: check.data.lat,
      lng: check.data.lng,
      accuracy: check.data.accuracy,
      lastUpdatedAt: Date.now(),
      deliveryStatus: isOnline ? 'sent' : 'queued_offline',
    }
    userCoords.value = { lat: check.data.lat, lng: check.data.lng }
    pendingOfflineSync.value = !isOnline
    persistLightState()
    return true
  }

  /**
   * Menyinkronkan antrean lokasi luring saat koneksi kembali online.
   */
  function flushOfflineShareQueue() {
    if (!pendingOfflineSync.value || !activeShare.value) return false
    if (Date.now() > activeShare.value.expiresAt) {
      markSafeAndStopSharing()
      return false
    }
    activeShare.value = {
      ...activeShare.value,
      deliveryStatus: 'sent',
      syncedAt: Date.now(),
    }
    pendingOfflineSync.value = false
    persistLightState()
    return true
  }

  /**
   * Tombol "Saya Sudah Aman": segera menghentikan siaran lokasi dan menghapus data lokasi aktif (UU PDP).
   */
  function markSafeAndStopSharing() {
    activeShare.value = null
    pendingOfflineSync.value = false
    isNavigating.value = false
    persistLightState()
  }

  /**
   * Menambahkan / memperbarui Titik Kumpul Relawan (khusus peran volunteer / officer).
   */
  function publishAssemblyPoint(payload) {
    if (!canManageAssemblyPoints.value) {
      return {
        ok: false,
        error: 'Akses ditolak: hanya peran Relawan atau Petugas terautentikasi yang dapat menambah Titik Kumpul.',
      }
    }
    const check = validateAssemblyPointPayload(payload)
    if (!check.ok) return check

    const newPoint = {
      id: `tk-${Date.now().toString(36)}`,
      ...check.data,
      verifiedBy: userRole.value === 'officer' ? 'Petugas BPBD Terautentikasi' : 'Relawan Terautentikasi',
      updatedAt: new Date().toISOString(),
    }
    assemblyPoints.value = [newPoint, ...assemblyPoints.value]
    selectedPointId.value = newPoint.id
    writeJson(POINTS_KEY, assemblyPoints.value)
    return { ok: true, data: newPoint }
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
    userRole,
    canManageAssemblyPoints,
    activeShare,
    pendingOfflineSync,
    familyCircle,
    familyLinkUrl,
    assemblyPoints,
    publicZoneAggregates,
    emergencyContacts,
    offlineSafetyGuides,
    selectedPointId,
    selectedPoint,
    activeRoute,
    isNavigating,
    userCoords,
    signInAccount,
    signOutAccount,
    setUserRole,
    generateFamilyLink,
    revokeFamilyLink,
    shareEmergencyLocation,
    refreshActiveSharePosition,
    flushOfflineShareQueue,
    markSafeAndStopSharing,
    publishAssemblyPoint,
    getMagmaCacheFreshness,
  }
})
