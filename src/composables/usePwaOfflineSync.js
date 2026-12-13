import { ref } from 'vue'
import { getApiLockUntil } from '@/shared/api/core/httpClient'
import {
  isDomainCacheExpired,
  loadHazardSimulationData,
} from '@/features/education/services/magmaSimulationCache'

// Singleton reactive state agar sinkron di Navbar, LandingView, dan PwaStatusHud
const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)
const justReconnected = ref(false)
const isSyncingOnline = ref(false)
const canInstall = ref(false)
const isStandalone = ref(false)
const isIosSafari = ref(false)
const iosGuideOpen = ref(false)

let initialized = false
let deferredInstallPrompt = null
let reconnectToastTimer = null

function detectEnvironment() {
  if (typeof window === 'undefined') return
  const standaloneMedia = window.matchMedia?.('(display-mode: standalone)')?.matches
  const iosStandalone = window.navigator?.standalone === true
  isStandalone.value = Boolean(standaloneMedia || iosStandalone)

  const ua = window.navigator?.userAgent || ''
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document)
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
  isIosSafari.value = Boolean(isIos && isSafari && !isStandalone.value)
}

async function triggerServiceWorkerUpdate() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  try {
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(registrations.map((reg) => reg.update().catch(() => {})))
  } catch {
    // Abaikan bila SW belum terdaftar (misal saat mode dev)
  }
}

async function syncExpiredMagmaCaches() {
  if (getApiLockUntil() > Date.now()) return
  const domains = ['volcano', 'landslide', 'earthquake']
  const expired = domains.filter((d) => isDomainCacheExpired(d))
  if (!expired.length) return

  isSyncingOnline.value = true
  try {
    await Promise.all(
      expired.map((domain) =>
        loadHazardSimulationData(domain, { forceRefresh: false }).catch(() => null),
      ),
    )
  } finally {
    isSyncingOnline.value = false
  }
}

function handleOffline() {
  isOnline.value = false
  justReconnected.value = false
  if (reconnectToastTimer) {
    window.clearTimeout(reconnectToastTimer)
    reconnectToastTimer = null
  }
}

async function handleOnline() {
  const wasOffline = !isOnline.value
  isOnline.value = true

  if (wasOffline) {
    justReconnected.value = true
    if (reconnectToastTimer) window.clearTimeout(reconnectToastTimer)
    reconnectToastTimer = window.setTimeout(() => {
      justReconnected.value = false
      reconnectToastTimer = null
    }, 3200)

    await Promise.all([syncExpiredMagmaCaches(), triggerServiceWorkerUpdate()])
  }
}

function handleBeforeInstallPrompt(event) {
  event.preventDefault()
  deferredInstallPrompt = event
  if (!isStandalone.value) {
    canInstall.value = true
  }
}

function handleAppInstalled() {
  deferredInstallPrompt = null
  canInstall.value = false
  isStandalone.value = true
  iosGuideOpen.value = false
}

/**
 * Menunda registrasi Service Worker (khusus mode produksi) hingga halaman selesai dimuat
 * dan thread utama idle agar tidak menghambat render awal `/` maupun inisialisasi Three.js.
 */
function scheduleDeferredSwRegistration() {
  if (!import.meta.env.PROD) return
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return

  const registerNow = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {})
  }

  const deferAfterIdle = () => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(registerNow, { timeout: 2500 })
    } else {
      window.setTimeout(registerNow, 1500)
    }
  }

  if (document.readyState === 'complete') {
    deferAfterIdle()
  } else {
    window.addEventListener('load', deferAfterIdle, { once: true })
  }
}

/**
 * Menginisialisasi listener jaringan, Service Worker auto-update (tertunda saat idle),
 * dan install prompt PWA satu kali secara global.
 */
export function initPwaOfflineSync() {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  detectEnvironment()
  isOnline.value = navigator.onLine

  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
  window.addEventListener('appinstalled', handleAppInstalled)

  scheduleDeferredSwRegistration()
}

/**
 * Memicu dialog instalasi aplikasi PWA (Chrome/Edge/Android) atau menampilkan
 * panduan singkat instalasi untuk iOS Safari.
 */
async function promptInstall() {
  if (isStandalone.value) return false

  if (deferredInstallPrompt) {
    try {
      await deferredInstallPrompt.prompt()
      const choice = await deferredInstallPrompt.userChoice
      deferredInstallPrompt = null
      canInstall.value = false
      return choice?.outcome === 'accepted'
    } catch {
      return false
    }
  }

  if (isIosSafari.value) {
    iosGuideOpen.value = !iosGuideOpen.value
    return true
  }

  return false
}

function closeIosGuide() {
  iosGuideOpen.value = false
}

/**
 * Composable PWA Offline-First & Auto-Sync.
 */
export function usePwaOfflineSync() {
  initPwaOfflineSync()
  return {
    isOnline,
    justReconnected,
    isSyncingOnline,
    canInstall,
    isStandalone,
    isIosSafari,
    iosGuideOpen,
    promptInstall,
    closeIosGuide,
  }
}
