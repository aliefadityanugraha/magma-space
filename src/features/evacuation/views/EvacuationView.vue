<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import EduIcon from '@/features/education/components/EduIcon.vue'
import EvacuationMap from '../components/EvacuationMap.vue'
import { useEvacuationStore } from '../store/useEvacuationStore'
import { computeFastestRoute, haversineKm } from '../utils/evacuationSecurity'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'

const STATUS_OPTIONS = [
  { value: 'SOS', label: 'Darurat / SOS', icon: 'crisis_alert' },
  { value: 'EVACUATING', label: 'Sedang Evakuasi', icon: 'directions_run' },
  { value: 'SHARING', label: 'Berbagi Lokasi', icon: 'share_location' },
]

const ZONE_PRESETS = [
  { key: 'umum', label: 'Umum / Otomatis' },
  { key: 'diy-sleman-cangkringan', label: 'Lereng Merapi — Cangkringan' },
  { key: 'diy-sleman-pakem', label: 'Lereng Merapi — Pakem' },
  { key: 'jatim-kediri-mojoroto', label: 'Kediri — Kec. Mojoroto' },
  { key: 'jatim-lumajang-pronojiwo', label: 'Lumajang — Pronojiwo' },
]

const ROLE_META = {
  visitor: { label: 'Tamu', badge: 'bg-slate-100 text-slate-700' },
  citizen: { label: 'Warga', badge: 'bg-sky-100 text-sky-800' },
  family: { label: 'Keluarga', badge: 'bg-sky-100 text-sky-800' },
  volunteer: { label: 'Relawan', badge: 'bg-emerald-100 text-emerald-800' },
  officer: { label: 'Petugas BPBD', badge: 'bg-amber-100 text-amber-900' },
}

const CAPACITY_BADGE = {
  available: { label: 'Tersedia', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  limited: { label: 'Terbatas', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
  full: { label: 'Penuh', cls: 'bg-red-50 text-red-700 border-red-300' },
}

const evacStore = useEvacuationStore()
const { isOnline } = usePwaOfflineSync()

const mapRef = ref(null)
const SOURCE_FILTER_OPTIONS = [
  { key: 'ALL', label: 'Semua' },
  { key: 'VOLUNTEER_VERIFIED', label: 'Terverifikasi Relawan' },
  { key: 'MAGMA_SAFE_RADIUS_ESTIMATE', label: 'Estimasi MAGMA' },
]

const SOURCE_BADGE = {
  VOLUNTEER_VERIFIED: {
    label: 'Terverifikasi Relawan',
    cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    icon: 'verified',
  },
  MAGMA_SAFE_RADIUS_ESTIMATE: {
    label: 'Estimasi Luar Radius MAGMA',
    cls: 'border-sky-200 bg-sky-50 text-sky-800',
    icon: 'radar',
  },
}

const NEARBY_RADIUS_KM = 50

const isCompact = () => typeof window !== 'undefined' && window.innerWidth < 768
const isLeftOpen = ref(!isCompact())
const isSheetCollapsed = ref(false)
const activeTab = ref('points') // 'points' | 'offline'
const sourceFilter = ref('ALL') // 'ALL' | 'VOLUNTEER_VERIFIED' | 'MAGMA_SAFE_RADIUS_ESTIMATE'
const showAllPoints = ref(false)

// Modal Akun (Firebase Auth Email/Password + Google) & Pantau Lokasi Live
const showAccountModal = ref(false)
const showMagmaPopover = ref(false)
const authTab = ref('login') // 'login' | 'register'
const authDisplayName = ref('')
const authEmail = ref('')
const authPassword = ref('')
const authRegisterRole = ref('citizen') // 'citizen' | 'volunteer' (sesuai API_SPEC.md)
const authLocalError = ref('')
const familyCopied = ref(false)
const familyCircleCodeInput = ref(evacStore.activeCircleCode || '')

// State opt-in UU PDP lokasi darurat (di Pinned Card)
const showShareOptInForm = ref(false)
const pdpConsent = ref(false)
const selectedCondition = ref('SOS')
const conditionNote = ref('')
const selectedZoneKey = ref('umum')
const isLocating = ref(false)
const shareFeedback = ref({ type: '', text: '' })

// State mode relawan tambah titik kumpul (toggle ringkas di header Titik Kumpul)
const showVolunteerForm = ref(false)
const isPickMode = ref(false)
const newPointName = ref('')
const newPointCapacity = ref('available')
const newPointNote = ref('')
const newPointCoords = ref({ lat: -7.658, lng: 110.442 })
const pointFeedback = ref({ type: '', text: '' })

// Routing & refresh interval 15 detik
const isRouting = ref(false)
const isDetectingGps = ref(false)
const gpsNotice = ref('')
const zoneAlertBanner = ref(null) // { level: 'danger' | 'safe', title: string, detail: string }
let zoneAlertTimer = null

function dismissZoneAlertBanner() {
  zoneAlertBanner.value = null
  if (zoneAlertTimer) {
    window.clearTimeout(zoneAlertTimer)
    zoneAlertTimer = null
  }
}

function handleZoneAlertEscapeClick() {
  handleFindEscapeRoute()
  dismissZoneAlertBanner()
}

function switchAuthTab(tab) {
  authTab.value = tab
  authLocalError.value = ''
}

function triggerZoneStatusNotification(accuracyMeters) {
  dismissZoneAlertBanner()
  const status = evacStore.userHazardStatus
  if (!status?.hasLocation) return

  if (status.inDangerZone && status.activeHazard) {
    const h = status.activeHazard
    const title = 'Peringatan: Anda Berada dalam Zona Rawan!'
    const detail = `Posisi Anda berada di dalam radius bahaya ${h.name} (±${h.distKm} km • Level ${h.level}). Segera menuju titik aman di luar zona bahaya.`
    zoneAlertBanner.value = { level: 'danger', title, detail }
    sendBrowserNotification(title, detail)
    return
  }

  const nearest = status.nearestVolcano || status.nearestHazard
  const title = 'Lokasi Anda Aman — Di Luar Zona Rawan'
  const detail =
    nearest && nearest.distKm !== null
      ? `${nearest.name} terdekat berjarak ±${nearest.distKm} km dari lokasi Anda (akurasi GPS ±${Math.round(accuracyMeters || 25)} m).`
      : `Posisi Anda terdeteksi di luar radius bahaya aktif MAGMA (akurasi GPS ±${Math.round(accuracyMeters || 25)} m).`
  zoneAlertBanner.value = { level: 'safe', title, detail }
  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    sendBrowserNotification(title, detail)
  }
  zoneAlertTimer = window.setTimeout(() => {
    zoneAlertBanner.value = null
    zoneAlertTimer = null
  }, 7500)
}
const magmaFreshness = ref(evacStore.getMagmaCacheFreshness())
const nowTick = ref(Date.now())
let liveRefreshTimer = null
let peerRefreshTimer = null
let clockTickTimer = null

const referenceOrigin = computed(() => evacStore.userCoords || null)

/**
 * Daftar Titik Kumpul diurutkan otomatis dari jarak terdekat ke Lokasi Saya (GPS).
 */
const sortedAssemblyPoints = computed(() => {
  const origin = referenceOrigin.value
  return [...evacStore.effectiveAssemblyPoints]
    .filter((pt) => {
      if (sourceFilter.value === 'ALL') return true
      return (pt.sourceType || 'VOLUNTEER_VERIFIED') === sourceFilter.value
    })
    .map((pt) => ({
      ...pt,
      sourceType: pt.sourceType || 'VOLUNTEER_VERIFIED',
      distKm: origin
        ? Number(haversineKm(origin.lat, origin.lng, pt.lat, pt.lng).toFixed(1))
        : null,
      isOutsideKrb: evacStore.isPointOutsideActiveHazards(pt),
    }))
    .sort((a, b) => {
      if (a.distKm == null && b.distKm == null) return 0
      if (a.distKm == null) return 1
      if (b.distKm == null) return -1
      return a.distKm - b.distKm
    })
})

/**
 * Titik evakuasi yang relevan / dekat (<= 50 km dari Lokasi Saya).
 * Titik jauh (> 50 km) atau data seed statis saat jauh disimpan di balik tombol "Lihat Semua (View All)".
 */
const nearbyAssemblyPoints = computed(() => {
  const hasOrigin = Boolean(referenceOrigin.value)
  if (!hasOrigin) {
    return sortedAssemblyPoints.value.filter((pt) => !pt.isSeed)
  }
  return sortedAssemblyPoints.value.filter(
    (pt) => pt.distKm !== null && pt.distKm <= NEARBY_RADIUS_KM,
  )
})

const hiddenPointsCount = computed(() =>
  Math.max(0, sortedAssemblyPoints.value.length - nearbyAssemblyPoints.value.length),
)

const displayedAssemblyPoints = computed(() =>
  showAllPoints.value ? sortedAssemblyPoints.value : nearbyAssemblyPoints.value,
)

const mapAssemblyPoints = computed(() => {
  const list = [...displayedAssemblyPoints.value]
  if (evacStore.selectedPointId && !list.some((p) => p.id === evacStore.selectedPointId)) {
    const sel = sortedAssemblyPoints.value.find((p) => p.id === evacStore.selectedPointId)
    if (sel) list.push(sel)
  }
  return list
})

const activeConditionLabel = computed(() => {
  const s = evacStore.activeShare?.status
  return STATUS_OPTIONS.find((o) => o.value === s)?.label || 'Darurat / SOS'
})

const remainingHoursLabel = computed(() => {
  void nowTick.value
  const exp = evacStore.activeShare?.expiresAt
  if (!exp) return ''
  const diffMs = Math.max(0, exp - Date.now())
  const hours = Math.floor(diffMs / 3600000)
  const mins = Math.floor((diffMs % 3600000) / 60000)
  return hours > 0 ? `${hours} jam ${mins} mnt lagi` : `${mins} menit lagi`
})

const googleMapsNavUrl = computed(() => {
  const pt = evacStore.selectedPoint
  if (!pt) return '#'
  return `https://www.google.com/maps/dir/?api=1&destination=${pt.lat},${pt.lng}&travelmode=driving`
})

function sendBrowserNotification(title, body) {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: '/pwa-192x192.png' })
    } catch {
      // Abaikan bila diblokir
    }
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then((perm) => {
      if (perm === 'granted') {
        try {
          new Notification(title, { body, icon: '/pwa-192x192.png' })
        } catch {
          // Abaikan
        }
      }
    })
  }
}

function getCurrentGpsPosition() {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: false, error: 'Browser tidak mendukung layanan lokasi GPS.' })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          ok: true,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy || 35,
        }),
      (err) => {
        const msg =
          err?.code === 1
            ? 'Izin lokasi ditolak. Aktifkan izin lokasi browser untuk menampilkan Lokasi Saya.'
            : 'Gagal mendeteksi sinyal GPS terkini. Coba tekan tombol Lokasi Saya lagi.'
        resolve({ ok: false, error: msg })
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 },
    )
  })
}

function startLiveRefreshInterval() {
  stopLiveRefreshInterval()
  liveRefreshTimer = window.setInterval(async () => {
    if (!evacStore.activeShare) {
      stopLiveRefreshInterval()
      return
    }
    const gps = await getCurrentGpsPosition()
    if (gps.ok) {
      await evacStore.refreshActiveSharePosition(gps, { isOnline: isOnline.value })
    }
  }, 15000)
}

function stopLiveRefreshInterval() {
  if (liveRefreshTimer) {
    window.clearInterval(liveRefreshTimer)
    liveRefreshTimer = null
  }
}

function startPeerRefreshInterval() {
  stopPeerRefreshInterval()
  peerRefreshTimer = window.setInterval(async () => {
    if (!evacStore.activePeerScope || !evacStore.isAuthenticated || !isOnline.value) return
    await evacStore.fetchAuthorizedPeerLocations({
      scope: evacStore.activePeerScope,
      circleCode: evacStore.activeCircleCode,
    })
  }, 15000)
}

function stopPeerRefreshInterval() {
  if (peerRefreshTimer) {
    window.clearInterval(peerRefreshTimer)
    peerRefreshTimer = null
  }
}

async function handleAuthSubmit() {
  authLocalError.value = ''
  if (!authEmail.value.trim() || !authPassword.value) {
    authLocalError.value = 'Email dan kata sandi wajib diisi.'
    return
  }

  let res
  if (authTab.value === 'register') {
    if (authDisplayName.value.trim().length < 2) {
      authLocalError.value = 'Username / nama tampilan minimal 2 karakter.'
      return
    }
    if (authPassword.value.length < 6) {
      authLocalError.value = 'Kata sandi minimal 6 karakter.'
      return
    }
    res = await evacStore.registerWithEmailAccount({
      displayName: authDisplayName.value.trim(),
      email: authEmail.value.trim(),
      password: authPassword.value,
      role: authRegisterRole.value,
    })
  } else {
    res = await evacStore.loginWithEmailAccount({
      email: authEmail.value.trim(),
      password: authPassword.value,
    })
  }

  if (!res.ok) {
    authLocalError.value = res.error
    return
  }

  authPassword.value = ''
  showAccountModal.value = false
}

async function handleGoogleAuth() {
  authLocalError.value = ''
  const res = await evacStore.loginWithGoogleAccount({
    role: authTab.value === 'register' ? authRegisterRole.value : 'citizen',
  })
  if (!res.ok) {
    authLocalError.value = res.error
    return
  }
  showAccountModal.value = false
}

async function handleSignOut() {
  stopLiveRefreshInterval()
  stopPeerRefreshInterval()
  await evacStore.signOutAccount()
  showVolunteerForm.value = false
  showAccountModal.value = false
}

async function handleLoadRespondersLocations() {
  const res = await evacStore.fetchAuthorizedPeerLocations({ scope: 'responders' })
  if (res.ok) {
    startPeerRefreshInterval()
    if (res.items?.[0]) {
      mapRef.value?.focusCoords({ lat: res.items[0].lat, lng: res.items[0].lng, zoom: 13 })
    }
  }
}

async function handleLoadFamilyLocations() {
  const res = await evacStore.fetchAuthorizedPeerLocations({
    scope: 'family',
    circleCode: familyCircleCodeInput.value.trim(),
  })
  if (res.ok) {
    startPeerRefreshInterval()
    if (res.items?.[0]) {
      mapRef.value?.focusCoords({ lat: res.items[0].lat, lng: res.items[0].lng, zoom: 14 })
    }
  }
}

function handleClearPeerLocations() {
  stopPeerRefreshInterval()
  evacStore.clearAuthorizedPeerLocations()
}

function handleFocusMyLocation() {
  const origin = referenceOrigin.value
  if (origin) {
    mapRef.value?.focusCoords({
      lat: origin.lat,
      lng: origin.lng,
      zoom: 14,
    })
  }
}

async function handleFindEscapeRoute() {
  if (!referenceOrigin.value) {
    await handleUseMyGpsLocation()
    if (!referenceOrigin.value) return
  }

  // Prioritaskan titik terdekat yang berada di luar radius KRB aktif
  const safeCandidate =
    sortedAssemblyPoints.value.find((pt) => pt.isOutsideKrb) || sortedAssemblyPoints.value[0]

  if (!safeCandidate) return

  if (safeCandidate.distKm !== null && safeCandidate.distKm > NEARBY_RADIUS_KM) {
    showAllPoints.value = true
  }
  evacStore.selectedPointId = safeCandidate.id
  isSheetCollapsed.value = false
  if (isCompact()) isLeftOpen.value = false
  await recalculateRoute(safeCandidate)
}

async function handleUseMyGpsLocation() {
  isDetectingGps.value = true
  gpsNotice.value = ''
  try {
    const gps = await getCurrentGpsPosition()
    if (!gps.ok) {
      gpsNotice.value = gps.error
      return
    }
    evacStore.setUserOrigin({ lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy })
    gpsNotice.value = `Lokasi Saya ditemukan (±${Math.round(gps.accuracy)} m).`
    triggerZoneStatusNotification(gps.accuracy)

    // Prioritaskan titik aman terdekat (<= 50 km & di luar KRB), atau langsung rute keluar jika di dalam zona bahaya
    const nearestSafeNearby = nearbyAssemblyPoints.value.find((pt) => pt.isOutsideKrb)
    const nearestSafeAny = sortedAssemblyPoints.value.find((pt) => pt.isOutsideKrb)

    if (nearestSafeNearby) {
      evacStore.selectedPointId = nearestSafeNearby.id
      await recalculateRoute(nearestSafeNearby)
    } else if (evacStore.userHazardStatus.inDangerZone && nearestSafeAny) {
      showAllPoints.value = true
      evacStore.selectedPointId = nearestSafeAny.id
      await recalculateRoute(nearestSafeAny)
    } else {
      // Tidak ada posko dalam 50 km & pengguna aman — pusatkan peta ke Lokasi Saya tanpa memaksa rute jauh
      evacStore.activeRoute = null
      evacStore.selectedPointId = null
      mapRef.value?.focusCoords({ lat: gps.lat, lng: gps.lng, zoom: 13 })
    }
  } finally {
    isDetectingGps.value = false
    if (gpsNotice.value) {
      window.setTimeout(() => {
        gpsNotice.value = ''
      }, 4500)
    }
  }
}

function openShareFlow() {
  if (!evacStore.isAuthenticated) {
    showAccountModal.value = true
    return
  }
  isLeftOpen.value = true
  showShareOptInForm.value = !showShareOptInForm.value
}

async function handleShareEmergencyLocation() {
  if (!pdpConsent.value) {
    shareFeedback.value = {
      type: 'error',
      text: 'Centang persetujuan privasi terlebih dahulu agar lokasi dapat dibagikan.',
    }
    return
  }

  isLocating.value = true
  shareFeedback.value = { type: '', text: '' }
  try {
    const gps = await getCurrentGpsPosition()
    if (!gps.ok) {
      shareFeedback.value = { type: 'error', text: gps.error }
      return
    }
    const res = await evacStore.shareEmergencyLocation(
      {
        consentGiven: true,
        lat: gps.lat,
        lng: gps.lng,
        accuracy: gps.accuracy,
        status: selectedCondition.value,
        note: conditionNote.value,
        zoneKey: selectedZoneKey.value || 'umum',
      },
      { isOnline: isOnline.value },
    )

    if (!res.ok) {
      shareFeedback.value = { type: 'error', text: res.error }
      return
    }

    showShareOptInForm.value = false
    startLiveRefreshInterval()
    mapRef.value?.focusCoords({ lat: gps.lat, lng: gps.lng, zoom: 15 })

    const condLabel =
      STATUS_OPTIONS.find((o) => o.value === selectedCondition.value)?.label || 'Darurat / SOS'
    if (res.data?.deliveryStatus === 'sent') {
      shareFeedback.value = {
        type: 'success',
        text: `Lokasi live aktif (${condLabel}). Diperbarui ke server tiap 15 detik & otomatis terhapus dalam 24 jam.`,
      }
      sendBrowserNotification(
        'Lokasi Darurat Aktif — MAGMA SPACE',
        `Status: ${condLabel}. Tekan "Saya Sudah Aman" kapan saja untuk menghentikan siaran.`,
      )
    } else {
      shareFeedback.value = {
        type: 'warn',
        text:
          res.warning ||
          'Mode Luring: lokasi masuk antrean aman dan otomatis terkirim saat sinyal kembali.',
      }
    }

    if (evacStore.selectedPoint) {
      await recalculateRoute(evacStore.selectedPoint)
    }
  } finally {
    isLocating.value = false
  }
}

async function handleMarkSafe() {
  stopLiveRefreshInterval()
  await evacStore.markSafeAndStopSharing()
  shareFeedback.value = {
    type: 'success',
    text: 'Siaran lokasi dihentikan & data lokasi aktif Anda telah dihapus dari server.',
  }
  sendBrowserNotification('Status Aman Tercatat', 'Siaran lokasi darurat telah dihentikan.')
}

async function handleCopyFamilyLink() {
  const url = evacStore.familyLinkUrl
  if (!url) return
  try {
    await navigator.clipboard.writeText(url)
    familyCopied.value = true
    window.setTimeout(() => {
      familyCopied.value = false
    }, 2200)
  } catch {
    // Abaikan bila clipboard diblokir
  }
}

async function handleUseMyGpsForPoint() {
  const gps = await getCurrentGpsPosition()
  if (!gps.ok) {
    pointFeedback.value = { type: 'error', text: gps.error }
    return
  }
  newPointCoords.value = {
    lat: Number(gps.lat.toFixed(6)),
    lng: Number(gps.lng.toFixed(6)),
  }
  isPickMode.value = false
}

function handleMapPick(coords) {
  newPointCoords.value = coords
  isPickMode.value = false
  pointFeedback.value = {
    type: 'success',
    text: `Koordinat dipilih dari peta: ${coords.lat}, ${coords.lng}`,
  }
}

async function handlePublishAssemblyPoint() {
  const res = await evacStore.publishAssemblyPoint({
    name: newPointName.value,
    lat: newPointCoords.value.lat,
    lng: newPointCoords.value.lng,
    capacityStatus: newPointCapacity.value,
    accessNote: newPointNote.value,
  })
  if (!res.ok) {
    pointFeedback.value = { type: 'error', text: res.error }
    return
  }
  newPointName.value = ''
  newPointNote.value = ''
  isPickMode.value = false
  showVolunteerForm.value = false
  pointFeedback.value = {
    type: 'success',
    text: res.warning
      ? `Titik kumpul "${res.data.name}" disimpan (${res.warning})`
      : `Titik kumpul "${res.data.name}" ditambahkan ke peta & server.`,
  }
  recalculateRoute(res.data)
}

async function recalculateRoute(point) {
  if (!point) return
  if (!referenceOrigin.value) {
    evacStore.activeRoute = null
    mapRef.value?.focusPoint(point)
    return
  }
  isRouting.value = true
  try {
    evacStore.activeRoute = await computeFastestRoute(referenceOrigin.value, point, isOnline.value)
  } finally {
    isRouting.value = false
  }
}

async function handleSelectPoint(pointId) {
  evacStore.selectedPointId = pointId
  isSheetCollapsed.value = false
  if (isCompact()) isLeftOpen.value = false
  const point = evacStore.selectedPoint
  if (point) {
    await recalculateRoute(point)
  }
}

function handleToggleNavigation() {
  evacStore.isNavigating = !evacStore.isNavigating
  if (evacStore.isNavigating && evacStore.selectedPoint) {
    sendBrowserNotification(
      `Navigasi Menuju ${evacStore.selectedPoint.name}`,
      `Jarak ${evacStore.activeRoute?.distanceKm || '-'} km (~${evacStore.activeRoute?.durationMin || '-'} menit).`,
    )
  }
}

function handleMapInteract() {
  showMagmaPopover.value = false
  showShareOptInForm.value = false
  if (isCompact()) {
    isLeftOpen.value = false
    isSheetCollapsed.value = true
  }
}

function toggleMagmaPopover() {
  mapRef.value?.closePopovers?.()
  showMagmaPopover.value = !showMagmaPopover.value
}

function openAccountModal() {
  mapRef.value?.closePopovers?.()
  showMagmaPopover.value = false
  showAccountModal.value = true
}

watch(isOnline, async (online) => {
  if (online && evacStore.pendingOfflineSync) {
    const flushed = await evacStore.flushOfflineShareQueue()
    if (flushed) {
      shareFeedback.value = {
        type: 'success',
        text: 'Koneksi kembali: lokasi darurat dari antrean luring berhasil dikirim ke server.',
      }
    }
  }
  if (online) {
    evacStore.syncMeetingPointsFromApi()
    evacStore.syncPublicZonesFromApi()
    evacStore.syncPublicLiveLocationsFromApi()
  }
})

onMounted(async () => {
  evacStore.initAuthAndBackendSync()
  magmaFreshness.value = evacStore.getMagmaCacheFreshness()

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const urlCode = params.get('circleCode') || params.get('family_token')
    if (urlCode) {
      familyCircleCodeInput.value = urlCode.slice(0, 16)
    }
  }

  if (evacStore.activeShare) {
    startLiveRefreshInterval()
  }
  clockTickTimer = window.setInterval(() => {
    nowTick.value = Date.now()
    magmaFreshness.value = evacStore.getMagmaCacheFreshness()
    if (isOnline.value) {
      evacStore.syncPublicZonesFromApi()
      evacStore.syncPublicLiveLocationsFromApi()
    }
  }, 15000)

  // Default langsung mencari Lokasi Saya terkini (GPS perangkat) saat halaman dibuka
  await handleUseMyGpsLocation()
})

onUnmounted(() => {
  stopLiveRefreshInterval()
  stopPeerRefreshInterval()
  dismissZoneAlertBanner()
  evacStore.disposeAuthListener()
  if (clockTickTimer) window.clearInterval(clockTickTimer)
})
</script>

<template>
  <section
    class="relative h-[calc(100dvh-56px)] w-full overflow-hidden bg-slate-100 text-slate-900 md:h-full"
    aria-label="Halaman Evakuasi Cepat & Koordinasi Darurat"
  >
    <!-- 1. PETA LEAFLET PENUH + LAYER WMS PVMBG & LEGENDA -->
    <EvacuationMap
      ref="mapRef"
      :assembly-points="mapAssemblyPoints"
      :volcanoes="evacStore.knownVolcanoes"
      :public-zones="evacStore.publicZoneAggregates"
      :peer-locations="evacStore.visiblePeerLocations"
      :active-share="evacStore.activeShare"
      :selected-point-id="evacStore.selectedPointId"
      :user-coords="evacStore.userCoords"
      :origin-coords="referenceOrigin"
      :origin-source="evacStore.userCoordsSource"
      :active-route="evacStore.activeRoute"
      :pick-mode="isPickMode"
      :has-right-panel="Boolean(evacStore.selectedPoint)"
      @select-point="handleSelectPoint"
      @map-pick="handleMapPick"
      @map-interact="handleMapInteract"
    />

    <!-- Banner mode pilih titik peta untuk Relawan -->
    <div
      v-if="isPickMode"
      class="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 px-3"
    >
      <div
        class="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white shadow-lg"
      >
        <EduIcon name="add_location_alt" class="text-[16px]" />
        <span>Ketuk peta untuk menentukan lokasi Titik Kumpul</span>
        <button
          type="button"
          class="ml-1 cursor-pointer rounded-full bg-white/20 px-2 py-0.5 text-[10px] hover:bg-white/30"
          @click="isPickMode = false"
        >
          Batal
        </button>
      </div>
    </div>

    <!-- 1b. NOTIFIKASI STATUS ZONA RAWAN / AMAN SETELAH CEK LOKASI GPS -->
    <div
      v-if="zoneAlertBanner"
      role="status"
      aria-live="polite"
      class="pointer-events-auto fixed inset-x-3 top-[122px] z-[1200] mx-auto max-w-md rounded-2xl border p-3.5 shadow-2xl backdrop-blur-md transition-all md:top-[92px] md:left-1/2 md:right-auto md:w-[420px] md:-translate-x-1/2"
      :class="
        zoneAlertBanner.level === 'danger'
          ? 'border-rose-400 bg-rose-600/95 text-white'
          : 'border-emerald-200 bg-white/95 text-zinc-900'
      "
    >
      <div class="flex items-start gap-3">
        <span
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          :class="
            zoneAlertBanner.level === 'danger'
              ? 'bg-white/20 text-white'
              : 'bg-emerald-100 text-emerald-700'
          "
        >
          <EduIcon
            :name="zoneAlertBanner.level === 'danger' ? 'warning' : 'verified_user'"
            class="text-[20px]"
            :class="{ 'animate-pulse': zoneAlertBanner.level === 'danger' }"
          />
        </span>
        <div class="min-w-0 flex-1">
          <p class="font-heading text-xs font-extrabold leading-snug sm:text-[13px]">
            {{ zoneAlertBanner.title }}
          </p>
          <p
            class="mt-0.5 text-[11px] leading-relaxed"
            :class="zoneAlertBanner.level === 'danger' ? 'text-rose-50' : 'text-stone-600'"
          >
            {{ zoneAlertBanner.detail }}
          </p>
          <div v-if="zoneAlertBanner.level === 'danger'" class="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-rose-700 shadow-xs transition hover:bg-rose-50"
              @click="handleZoneAlertEscapeClick"
            >
              <EduIcon name="alt_route" class="text-[14px]" />
              <span>Cari Rute Keluar</span>
            </button>
          </div>
        </div>
        <button
          type="button"
          aria-label="Tutup notifikasi status lokasi"
          class="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition"
          :class="
            zoneAlertBanner.level === 'danger'
              ? 'text-rose-100 hover:bg-white/15 hover:text-white'
              : 'text-stone-400 hover:bg-stone-100 hover:text-zinc-800'
          "
          @click="dismissZoneAlertBanner"
        >
          <EduIcon name="close" class="text-[16px]" />
        </button>
      </div>
    </div>

    <!-- 2. TOP BAR: Tombol Panel Kiri + Status MAGMA (Popover) + Tombol Akun (di bawah floating navbar) -->
    <div
      class="pointer-events-none absolute inset-x-2.5 top-[78px] z-30 flex flex-nowrap items-center justify-between gap-1.5 md:inset-x-4 md:top-[92px] md:gap-2"
    >
      <button
        type="button"
        class="pointer-events-auto inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-100 bg-white/95 px-2.5 text-xs font-bold text-zinc-900 shadow-md backdrop-blur-md transition hover:bg-white sm:px-3.5"
        :class="{ 'md:opacity-0 md:pointer-events-none': isLeftOpen }"
        @click="isLeftOpen = true"
      >
        <EduIcon name="menu" class="text-[18px] text-[#D99600]" />
        <span class="hidden sm:inline">Panel Evakuasi</span>
        <span class="sm:hidden">Evakuasi</span>
      </button>

      <!-- Kanan Atas: Pill Status Data MAGMA + Tombol Akun / Peran -->
      <div class="pointer-events-auto relative flex min-w-0 items-center gap-1.5">
        <!-- Pill Status Kesegaran MAGMA -->
        <button
          type="button"
          class="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold shadow-md backdrop-blur-md transition sm:gap-1.5 sm:px-3"
          :class="
            magmaFreshness.isStale
              ? 'border-amber-300 bg-amber-50/95 text-amber-900 hover:bg-amber-100/90'
              : 'border-emerald-200 bg-white/95 text-slate-700 hover:bg-white'
          "
          @click="toggleMagmaPopover"
        >
          <EduIcon
            :name="magmaFreshness.isStale ? 'warning' : 'verified'"
            class="text-[15px]"
            :class="magmaFreshness.isStale ? 'text-amber-600' : 'text-emerald-600'"
          />
          <span v-if="magmaFreshness.isStale" class="font-bold text-amber-800">
            <span class="hidden sm:inline">Data tidak terkini</span>
            <span class="sm:hidden">Lama</span>
          </span>
          <template v-else>
            <span class="hidden sm:inline">MAGMA {{ magmaFreshness.updatedText }}</span>
            <span class="sm:hidden">MAGMA</span>
          </template>
        </button>

        <!-- Popover Info Cache MAGMA -->
        <div
          v-if="showMagmaPopover"
          class="absolute right-0 top-11 z-40 w-68 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-xl"
        >
          <div class="flex items-start justify-between gap-2">
            <p class="font-extrabold text-slate-900">Status Data MAGMA</p>
            <button
              type="button"
              class="cursor-pointer text-slate-400 hover:text-slate-700"
              @click="showMagmaPopover = false"
            >
              <EduIcon name="close" class="text-[16px]" />
            </button>
          </div>
          <p class="mt-1.5 text-[11px] leading-relaxed text-slate-600">
            Sinkronisasi terakhir:
            <strong class="text-slate-800">{{ magmaFreshness.updatedText }}</strong
            ><br />
            Sumber: {{ magmaFreshness.source }}
          </p>
          <p
            class="mt-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
            :class="
              magmaFreshness.isStale
                ? 'bg-amber-50 text-amber-900'
                : 'bg-emerald-50 text-emerald-800'
            "
          >
            {{
              magmaFreshness.isStale
                ? 'Data melewati batas 6 jam (kedaluwarsa). Akan diperbarui otomatis saat online.'
                : 'Data masih berlaku (dalam masa simpan 6 jam) & siap dipakai tanpa sinyal.'
            }}
          </p>
        </div>

        <!-- Tombol Akun Interaktif (Masuk / Daftar atau Nama • Peran) -->
        <button
          type="button"
          class="inline-flex h-9 min-w-0 cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-2.5 text-xs font-bold text-slate-800 shadow-md backdrop-blur-md transition hover:border-emerald-300 hover:bg-white sm:gap-1.5 sm:px-3"
          @click="openAccountModal"
        >
          <EduIcon
            name="account_circle"
            class="shrink-0 text-[18px]"
            :class="evacStore.isAuthenticated ? 'text-emerald-700' : 'text-slate-500'"
          />
          <template v-if="!evacStore.isAuthenticated">
            <span class="hidden sm:inline">Masuk / Daftar</span>
            <span class="sm:hidden">Masuk</span>
          </template>
          <span v-else class="max-w-[78px] truncate sm:max-w-[140px]">
            {{ evacStore.currentUser.name
            }}<span class="hidden sm:inline">
              • {{ ROLE_META[evacStore.userRole]?.label || 'Warga' }}</span
            >
          </span>
        </button>
      </div>
    </div>

    <!-- Backdrop Mobile Drawer (mulai di bawah navbar 52px & di atas bottom-nav 56px) -->
    <div
      v-if="isLeftOpen"
      class="fixed inset-x-0 top-[52px] bottom-[56px] z-40 bg-slate-900/40 backdrop-blur-[1px] md:hidden"
      aria-hidden="true"
      @click="isLeftOpen = false"
    />

    <!-- 3. SIDEBAR KIRI (Desktop Floating | Mobile Slide-Over Drawer di bawah navbar & menyesuaikan tinggi isi) -->
    <aside
      aria-label="Panel Koordinasi Evakuasi"
      class="fixed top-[78px] bottom-auto left-0 z-45 flex max-h-[calc(100dvh-138px)] w-[82vw] max-w-[320px] flex-col overflow-hidden rounded-br-3xl border-r border-b border-zinc-100 bg-white shadow-2xl transition-all duration-300 md:absolute md:top-[92px] md:bottom-auto md:left-4 md:z-20 md:max-h-[calc(100%-6.75rem)] md:w-88 md:max-w-none md:rounded-3xl md:border md:border-zinc-100 md:bg-white/95 md:shadow-xl md:backdrop-blur-md xl:w-92"
      :class="
        isLeftOpen
          ? 'pointer-events-auto translate-x-0 opacity-100'
          : 'pointer-events-none -translate-x-full opacity-0'
      "
    >
      <!-- Header Ramah Warga -->
      <div class="border-b border-slate-200/80 px-4 pt-3.5 pb-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <EduIcon name="emergency_share" class="text-[21px] text-emerald-700" />
            <div>
              <h1 class="text-sm font-extrabold tracking-tight text-slate-900">
                Evakuasi &amp; Posko
              </h1>
              <p class="text-[11px] text-slate-500">
                Koordinasi evakuasi warga &amp; relawan • Siap tanpa sinyal
              </p>
            </div>
          </div>
          <button
            type="button"
            class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Tutup panel kiri"
            @click="isLeftOpen = false"
          >
            <EduIcon name="close" class="text-[16px]" />
          </button>
        </div>

        <!-- INDIKATOR STATUS ZONA BAHAYA (Berdasarkan Lokasi Saya vs Radius Bahaya Aktif) -->
        <div class="mt-3">
          <!-- Dalam Zona Bahaya Aktif -->
          <div
            v-if="evacStore.userHazardStatus.inDangerZone"
            class="rounded-2xl border border-rose-300 bg-gradient-to-r from-rose-50 to-orange-50 p-3 text-xs space-y-2 shadow-xs"
          >
            <div class="flex items-start gap-2">
              <span
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white"
              >
                <EduIcon name="warning" :filled="true" class="text-[17px]" />
              </span>
              <div class="min-w-0">
                <p class="font-extrabold text-rose-900 leading-tight">
                  Anda Berada dalam Zona Bahaya
                </p>
                <p class="mt-0.5 text-[11px] text-rose-800">
                  <strong>{{ evacStore.userHazardStatus.activeHazard?.name }}</strong> • ±{{
                    evacStore.userHazardStatus.activeHazard?.distKm
                  }}
                  km dari Lokasi Saya (radius KRB
                  {{ evacStore.userHazardStatus.activeHazard?.krbRadiusKm }} km)
                </p>
              </div>
            </div>
            <button
              type="button"
              class="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-700"
              @click="handleFindEscapeRoute"
            >
              <EduIcon name="directions_run" class="text-[16px]" />
              <span>Cari Rute Keluar</span>
            </button>
          </div>

          <!-- Di Luar Radius Bahaya Aktif -->
          <div
            v-else-if="evacStore.userHazardStatus.hasLocation"
            class="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs"
          >
            <div class="flex min-w-0 items-center gap-2">
              <EduIcon
                name="verified_user"
                :filled="true"
                class="shrink-0 text-[18px] text-emerald-700"
              />
              <div class="min-w-0">
                <p class="font-extrabold text-emerald-900 leading-tight">
                  Di Luar Radius Bahaya Aktif
                </p>
                <p
                  v-if="evacStore.userHazardStatus.nearestVolcano"
                  class="mt-0.5 text-[10.5px] font-semibold text-emerald-800"
                >
                  {{ evacStore.userHazardStatus.nearestVolcano.name }} • ±{{
                    evacStore.userHazardStatus.nearestVolcano.distKm
                  }}
                  km dari Lokasi Saya
                </p>
              </div>
            </div>
            <button
              type="button"
              class="shrink-0 cursor-pointer rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[10px] font-bold text-emerald-800 transition hover:bg-emerald-100"
              title="Hitung rute menuju titik aman terdekat di luar radius bahaya"
              @click="handleFindEscapeRoute"
            >
              Rute Keluar
            </button>
          </div>

          <!-- Belum Ada Izin / Sinyal GPS -->
          <div
            v-else
            class="flex items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs"
          >
            <div class="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-sky-900">
              <EduIcon name="my_location" class="shrink-0 text-[16px] text-sky-700" />
              <span class="truncate">Aktifkan GPS untuk cek status zona bahaya Anda.</span>
            </div>
            <button
              type="button"
              :disabled="isDetectingGps"
              class="shrink-0 cursor-pointer rounded-lg bg-sky-600 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-sky-700 disabled:opacity-60"
              @click="handleUseMyGpsLocation"
            >
              {{ isDetectingGps ? 'Mencari...' : 'Cek GPS' }}
            </button>
          </div>
        </div>

        <!-- PINNED EMERGENCY ACTION CARD (Selalu Terlihat di Puncak Sidebar — Zero-Hunting UX) -->
        <div class="mt-2.5">
          <!-- State A: Belum Login -->
          <div
            v-if="!evacStore.isAuthenticated"
            class="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs"
          >
            <p class="text-[11px] leading-relaxed text-slate-600">
              Masuk akun agar lokasi darurat Anda dapat dipantau oleh relawan &amp; keluarga.
            </p>
            <button
              type="button"
              class="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
              @click="showAccountModal = true"
            >
              <EduIcon name="login" class="text-[16px]" />
              <span>Masuk / Daftar untuk Bagikan Lokasi</span>
            </button>
          </div>

          <!-- State B: Siaran Lokasi Darurat Sedang Aktif (Refresh tiap 15 dtk) -->
          <div
            v-else-if="evacStore.activeShare"
            class="rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-xs space-y-2"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="inline-flex items-center gap-1.5 font-extrabold text-rose-800">
                <span class="relative flex h-2.5 w-2.5">
                  <span
                    class="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75"
                  />
                  <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-600" />
                </span>
                <span>Lokasi Darurat Aktif • Tiap 15 dtk</span>
              </span>
              <span
                class="rounded-full px-2 py-0.5 text-[10px] font-bold"
                :class="
                  evacStore.pendingOfflineSync
                    ? 'bg-amber-200 text-amber-900'
                    : 'bg-emerald-100 text-emerald-800'
                "
              >
                {{ evacStore.pendingOfflineSync ? 'Antrean Luring' : 'Terkirim' }}
              </span>
            </div>
            <p class="text-[11px] text-slate-700">
              Kondisi: <strong>{{ activeConditionLabel }}</strong> • Terhapus otomatis
              <strong>{{ remainingHoursLabel }}</strong>
            </p>
            <div class="flex gap-1.5">
              <button
                type="button"
                class="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-800"
                @click="handleMarkSafe"
              >
                <EduIcon name="check_circle" :filled="true" class="text-[17px]" />
                <span>Saya Sudah Aman</span>
              </button>
              <button
                type="button"
                class="inline-flex cursor-pointer items-center justify-center rounded-xl border border-rose-200 bg-white px-2.5 py-2 text-rose-700 transition hover:bg-rose-50"
                title="Fokus ke lokasi live Anda di peta"
                @click="handleFocusMyLocation"
              >
                <EduIcon name="my_location" class="text-[17px]" />
              </button>
            </div>
          </div>

          <!-- State C: Sudah Login & Belum Siaran -->
          <div
            v-else
            class="rounded-2xl border border-rose-200/80 bg-rose-50/50 p-3 text-xs space-y-2"
          >
            <p class="text-[11px] leading-relaxed text-slate-600">
              Lokasi Anda hanya dibagikan ke relawan terverifikasi &amp; keluarga privat, otomatis
              terhapus dalam 24 jam.
            </p>

            <button
              v-if="!showShareOptInForm"
              type="button"
              class="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-700"
              @click="showShareOptInForm = true"
            >
              <EduIcon name="share_location" class="text-[17px]" />
              <span>Bagikan Lokasi Darurat</span>
            </button>

            <!-- Form Konfirmasi Opt-In UU PDP Ringkas -->
            <div v-else class="space-y-2 pt-1">
              <div class="grid grid-cols-3 gap-1">
                <button
                  v-for="opt in STATUS_OPTIONS"
                  :key="opt.value"
                  type="button"
                  class="flex cursor-pointer flex-col items-center gap-0.5 rounded-lg border px-1.5 py-1.5 text-center text-[10px] font-bold transition"
                  :class="
                    selectedCondition === opt.value
                      ? 'border-rose-400 bg-white text-rose-800 shadow-2xs'
                      : 'border-slate-200 bg-white/80 text-slate-600'
                  "
                  @click="selectedCondition = opt.value"
                >
                  <EduIcon :name="opt.icon" class="text-[15px]" />
                  <span class="truncate w-full">{{ opt.label }}</span>
                </button>
              </div>
              <input
                v-model="conditionNote"
                type="text"
                maxlength="140"
                placeholder="Catatan singkat (maks. 140 karakter, mis. 3 orang)"
                class="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] focus:border-rose-400 focus:outline-none"
              />
              <select
                v-model="selectedZoneKey"
                class="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-700 focus:border-rose-400 focus:outline-none"
              >
                <option v-for="z in ZONE_PRESETS" :key="z.key" :value="z.key">
                  Zona: {{ z.label }}
                </option>
              </select>
              <label
                class="flex cursor-pointer items-start gap-2 rounded-lg bg-white p-2 text-[10px] text-slate-700 border border-slate-200"
              >
                <input v-model="pdpConsent" type="checkbox" class="mt-0.5 accent-emerald-700" />
                <span
                  >Saya setuju membagikan lokasi GPS darurat (maks. 24 jam, tanpa riwayat).</span
                >
              </label>
              <div class="flex gap-1.5">
                <button
                  type="button"
                  :disabled="isLocating"
                  class="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-rose-600 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
                  @click="handleShareEmergencyLocation"
                >
                  <EduIcon name="share_location" class="text-[15px]" />
                  <span>{{ isLocating ? 'Mengambil GPS...' : 'Kirim Lokasi' }}</span>
                </button>
                <button
                  type="button"
                  class="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  @click="showShareOptInForm = false"
                >
                  Batal
                </button>
              </div>
            </div>

            <p
              v-if="shareFeedback.text"
              class="rounded-lg px-2 py-1 text-[11px] font-semibold"
              :class="
                shareFeedback.type === 'error'
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-emerald-50 text-emerald-800'
              "
            >
              {{ shareFeedback.text }}
            </p>
          </div>
        </div>

        <!-- 2 TAB JELAS: Titik Kumpul & Siaga Luring & Kontak -->
        <div class="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'points'"
            class="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition"
            :class="
              activeTab === 'points' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
            "
            @click="activeTab = 'points'"
          >
            <EduIcon name="location_on" class="text-[16px]" />
            <span>Titik Kumpul</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'offline'"
            class="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition"
            :class="activeTab === 'offline' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600'"
            @click="activeTab = 'offline'"
          >
            <EduIcon name="offline_pin" class="text-[16px]" />
            <span>Siaga &amp; Kontak</span>
          </button>
        </div>
      </div>

      <!-- Konten Scrollable Sidebar Kiri -->
      <div
        class="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] text-xs md:pb-3.5"
      >
        <!-- ==================== TAB 1: TITIK KUMPUL TERDEKAT ==================== -->
        <template v-if="activeTab === 'points'">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold text-slate-500">
              {{ showAllPoints ? 'Semua Titik' : 'Titik Terdekat' }} ({{
                displayedAssemblyPoints.length
              }})
            </span>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                :disabled="isDetectingGps"
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-bold transition disabled:opacity-60"
                :class="
                  evacStore.userCoordsSource === 'gps'
                    ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                "
                title="Gunakan lokasi GPS perangkat sebagai Lokasi Saya"
                @click="handleUseMyGpsLocation"
              >
                <EduIcon
                  name="my_location"
                  class="text-[14px]"
                  :class="isDetectingGps ? 'animate-spin text-sky-600' : 'text-sky-600'"
                />
                <span>{{ isDetectingGps ? 'Mencari GPS...' : 'Gunakan Lokasi GPS Saya' }}</span>
              </button>
              <button
                v-if="evacStore.canManageAssemblyPoints"
                type="button"
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10.5px] font-bold text-emerald-800 hover:bg-emerald-100"
                @click="showVolunteerForm = !showVolunteerForm"
              >
                <EduIcon name="add_location_alt" class="text-[14px]" />
                <span>{{ showVolunteerForm ? 'Tutup' : 'Relawan' }}</span>
              </button>
            </div>
          </div>

          <p
            v-if="gpsNotice"
            class="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-sky-800"
          >
            {{ gpsNotice }}
          </p>

          <!-- Filter Sumber Titik: Semua / Terverifikasi Relawan / Estimasi MAGMA -->
          <div class="flex flex-wrap gap-1">
            <button
              v-for="opt in SOURCE_FILTER_OPTIONS"
              :key="opt.key"
              type="button"
              class="cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-bold transition"
              :class="
                sourceFilter === opt.key
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              "
              @click="sourceFilter = opt.key"
            >
              {{ opt.label }}
            </button>
          </div>

          <!-- Form Relawan Ringkas (muncul hanya saat tombol Mode Relawan diklik) -->
          <form
            v-if="showVolunteerForm && evacStore.canManageAssemblyPoints"
            class="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3"
            @submit.prevent="handlePublishAssemblyPoint"
          >
            <p class="font-extrabold text-emerald-900">Tambah Titik Kumpul Relawan</p>
            <input
              v-model="newPointName"
              type="text"
              required
              placeholder="Nama titik kumpul (mis. Posko Balai Desa)"
              class="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
            />
            <div class="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                class="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                @click="handleUseMyGpsForPoint"
              >
                <EduIcon name="my_location" class="text-[14px]" />
                <span>Lokasi Saya</span>
              </button>
              <button
                type="button"
                class="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition"
                :class="
                  isPickMode
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                "
                @click="isPickMode = !isPickMode"
              >
                <EduIcon name="touch_app" class="text-[14px]" />
                <span>Pilih di Peta</span>
              </button>
            </div>
            <p class="font-mono text-[10px] text-slate-500">
              Koordinat: {{ newPointCoords.lat }}, {{ newPointCoords.lng }}
            </p>
            <select
              v-model="newPointCapacity"
              class="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
            >
              <option value="available">Kapasitas: Tersedia</option>
              <option value="limited">Kapasitas: Terbatas</option>
              <option value="full">Kapasitas: Penuh</option>
            </select>
            <textarea
              v-model="newPointNote"
              rows="2"
              placeholder="Catatan akses jalan / fasilitas..."
              class="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              class="w-full cursor-pointer rounded-xl bg-emerald-700 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              Publikasikan Titik Kumpul
            </button>
            <p
              v-if="pointFeedback.text"
              class="text-[11px] font-semibold"
              :class="pointFeedback.type === 'error' ? 'text-rose-600' : 'text-emerald-700'"
            >
              {{ pointFeedback.text }}
            </p>
          </form>

          <!-- Daftar Posko Relevan (<= 50 km) + Tombol Lihat Semua (View All) -->
          <div class="space-y-2">
            <div
              v-if="displayedAssemblyPoints.length === 0"
              class="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center text-[11px] text-slate-600 space-y-1.5"
            >
              <p class="font-bold text-slate-800">
                {{
                  referenceOrigin
                    ? `Belum ada titik kumpul dalam radius ${NEARBY_RADIUS_KM} km dari Lokasi Saya.`
                    : 'Menunggu Lokasi Saya (GPS) untuk menampilkan titik evakuasi terdekat.'
                }}
              </p>
              <p class="text-[10.5px] text-slate-500">
                Anda tetap dapat melihat seluruh titik posko/estimasi nasional melalui tombol di
                bawah.
              </p>
            </div>

            <button
              v-for="pt in displayedAssemblyPoints"
              :key="pt.id"
              type="button"
              class="w-full cursor-pointer rounded-xl border p-3 text-left transition"
              :class="
                evacStore.selectedPointId === pt.id
                  ? 'border-emerald-400 bg-emerald-50/75 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              "
              @click="handleSelectPoint(pt.id)"
            >
              <div class="flex items-start justify-between gap-2">
                <p class="font-bold text-slate-900 leading-snug">{{ pt.name }}</p>
                <span
                  class="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                  :class="CAPACITY_BADGE[pt.capacityStatus]?.cls"
                >
                  {{ CAPACITY_BADGE[pt.capacityStatus]?.label || 'Tersedia' }}
                </span>
              </div>
              <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                <span
                  v-if="pt.distKm !== null"
                  class="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 font-bold text-slate-700"
                >
                  <EduIcon name="near_me" class="text-[12px] text-emerald-700" />
                  {{ pt.distKm }} km
                </span>
                <span
                  class="inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-bold"
                  :class="SOURCE_BADGE[pt.sourceType]?.cls"
                >
                  <EduIcon
                    :name="SOURCE_BADGE[pt.sourceType]?.icon || 'verified'"
                    class="text-[11px]"
                  />
                  <span>{{ SOURCE_BADGE[pt.sourceType]?.label || 'Terverifikasi Relawan' }}</span>
                </span>
              </div>
            </button>

            <!-- Tombol Lihat Semua (View All) untuk titik jauh (> 50 km) / data seed -->
            <button
              v-if="hiddenPointsCount > 0 || showAllPoints"
              type="button"
              class="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-[11px] font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
              @click="showAllPoints = !showAllPoints"
            >
              <EduIcon :name="showAllPoints ? 'expand_less' : 'expand_more'" class="text-[16px]" />
              <span>
                {{
                  showAllPoints
                    ? 'Sembunyikan Titik Jauh (> 50 km)'
                    : `Lihat Semua (View All) • +${hiddenPointsCount} titik lainnya`
                }}
              </span>
            </button>
          </div>
        </template>

        <!-- ==================== TAB 2: SIAGA LURING & KONTAK ==================== -->
        <template v-else>
          <div
            class="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[11px] text-emerald-900"
          >
            <div class="flex items-center gap-1.5 font-bold">
              <EduIcon :name="isOnline ? 'offline_pin' : 'cloud_off'" class="text-[16px]" />
              <span>{{
                isOnline ? 'Tersimpan Luring & Siap Tanpa Sinyal' : 'Mode Luring Aktif'
              }}</span>
            </div>
            <p class="mt-1 text-emerald-800">
              Nomor darurat dan panduan keselamatan di bawah tetap bisa diakses kapan saja meski
              internet terputus.
            </p>
          </div>

          <!-- Panggilan Cepat Darurat -->
          <div>
            <h2 class="mb-2 text-[11px] font-extrabold tracking-wide text-slate-500 uppercase">
              Panggilan Cepat Darurat
            </h2>
            <div class="space-y-1.5">
              <a
                v-for="contact in evacStore.emergencyContacts"
                :key="contact.id"
                :href="`tel:${contact.number}`"
                class="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 transition hover:border-emerald-300 hover:bg-emerald-50/40"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <span
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600"
                  >
                    <EduIcon :name="contact.icon" class="text-[17px]" />
                  </span>
                  <div class="min-w-0">
                    <p class="truncate font-bold text-slate-900">{{ contact.name }}</p>
                    <p class="truncate text-[10px] text-slate-500">{{ contact.note }}</p>
                  </div>
                </div>
                <span
                  class="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white"
                >
                  <EduIcon name="call" class="text-[13px]" />
                  {{ contact.number }}
                </span>
              </a>
            </div>
          </div>

          <!-- Panduan Keselamatan 3 Langkah -->
          <div>
            <h2 class="mb-2 text-[11px] font-extrabold tracking-wide text-slate-500 uppercase">
              Panduan Keselamatan 3 Langkah
            </h2>
            <div class="space-y-2">
              <div
                v-for="guide in evacStore.offlineSafetyGuides"
                :key="guide.id"
                class="rounded-xl border border-slate-200 bg-white p-3"
              >
                <p class="flex items-center gap-1.5 font-bold text-slate-900">
                  <EduIcon :name="guide.icon" class="text-[16px] text-emerald-700" />
                  <span>{{ guide.title }}</span>
                </p>
                <ul class="mt-1.5 space-y-1 text-[11px] leading-relaxed text-slate-600">
                  <li v-for="(step, idx) in guide.steps" :key="idx">
                    <strong class="text-slate-800">{{ idx + 1 }}.</strong> {{ step }}
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </template>
      </div>
    </aside>

    <!-- 4. MOBILE THUMB-REACH FLOATING ACTION BAR (< md, rapi di atas bottom sheet / mini-bar) -->
    <div
      class="pointer-events-none fixed inset-x-3 z-35 flex justify-center transition-all duration-300 md:hidden"
      :class="
        evacStore.selectedPoint
          ? isSheetCollapsed
            ? 'bottom-[124px]'
            : 'bottom-[calc(38dvh+68px)]'
          : 'bottom-[70px]'
      "
    >
      <button
        v-if="evacStore.activeShare"
        type="button"
        class="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-xl active:scale-95"
        @click="handleMarkSafe"
      >
        <EduIcon name="check_circle" :filled="true" class="text-[18px]" />
        <span>Saya Sudah Aman</span>
      </button>
      <button
        v-else
        type="button"
        class="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full bg-rose-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xl active:scale-95"
        @click="openShareFlow"
      >
        <EduIcon name="share_location" class="text-[18px]" />
        <span>Bagikan Lokasi Darurat</span>
      </button>
    </div>

    <!-- 5A. MOBILE COLLAPSED MINI-BAR RUTE (< md, menempel rapi di atas bottom nav 56px) -->
    <div
      v-if="evacStore.selectedPoint && isSheetCollapsed"
      class="fixed inset-x-0 bottom-[56px] z-38 flex h-14 items-center justify-between gap-2 rounded-t-2xl border-t border-zinc-200/80 bg-white/95 px-4 shadow-lg backdrop-blur-md md:hidden"
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        @click="isSheetCollapsed = false"
      >
        <EduIcon name="alt_route" class="text-[19px] text-emerald-700" />
        <div class="min-w-0">
          <p class="truncate text-xs font-bold text-slate-900">
            {{ evacStore.selectedPoint.name }}
          </p>
          <p v-if="evacStore.activeRoute" class="text-[10px] text-slate-500">
            {{ evacStore.activeRoute.distanceKm }} km • ~{{ evacStore.activeRoute.durationMin }} mnt
          </p>
        </div>
      </button>
      <button
        type="button"
        class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-slate-100 text-slate-700"
        aria-label="Perluas detail rute"
        @click="isSheetCollapsed = false"
      >
        <EduIcon name="expand_less" class="text-[18px]" />
      </button>
    </div>

    <!-- 5B. KARTU RUTE KANAN / BOTTOM SHEET: JALUR TERCEPAT + GOOGLE MAPS -->
    <aside
      v-if="evacStore.selectedPoint"
      aria-label="Jalur Tercepat Menuju Titik Kumpul"
      class="fixed inset-x-0 bottom-[56px] z-38 flex max-h-[38dvh] flex-col overflow-hidden rounded-t-3xl border-t border-zinc-100 bg-white/95 shadow-2xl backdrop-blur-md transition-all duration-300 md:absolute md:inset-x-auto md:top-[142px] md:right-4 md:bottom-auto md:z-20 md:max-h-[calc(100%-9.75rem)] md:w-84 md:rounded-3xl md:border md:border-zinc-100 md:shadow-xl"
      :class="
        isSheetCollapsed
          ? 'pointer-events-none translate-y-full opacity-0 md:pointer-events-auto md:translate-y-0 md:opacity-100'
          : 'pointer-events-auto translate-y-0 opacity-100'
      "
    >
      <!-- Drag Handle Bar Mobile -->
      <button
        type="button"
        class="flex w-full shrink-0 cursor-pointer justify-center pt-1.5 pb-1 md:hidden"
        aria-label="Lipat panel jalur"
        @click="isSheetCollapsed = true"
      >
        <span class="h-1 w-10 rounded-full bg-slate-300" />
      </button>

      <div class="overflow-y-auto p-3.5 sm:p-4 text-xs space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1">
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                :class="CAPACITY_BADGE[evacStore.selectedPoint.capacityStatus]?.cls"
              >
                <EduIcon name="flag" class="text-[12px]" />
                <span>{{ CAPACITY_BADGE[evacStore.selectedPoint.capacityStatus]?.label }}</span>
              </span>
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                :class="
                  SOURCE_BADGE[evacStore.selectedPoint.sourceType || 'VOLUNTEER_VERIFIED']?.cls
                "
              >
                <EduIcon
                  :name="
                    SOURCE_BADGE[evacStore.selectedPoint.sourceType || 'VOLUNTEER_VERIFIED']
                      ?.icon || 'verified'
                  "
                  class="text-[12px]"
                />
                <span>{{
                  SOURCE_BADGE[evacStore.selectedPoint.sourceType || 'VOLUNTEER_VERIFIED']?.label
                }}</span>
              </span>
            </div>
            <h2 class="mt-1.5 text-sm font-extrabold text-slate-900 leading-snug">
              {{ evacStore.selectedPoint.name }}
            </h2>
          </div>
          <button
            type="button"
            class="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 md:hidden"
            aria-label="Lipat panel"
            @click="isSheetCollapsed = true"
          >
            <EduIcon name="expand_more" class="text-[20px]" />
          </button>
        </div>

        <!-- Catatan Akses Lapangan Relawan -->
        <div
          class="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600"
        >
          <p class="flex items-center gap-1 font-bold text-slate-700">
            <EduIcon name="info" class="text-[14px] text-sky-600" />
            <span>Catatan Akses Lapangan ({{ evacStore.selectedPoint.verifiedBy }})</span>
          </p>
          <p class="mt-1">{{ evacStore.selectedPoint.accessNote }}</p>
        </div>

        <!-- Metrik Jarak & Estimasi Waktu -->
        <div v-if="evacStore.activeRoute" class="grid grid-cols-2 gap-2">
          <div class="rounded-xl border border-slate-200 bg-white px-3 py-2">
            <p class="text-[10px] text-slate-500">Jarak Jalur</p>
            <p class="mt-0.5 text-base font-extrabold text-slate-900">
              {{ evacStore.activeRoute.distanceKm }} km
            </p>
          </div>
          <div class="rounded-xl border border-slate-200 bg-white px-3 py-2">
            <p class="text-[10px] text-slate-500">Estimasi Waktu</p>
            <p class="mt-0.5 text-base font-extrabold text-emerald-700">
              ~{{ evacStore.activeRoute.durationMin }} menit
            </p>
          </div>
        </div>

        <p v-if="evacStore.activeRoute" class="flex items-center gap-1 text-[11px] text-slate-500">
          <EduIcon
            :name="
              evacStore.activeRoute.mode === 'offline_estimate' ? 'cloud_off' : 'verified_user'
            "
            class="text-[14px] text-emerald-600"
          />
          <span>{{ evacStore.activeRoute.sourceLabel }}</span>
        </p>

        <!-- Tombol Primer: Buka Langsung di Google Maps + Hitung Ulang Rute -->
        <div class="flex items-center gap-2">
          <a
            :href="googleMapsNavUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FEBC2C] px-4 py-2.5 text-xs font-extrabold text-zinc-900 shadow-xs transition hover:brightness-95"
          >
            <EduIcon name="open_in_new" class="text-[16px]" />
            <span>Buka di Google Maps</span>
          </a>
          <button
            type="button"
            :disabled="isRouting"
            class="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-stone-200 bg-white text-zinc-700 transition hover:bg-stone-100"
            title="Hitung ulang rute"
            aria-label="Hitung ulang rute"
            @click="recalculateRoute(evacStore.selectedPoint)"
          >
            <EduIcon name="sync" class="text-[18px]" :class="{ 'animate-spin': isRouting }" />
          </button>
        </div>
      </div>
    </aside>

    <!-- 6. MODAL AUTENTIKASI (EMAIL/PASSWORD + GOOGLE) & PANTAU LOKASI LIVE -->
    <div
      v-if="showAccountModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Autentikasi Akun & Privasi Evakuasi"
      @click.self="showAccountModal = false"
    >
      <div
        class="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 text-xs shadow-2xl space-y-4"
      >
        <div class="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div class="flex items-center gap-2">
            <EduIcon name="account_circle" class="text-[22px] text-emerald-700" />
            <div>
              <h2 class="text-sm font-extrabold text-slate-900">
                {{ evacStore.isAuthenticated ? 'Akun & Koordinasi Live' : 'Masuk / Daftar Akun' }}
              </h2>
              <p class="text-[11px] text-slate-500">
                Firebase Authentication • Akses aman berbasis peran (UU PDP)
              </p>
            </div>
          </div>
          <button
            type="button"
            class="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            @click="showAccountModal = false"
          >
            <EduIcon name="close" class="text-[18px]" />
          </button>
        </div>

        <!-- Peringatan jika .env Firebase belum dikonfigurasi -->
        <div
          v-if="!evacStore.isFirebaseConfigured"
          class="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900"
        >
          <strong>Konfigurasi Firebase belum diisi:</strong> tambahkan
          <code class="font-mono">VITE_FIREBASE_API_KEY</code>,
          <code class="font-mono">VITE_FIREBASE_AUTH_DOMAIN</code>, dan
          <code class="font-mono">VITE_FIREBASE_PROJECT_ID</code> di file
          <code class="font-mono">.env</code> (lihat <code class="font-mono">.env.example</code>).
        </div>

        <!-- STATE 1: BELUM LOGIN (Masuk / Daftar Email & Password + Google Sign-In) -->
        <div v-if="!evacStore.isAuthenticated" class="space-y-3.5">
          <!-- Switcher Tab Masuk / Daftar -->
          <div class="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              class="cursor-pointer rounded-lg py-1.5 text-xs font-bold transition"
              :class="authTab === 'login' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'"
              @click="switchAuthTab('login')"
            >
              Masuk
            </button>
            <button
              type="button"
              class="cursor-pointer rounded-lg py-1.5 text-xs font-bold transition"
              :class="
                authTab === 'register' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
              "
              @click="switchAuthTab('register')"
            >
              Daftar Akun Baru
            </button>
          </div>

          <!-- Tombol Google Sign-In -->
          <button
            type="button"
            :disabled="evacStore.authLoading"
            class="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-800 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
            @click="handleGoogleAuth"
          >
            <svg class="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>{{ evacStore.authLoading ? 'Memproses...' : 'Lanjutkan dengan Google' }}</span>
          </button>

          <div class="relative flex items-center py-0.5">
            <div class="flex-grow border-t border-slate-200" />
            <span class="mx-2.5 text-[10px] font-semibold text-slate-400 uppercase"
              >atau pakai email</span
            >
            <div class="flex-grow border-t border-slate-200" />
          </div>

          <!-- Form Email & Password -->
          <form class="space-y-2.5" @submit.prevent="handleAuthSubmit">
            <div v-if="authTab === 'register'">
              <label class="mb-1 block text-[11px] font-bold text-slate-700"
                >Username / Nama Tampilan</label
              >
              <input
                v-model="authDisplayName"
                type="text"
                required
                minlength="2"
                maxlength="60"
                placeholder="Mis. Andi Pratama"
                class="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-[11px] font-bold text-slate-700">Email</label>
              <input
                v-model="authEmail"
                type="email"
                required
                autocomplete="email"
                placeholder="nama@email.com"
                class="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-[11px] font-bold text-slate-700">Kata Sandi</label>
              <input
                v-model="authPassword"
                type="password"
                required
                minlength="6"
                :autocomplete="authTab === 'register' ? 'new-password' : 'current-password'"
                placeholder="Minimal 6 karakter"
                class="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div v-if="authTab === 'register'">
              <label class="mb-1 block text-[11px] font-bold text-slate-700">Daftar Sebagai</label>
              <select
                v-model="authRegisterRole"
                class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              >
                <option value="citizen">Warga (Bagikan Lokasi Darurat &amp; Rute)</option>
                <option value="volunteer">Relawan (Pantau Lokasi Warga &amp; Tambah Posko)</option>
              </select>
            </div>

            <p
              v-if="authLocalError || evacStore.authError"
              class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700"
            >
              {{ authLocalError || evacStore.authError }}
            </p>

            <button
              type="submit"
              :disabled="evacStore.authLoading"
              class="w-full cursor-pointer rounded-xl bg-emerald-700 py-2.5 text-xs font-extrabold text-white transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {{
                evacStore.authLoading
                  ? 'Memproses...'
                  : authTab === 'register'
                    ? 'Daftar & Masuk'
                    : 'Masuk dengan Email'
              }}
            </button>
          </form>
        </div>

        <!-- STATE 2: SUDAH LOGIN (Profil + Pantau Lokasi Live + Tautan Keluarga) -->
        <div v-else class="space-y-4">
          <div
            class="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <p class="truncate text-xs font-extrabold text-slate-900">
                  {{ evacStore.currentUser?.displayName || evacStore.currentUser?.name }}
                </p>
                <span
                  class="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  :class="ROLE_META[evacStore.userRole]?.badge"
                >
                  {{ ROLE_META[evacStore.userRole]?.label || 'Warga' }}
                </span>
              </div>
              <p class="truncate text-[11px] text-slate-500">{{ evacStore.currentUser?.email }}</p>
            </div>
            <button
              type="button"
              :disabled="evacStore.authLoading"
              class="shrink-0 cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
              @click="handleSignOut"
            >
              Keluar
            </button>
          </div>

          <!-- Pantau Lokasi Live Terotorisasi di Peta Leaflet (GET /api/v1/locations) -->
          <div class="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                <EduIcon name="radar" class="text-[17px] text-rose-600" />
                <h3 class="font-extrabold text-slate-900">Pantau Lokasi Live di Peta</h3>
              </div>
              <span
                v-if="evacStore.authorizedPeerLocations.length"
                class="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800"
              >
                {{ evacStore.authorizedPeerLocations.length }} aktif
              </span>
            </div>

            <!-- Khusus Relawan / Petugas: scope=responders -->
            <div v-if="evacStore.canManageAssemblyPoints" class="flex gap-1.5">
              <button
                type="button"
                :disabled="evacStore.isLoadingPeerLocations"
                class="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2 text-[11px] font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
                @click="handleLoadRespondersLocations"
              >
                <EduIcon name="groups" class="text-[15px]" />
                <span>
                  {{
                    evacStore.isLoadingPeerLocations && evacStore.activePeerScope === 'responders'
                      ? 'Memuat...'
                      : 'Tampilkan Lokasi Warga (Relawan)'
                  }}
                </span>
              </button>
              <button
                v-if="evacStore.activePeerScope"
                type="button"
                class="cursor-pointer rounded-xl border border-slate-200 px-2.5 py-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                @click="handleClearPeerLocations"
              >
                Tutup
              </button>
            </div>

            <!-- Lingkar Keluarga Privat: scope=family&circleCode=... -->
            <div class="space-y-1.5">
              <label class="block text-[10px] font-bold text-slate-500 uppercase">
                Pantau Anggota Keluarga (Kode Lingkar)
              </label>
              <div class="flex gap-1.5">
                <input
                  v-model="familyCircleCodeInput"
                  type="text"
                  maxlength="16"
                  placeholder="Kode keluarga (6–16 karakter)"
                  class="flex-1 rounded-xl border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  :disabled="evacStore.isLoadingPeerLocations"
                  class="cursor-pointer rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-100 disabled:opacity-60"
                  @click="handleLoadFamilyLocations"
                >
                  Pantau
                </button>
              </div>
            </div>

            <p v-if="evacStore.peerLocationError" class="text-[11px] font-semibold text-rose-700">
              {{ evacStore.peerLocationError }}
            </p>
          </div>

          <!-- Tautan Privat Lingkar Keluarga -->
          <div class="border-t border-slate-100 pt-3 space-y-2">
            <div class="flex items-center gap-1.5">
              <EduIcon name="diversity_1" class="text-[17px] text-sky-700" />
              <h3 class="font-extrabold text-slate-900">Tautan Privat Keluarga (24 Jam)</h3>
            </div>
            <p class="text-[11px] text-slate-500">
              Bagikan tautan bertoken acak ini khusus ke keluarga inti agar mereka dapat memantau
              status aman Anda. Akses bisa dicabut kapan saja.
            </p>

            <button
              v-if="!evacStore.familyCircle"
              type="button"
              class="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100"
              @click="evacStore.generateFamilyLink()"
            >
              <EduIcon name="link" class="text-[16px]" />
              <span>Buat Tautan Privat Keluarga</span>
            </button>

            <div v-else class="space-y-2">
              <p
                class="truncate rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-[10px] text-slate-700"
              >
                {{ evacStore.familyLinkUrl }}
              </p>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  class="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  @click="handleCopyFamilyLink"
                >
                  <EduIcon name="content_copy" class="text-[14px]" />
                  <span>{{ familyCopied ? 'Tersalin!' : 'Salin Tautan' }}</span>
                </button>
                <button
                  type="button"
                  class="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                  @click="evacStore.revokeFamilyLink()"
                >
                  <EduIcon name="link_off" class="text-[14px]" />
                  <span>Cabut Tautan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
