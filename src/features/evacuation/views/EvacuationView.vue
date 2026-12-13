<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import EduIcon from '@/features/education/components/EduIcon.vue'
import EvacuationMap from '../components/EvacuationMap.vue'
import { useEvacuationStore } from '../store/useEvacuationStore'
import { computeFastestRoute, haversineKm } from '../utils/evacuationSecurity'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'

const STATUS_OPTIONS = [
  { value: 'need_evacuation', label: 'Butuh Evakuasi', icon: 'directions_run' },
  { value: 'need_medical', label: 'Butuh Medis', icon: 'medical_services' },
  { value: 'trapped', label: 'Terjebak / Terisolir', icon: 'crisis_alert' },
  { value: 'heading_to_point', label: 'Menuju Posko', icon: 'flag' },
]

const ROLE_META = {
  visitor: { label: 'Warga', badge: 'bg-slate-100 text-slate-700' },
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
const isCompact = () => typeof window !== 'undefined' && window.innerWidth < 768
const isLeftOpen = ref(!isCompact())
const isSheetCollapsed = ref(false)
const activeTab = ref('points') // 'points' | 'offline'

// Modal Akun & Tautan Privat Keluarga + Popover Status MAGMA
const showAccountModal = ref(false)
const showMagmaPopover = ref(false)
const authNameInput = ref(evacStore.currentUser?.name || '')
const authRoleInput = ref(evacStore.userRole || 'visitor')
const familyCopied = ref(false)

// State opt-in UU PDP lokasi darurat (di Pinned Card)
const showShareOptInForm = ref(false)
const pdpConsent = ref(false)
const selectedCondition = ref('need_evacuation')
const conditionNote = ref('')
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
const magmaFreshness = ref(evacStore.getMagmaCacheFreshness())
const nowTick = ref(Date.now())
let liveRefreshTimer = null
let clockTickTimer = null

const referenceOrigin = computed(
  () => evacStore.userCoords || { lat: -7.6385, lng: 110.436 },
)

/**
 * Daftar Titik Kumpul diurutkan otomatis dari jarak terdekat ke pengguna.
 */
const sortedAssemblyPoints = computed(() => {
  const origin = referenceOrigin.value
  return [...evacStore.assemblyPoints]
    .map((pt) => ({
      ...pt,
      distKm: Number(haversineKm(origin.lat, origin.lng, pt.lat, pt.lng).toFixed(1)),
    }))
    .sort((a, b) => a.distKm - b.distKm)
})

const activeConditionLabel = computed(() => {
  const s = evacStore.activeShare?.status
  return STATUS_OPTIONS.find((o) => o.value === s)?.label || 'Butuh Evakuasi'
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
      resolve({ lat: -7.6385, lng: 110.436, accuracy: 120, isFallback: true })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy || 35,
          isFallback: false,
        }),
      () => resolve({ lat: -7.6385, lng: 110.436, accuracy: 150, isFallback: true }),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 },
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
    evacStore.refreshActiveSharePosition(gps, { isOnline: isOnline.value })
  }, 15000)
}

function stopLiveRefreshInterval() {
  if (liveRefreshTimer) {
    window.clearInterval(liveRefreshTimer)
    liveRefreshTimer = null
  }
}

function handleSignInSubmit() {
  evacStore.signInAccount({
    name: authNameInput.value || 'Warga Siaga',
    role: authRoleInput.value,
  })
  showAccountModal.value = false
}

function handleSignOut() {
  stopLiveRefreshInterval()
  evacStore.signOutAccount()
  showVolunteerForm.value = false
  showAccountModal.value = false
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
    const res = evacStore.shareEmergencyLocation(
      {
        lat: gps.lat,
        lng: gps.lng,
        accuracy: gps.accuracy,
        status: selectedCondition.value,
        label: conditionNote.value,
      },
      { isOnline: isOnline.value },
    )

    if (!res.ok) {
      shareFeedback.value = { type: 'error', text: res.error }
      return
    }

    showShareOptInForm.value = false
    startLiveRefreshInterval()

    const condLabel =
      STATUS_OPTIONS.find((o) => o.value === selectedCondition.value)?.label || 'Darurat'
    if (isOnline.value) {
      shareFeedback.value = {
        type: 'success',
        text: `Lokasi aktif (${condLabel}). Diperbarui tiap 15 detik dan otomatis terhapus dalam 24 jam.`,
      }
      sendBrowserNotification(
        'Lokasi Darurat Aktif — GEOPULSE',
        `Status: ${condLabel}. Tekan "Saya Sudah Aman" kapan saja untuk menghentikan siaran.`,
      )
    } else {
      shareFeedback.value = {
        type: 'warn',
        text: 'Mode Luring: lokasi masuk antrean aman dan otomatis terkirim saat sinyal kembali.',
      }
    }

    if (evacStore.selectedPoint) {
      await recalculateRoute(evacStore.selectedPoint)
    }
  } finally {
    isLocating.value = false
  }
}

function handleMarkSafe() {
  stopLiveRefreshInterval()
  evacStore.markSafeAndStopSharing()
  shareFeedback.value = {
    type: 'success',
    text: 'Siaran lokasi dihentikan & data lokasi aktif Anda telah dihapus.',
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

function handlePublishAssemblyPoint() {
  const res = evacStore.publishAssemblyPoint({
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
    text: `Titik kumpul "${res.data.name}" ditambahkan ke peta.`,
  }
  recalculateRoute(res.data)
}

async function recalculateRoute(point) {
  if (!point) return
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
  if (isCompact()) {
    isLeftOpen.value = false
    isSheetCollapsed.value = true
  }
}

watch(isOnline, (online) => {
  if (online && evacStore.pendingOfflineSync) {
    const flushed = evacStore.flushOfflineShareQueue()
    if (flushed) {
      shareFeedback.value = {
        type: 'success',
        text: 'Koneksi kembali: lokasi darurat dari antrean luring berhasil dikirim.',
      }
    }
  }
})

onMounted(async () => {
  magmaFreshness.value = evacStore.getMagmaCacheFreshness()
  if (evacStore.activeShare) {
    startLiveRefreshInterval()
  }
  clockTickTimer = window.setInterval(() => {
    nowTick.value = Date.now()
    magmaFreshness.value = evacStore.getMagmaCacheFreshness()
  }, 30000)

  if (evacStore.selectedPoint) {
    await recalculateRoute(evacStore.selectedPoint)
  }
})

onUnmounted(() => {
  stopLiveRefreshInterval()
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
      :assembly-points="evacStore.assemblyPoints"
      :public-zones="evacStore.publicZoneAggregates"
      :selected-point-id="evacStore.selectedPointId"
      :user-coords="evacStore.userCoords"
      :active-route="evacStore.activeRoute"
      :pick-mode="isPickMode"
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

    <!-- 2. TOP BAR: Tombol Panel Kiri + Status MAGMA (Popover) + Tombol Akun -->
    <div
      class="pointer-events-none absolute inset-x-3 top-3 z-30 flex flex-wrap items-center justify-between gap-2 md:inset-x-4"
    >
      <button
        type="button"
        class="pointer-events-auto inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 text-xs font-bold text-slate-900 shadow-lg backdrop-blur-md transition hover:bg-white"
        :class="{ 'md:opacity-0 md:pointer-events-none': isLeftOpen }"
        @click="isLeftOpen = true"
      >
        <EduIcon name="menu" class="text-[18px] text-emerald-700" />
        <span>Panel Evakuasi</span>
      </button>

      <!-- Kanan Atas: Pill Status Data MAGMA + Tombol Akun / Peran -->
      <div class="pointer-events-auto relative flex items-center gap-1.5">
        <!-- Pill Status Kesegaran MAGMA -->
        <button
          type="button"
          class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold shadow-md backdrop-blur-md transition"
          :class="
            magmaFreshness.isStale
              ? 'border-amber-300 bg-amber-50/95 text-amber-900 hover:bg-amber-100/90'
              : 'border-emerald-200 bg-white/95 text-slate-700 hover:bg-white'
          "
          @click="showMagmaPopover = !showMagmaPopover"
        >
          <EduIcon
            :name="magmaFreshness.isStale ? 'warning' : 'verified'"
            class="text-[15px]"
            :class="magmaFreshness.isStale ? 'text-amber-600' : 'text-emerald-600'"
          />
          <span v-if="magmaFreshness.isStale" class="font-bold text-amber-800">
            Data tidak terkini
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
            Sinkronisasi terakhir: <strong class="text-slate-800">{{ magmaFreshness.updatedText }}</strong><br />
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
          class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 text-xs font-bold text-slate-800 shadow-md backdrop-blur-md transition hover:border-emerald-300 hover:bg-white"
          @click="showAccountModal = true"
        >
          <EduIcon
            name="account_circle"
            class="text-[18px]"
            :class="evacStore.isAuthenticated ? 'text-emerald-700' : 'text-slate-500'"
          />
          <span v-if="!evacStore.isAuthenticated">Masuk / Daftar</span>
          <span v-else class="max-w-[140px] truncate">
            {{ evacStore.currentUser.name }} • {{ ROLE_META[evacStore.userRole]?.label || 'Warga' }}
          </span>
        </button>
      </div>
    </div>

    <!-- Backdrop Mobile Drawer -->
    <div
      v-if="isLeftOpen"
      class="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] md:hidden"
      aria-hidden="true"
      @click="isLeftOpen = false"
    />

    <!-- 3. SIDEBAR KIRI (Desktop Floating | Mobile Slide-Over Drawer) -->
    <aside
      aria-label="Panel Koordinasi Evakuasi"
      class="fixed inset-y-0 left-0 z-50 flex w-[88vw] max-w-sm flex-col overflow-hidden bg-white shadow-2xl transition-all duration-300 md:absolute md:top-4 md:bottom-4 md:left-4 md:z-20 md:w-88 md:max-w-none md:rounded-2xl md:border md:border-slate-200/90 md:bg-white/95 md:shadow-xl md:backdrop-blur-md xl:w-92"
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
              <h1 class="text-sm font-extrabold tracking-tight text-slate-900">Evakuasi &amp; Posko</h1>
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

        <!-- PINNED EMERGENCY ACTION CARD (Selalu Terlihat di Puncak Sidebar — Zero-Hunting UX) -->
        <div class="mt-3">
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
                  <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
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
            <button
              type="button"
              class="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-800"
              @click="handleMarkSafe"
            >
              <EduIcon name="check_circle" :filled="true" class="text-[17px]" />
              <span>Saya Sudah Aman</span>
            </button>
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
              <div class="grid grid-cols-2 gap-1.5">
                <button
                  v-for="opt in STATUS_OPTIONS"
                  :key="opt.value"
                  type="button"
                  class="flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition"
                  :class="
                    selectedCondition === opt.value
                      ? 'border-rose-400 bg-white text-rose-800 shadow-2xs'
                      : 'border-slate-200 bg-white/80 text-slate-600'
                  "
                  @click="selectedCondition = opt.value"
                >
                  <EduIcon :name="opt.icon" class="text-[14px]" />
                  <span class="truncate">{{ opt.label }}</span>
                </button>
              </div>
              <input
                v-model="conditionNote"
                type="text"
                maxlength="100"
                placeholder="Catatan singkat (opsional, mis. 3 orang)"
                class="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] focus:border-rose-400 focus:outline-none"
              />
              <label class="flex cursor-pointer items-start gap-2 rounded-lg bg-white p-2 text-[10px] text-slate-700 border border-slate-200">
                <input v-model="pdpConsent" type="checkbox" class="mt-0.5 accent-emerald-700" />
                <span>Saya setuju membagikan lokasi GPS darurat (maks. 24 jam, tanpa riwayat).</span>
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
              :class="shareFeedback.type === 'error' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-800'"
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
            :class="activeTab === 'points' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'"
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
      <div class="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
        <!-- ==================== TAB 1: TITIK KUMPUL TERDEKAT ==================== -->
        <template v-if="activeTab === 'points'">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold text-slate-500">
              Posko Terdekat ({{ sortedAssemblyPoints.length }})
            </span>
            <button
              v-if="evacStore.canManageAssemblyPoints"
              type="button"
              class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
              @click="showVolunteerForm = !showVolunteerForm"
            >
              <EduIcon name="add_location_alt" class="text-[14px]" />
              <span>{{ showVolunteerForm ? 'Tutup Form' : 'Mode Relawan' }}</span>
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

          <!-- Daftar Posko Diurutkan dari Terdekat -->
          <div class="space-y-2">
            <button
              v-for="pt in sortedAssemblyPoints"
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
              <div class="mt-1.5 flex items-center gap-2 text-[11px]">
                <span class="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 font-bold text-slate-700">
                  <EduIcon name="near_me" class="text-[12px] text-emerald-700" />
                  {{ pt.distKm }} km
                </span>
                <span class="truncate text-slate-500">{{ pt.verifiedBy }}</span>
              </div>
            </button>
          </div>
        </template>

        <!-- ==================== TAB 2: SIAGA LURING & KONTAK ==================== -->
        <template v-else>
          <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[11px] text-emerald-900">
            <div class="flex items-center gap-1.5 font-bold">
              <EduIcon :name="isOnline ? 'offline_pin' : 'cloud_off'" class="text-[16px]" />
              <span>{{ isOnline ? 'Tersimpan Luring & Siap Tanpa Sinyal' : 'Mode Luring Aktif' }}</span>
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
                  <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                    <EduIcon :name="contact.icon" class="text-[17px]" />
                  </span>
                  <div class="min-w-0">
                    <p class="truncate font-bold text-slate-900">{{ contact.name }}</p>
                    <p class="truncate text-[10px] text-slate-500">{{ contact.note }}</p>
                  </div>
                </div>
                <span class="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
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

    <!-- 4. MOBILE THUMB-REACH FLOATING ACTION BAR (< md, di atas bottom sheet / mini-bar) -->
    <div
      class="pointer-events-none fixed inset-x-3 z-35 flex justify-center transition-all duration-300 md:hidden"
      :class="
        evacStore.selectedPoint
          ? isSheetCollapsed
            ? 'bottom-19'
            : 'bottom-[44dvh]'
          : 'bottom-4'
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

    <!-- 5A. MOBILE COLLAPSED MINI-BAR RUTE (< md) -->
    <div
      v-if="evacStore.selectedPoint && isSheetCollapsed"
      class="fixed inset-x-3 bottom-3 z-40 flex h-14 items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-3.5 shadow-xl backdrop-blur-md md:hidden"
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        @click="isSheetCollapsed = false"
      >
        <EduIcon name="alt_route" class="text-[19px] text-emerald-700" />
        <div class="min-w-0">
          <p class="truncate text-xs font-bold text-slate-900">{{ evacStore.selectedPoint.name }}</p>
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
      class="fixed inset-x-0 bottom-0 z-40 flex max-h-[42dvh] flex-col overflow-hidden rounded-t-2xl border-t border-slate-200 bg-white/95 shadow-2xl backdrop-blur-md transition-all duration-300 md:absolute md:inset-x-auto md:top-16 md:right-4 md:bottom-auto md:z-20 md:max-h-[calc(100%-5rem)] md:w-84 md:rounded-2xl md:border md:border-slate-200/90 md:shadow-xl"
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
            <span
              class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
              :class="CAPACITY_BADGE[evacStore.selectedPoint.capacityStatus]?.cls"
            >
              <EduIcon name="flag" class="text-[12px]" />
              <span>Titik Kumpul • {{ CAPACITY_BADGE[evacStore.selectedPoint.capacityStatus]?.label }}</span>
            </span>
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
        <div class="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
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
            :name="evacStore.activeRoute.mode === 'offline_estimate' ? 'cloud_off' : 'verified_user'"
            class="text-[14px] text-emerald-600"
          />
          <span>{{ evacStore.activeRoute.sourceLabel }}</span>
        </p>

        <!-- Tombol Primer Navigasi + Refresh Tooltip -->
        <div class="space-y-2">
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition"
              :class="
                evacStore.isNavigating
                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
              "
              @click="handleToggleNavigation"
            >
              <EduIcon :name="evacStore.isNavigating ? 'navigation' : 'directions'" class="text-[17px]" />
              <span>{{ evacStore.isNavigating ? 'Navigasi Aktif' : 'Mulai Navigasi Jalur' }}</span>
            </button>
            <button
              type="button"
              :disabled="isRouting"
              class="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100"
              title="Hitung ulang rute"
              aria-label="Hitung ulang rute"
              @click="recalculateRoute(evacStore.selectedPoint)"
            >
              <EduIcon name="sync" class="text-[18px]" :class="{ 'animate-spin': isRouting }" />
            </button>
          </div>

          <!-- Tombol Sekunder: Buka di Google Maps (Turn-by-Turn HP) -->
          <a
            :href="googleMapsNavUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            <EduIcon name="open_in_new" class="text-[15px] text-sky-600" />
            <span>Buka di Google Maps</span>
          </a>
        </div>
      </div>
    </aside>

    <!-- 6. MODAL MANAJEMEN AKUN, PERAN & TAUTAN PRIVAT KELUARGA -->
    <div
      v-if="showAccountModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Manajemen Akun & Privasi Keluarga"
      @click.self="showAccountModal = false"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-5 text-xs shadow-2xl space-y-4">
        <div class="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div class="flex items-center gap-2">
            <EduIcon name="account_circle" class="text-[22px] text-emerald-700" />
            <div>
              <h2 class="text-sm font-extrabold text-slate-900">
                {{ evacStore.isAuthenticated ? 'Akun & Privasi Evakuasi' : 'Masuk / Daftar Akun' }}
              </h2>
              <p class="text-[11px] text-slate-500">
                Akses aman berbasis peran untuk warga, keluarga, &amp; relawan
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

        <!-- Form Login / Ubah Peran -->
        <form class="space-y-3" @submit.prevent="handleSignInSubmit">
          <div>
            <label class="mb-1 block text-[11px] font-bold text-slate-700">Nama Lengkap</label>
            <input
              v-model="authNameInput"
              type="text"
              required
              placeholder="Masukkan nama Anda"
              class="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label class="mb-1 block text-[11px] font-bold text-slate-700">Peran Akses</label>
            <select
              v-model="authRoleInput"
              class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
            >
              <option value="visitor">Warga (Bagikan Lokasi Darurat)</option>
              <option value="family">Anggota Keluarga Privat</option>
              <option value="volunteer">Relawan Terverifikasi (Bisa Tambah Posko)</option>
              <option value="officer">Petugas BPBD (Bisa Tambah Posko)</option>
            </select>
          </div>

          <div class="flex gap-2">
            <button
              type="submit"
              class="flex-1 cursor-pointer rounded-xl bg-emerald-700 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-800"
            >
              {{ evacStore.isAuthenticated ? 'Simpan Perubahan' : 'Masuk Sekarang' }}
            </button>
            <button
              v-if="evacStore.isAuthenticated"
              type="button"
              class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
              @click="handleSignOut"
            >
              Keluar
            </button>
          </div>
        </form>

        <!-- Tautan Privat Lingkar Keluarga -->
        <div class="border-t border-slate-100 pt-3.5 space-y-2">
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
            <p class="truncate rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-[10px] text-slate-700">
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
  </section>
</template>
