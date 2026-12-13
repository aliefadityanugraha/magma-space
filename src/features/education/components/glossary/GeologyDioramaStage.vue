<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import * as THREE from 'three'
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import EduIcon from '../EduIcon.vue'
import { useEducationStore } from '../../store/useEducationStore'
import { createSceneManager, updateOcclusion } from '../../three/createSceneManager'
import { buildGeologyDiorama } from '../../three/buildGeologyDiorama'
import { flyToTarget, killCameraTweens, resetCamera } from '../../three/cameraDirector'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

// Urutan eksplorasi Tur 3D Terpandu (dari struktur dalam bumi -> puncak -> lereng -> pesisir)
const GUIDED_TOUR_ORDER = [
  'dike',
  'conduit',
  'danau-kawah',
  'fumarola',
  'hujan-abu',
  'awan-panas-guguran',
  'lahar-hujan',
  'area-sumber',
  'bidang-longsor',
  'ujung-kaki-bidang-longsor',
  'zona-ambles',
  'tsunami-gunung-api',
]

const educationStore = useEducationStore()

const canvasContainerRef = ref(null)
const webglError = ref(null)
const webglErrorDetail = ref('')

// Kontrol visibilitas overlay sidebar (auto-hide saat user berinteraksi dengan 3D)
const isLeftVisible = ref(true)
const isRightVisible = ref(false)
const isSheetCollapsed = ref(false)
const is3DInteracting = ref(false)

// State Tur 3D Terpandu (12 fenomena berurutan)
const isTourActive = ref(false)
const tourStepIndex = ref(0)

let sceneManager = null
let diorama = null
const pinMap = new Map() // termId -> { object, wrapper, button, dot, normal, onClick }
let pinEntries = []
let removeControlsStart = null
let removeControlsEnd = null

const activeTerm = computed(() => educationStore.activeTerm)
const isSearching = computed(() => Boolean(educationStore.searchQuery.trim()))
const relatedTerms = computed(() => educationStore.getRelatedTerms(activeTerm.value, 3))

const tourTerms = computed(() => {
  const byId = new Map(educationStore.featured3DTerms.map((t) => [t.id, t]))
  const ordered = GUIDED_TOUR_ORDER.map((id) => byId.get(id)).filter(Boolean)
  // Fallback bila ada istilah 3D tambahan yang belum masuk daftar urutan
  educationStore.featured3DTerms.forEach((t) => {
    if (!ordered.some((o) => o.id === t.id)) ordered.push(t)
  })
  return ordered
})

function isCompactViewport() {
  return typeof window !== 'undefined' && window.innerWidth < 768
}

function handleOpenLeftSidebar() {
  isLeftVisible.value = true
  if (isCompactViewport()) {
    isRightVisible.value = false
  }
}

function handleMinimizeLeftSidebar() {
  isLeftVisible.value = false
}

function goToTourStep(index) {
  const list = tourTerms.value
  if (!list.length) return
  const safeIndex = ((index % list.length) + list.length) % list.length
  tourStepIndex.value = safeIndex
  const term = list[safeIndex]
  if (!term) return

  educationStore.setExpandedLetter(String(term.letter || term.title?.[0] || 'A').toUpperCase())
  educationStore.selectTerm(term)
  isRightVisible.value = true
  isSheetCollapsed.value = false
  if (isCompactViewport()) isLeftVisible.value = false
}

function handleStartTour() {
  if (!tourTerms.value.length) return
  isTourActive.value = true
  goToTourStep(0)
}

function handleStopTour() {
  isTourActive.value = false
}

function handleResetCamera() {
  isTourActive.value = false
  educationStore.clearActiveTerm()
  isRightVisible.value = false
  diorama?.setHighlight(null)
  syncPinStates()
  if (sceneManager) {
    resetCamera(sceneManager.camera, sceneManager.controls, { resumeAutoRotate: true })
  }
}

function handleSelectFromSidebar(term) {
  isTourActive.value = false
  educationStore.selectTerm(term)
  isRightVisible.value = true
  isSheetCollapsed.value = false
  // Di layar mobile (< 768px), tutup drawer kiri otomatis & buka bottom sheet detail
  if (isCompactViewport()) {
    isLeftVisible.value = false
  }
}

function handleSelectFromPin(term) {
  isTourActive.value = false
  educationStore.setExpandedLetter(String(term.letter || term.title?.[0] || 'A').toUpperCase())
  educationStore.selectTerm(term)
  isRightVisible.value = true
  isSheetCollapsed.value = false
  if (isCompactViewport()) {
    isLeftVisible.value = false
  }
}

function handleSelectRelatedTerm(term) {
  if (!term) return
  isTourActive.value = false
  educationStore.setExpandedLetter(String(term.letter || term.title?.[0] || 'A').toUpperCase())
  educationStore.selectTerm(term)
  isRightVisible.value = true
  isSheetCollapsed.value = false
  if (isCompactViewport()) {
    isLeftVisible.value = false
  }
}

function handleCloseRightSidebar() {
  isTourActive.value = false
  isRightVisible.value = false
  isSheetCollapsed.value = false
  educationStore.clearActiveTerm()
  diorama?.setHighlight(null)
  syncPinStates()
}

function isLetterExpanded(letter) {
  if (isSearching.value || educationStore.filterMode === '3D') {
    return (educationStore.groupedTerms[letter]?.length || 0) > 0
  }
  return educationStore.expandedLetter === letter
}

/**
 * Membuat elemen pin marker 3D (`CSS2DObject`) dengan wrapper luar khusus milik `CSS2DRenderer`
 * agar hover/scale/opacity pada tombol tidak menggeser koordinat 3D.
 */
function createPinEntry(term, fallbackMarkerPos) {
  const wrapper = document.createElement('div')
  wrapper.style.pointerEvents = 'none'

  const button = document.createElement('button')
  button.type = 'button'
  button.style.pointerEvents = 'auto'
  button.style.transition =
    'opacity 0.25s ease, transform 0.25s ease, background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease'
  button.className =
    'flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-slate-300 bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-slate-800 shadow-sm hover:scale-105 hover:border-sky-600 hover:bg-sky-600 hover:text-white sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[11px]'

  const dot = document.createElement('span')
  dot.className = 'inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-sky-600 sm:h-2 sm:w-2'

  const label = document.createElement('span')
  label.className = 'max-w-[115px] truncate sm:max-w-none'
  label.textContent = term.title

  button.appendChild(dot)
  button.appendChild(label)
  wrapper.appendChild(button)

  const onClick = (event) => {
    event.stopPropagation()
    handleSelectFromPin(term)
  }
  button.addEventListener('click', onClick)

  const object = new CSS2DObject(wrapper)
  object.userData.id = term.id
  if (term.pinPos) {
    // Geser pin pesisir/tsunami 1.2 unit lebih ke dalam agar tidak menabrak tepi kanan layar HP
    const insetX = term.zoneId === 'tsunami' ? term.pinPos.x - 1.2 : term.pinPos.x
    object.position.set(insetX, term.pinPos.y, term.pinPos.z)
  } else if (fallbackMarkerPos) {
    object.position.copy(fallbackMarkerPos)
  } else {
    object.position.set(0, 2, 0)
  }

  const normal = term.normal
    ? new THREE.Vector3(term.normal.x, term.normal.y, term.normal.z).normalize()
    : new THREE.Vector3(0, 1, 0)

  return { object, wrapper, button, dot, normal, onClick }
}

function syncPinStates() {
  const activeId = educationStore.activeTermId
  pinMap.forEach(({ button, dot }, termId) => {
    const isSelected = activeId === termId
    button.style.backgroundColor = isSelected ? '#0284c7' : ''
    button.style.borderColor = isSelected ? '#0284c7' : ''
    button.style.color = isSelected ? '#ffffff' : ''
    button.style.boxShadow = isSelected
      ? '0 0 0 4px rgba(186, 230, 253, 0.95), 0 10px 15px -3px rgba(2, 132, 199, 0.35)'
      : ''
    if (dot) {
      dot.style.backgroundColor = isSelected ? '#ffffff' : ''
    }
  })
  if (sceneManager && diorama) {
    updateOcclusion(sceneManager.camera, diorama.terrainMesh, pinEntries, activeId, {
      dimInactive: true,
    })
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape') {
    if (activeTerm.value) {
      handleResetCamera()
    } else if (isLeftVisible.value) {
      isLeftVisible.value = false
    }
  }
}

watch(
  () => educationStore.focusRequest,
  (req) => {
    if (!req || !sceneManager) return
    diorama?.setHighlight(req.zoneId || null, req.pinPos || null)
    flyToTarget(sceneManager.camera, sceneManager.controls, req.camPos, req.targetPos)
    syncPinStates()
  },
)

watch(
  () => educationStore.activeTermId,
  (id) => {
    syncPinStates()
    if (!id || !educationStore.has3DVisual(educationStore.activeTerm)) {
      diorama?.setHighlight(null)
    }
  },
)

function disposeScene3D() {
  window.removeEventListener('keydown', handleKeydown)
  removeControlsStart?.()
  removeControlsEnd?.()
  removeControlsStart = null
  removeControlsEnd = null

  if (sceneManager) {
    killCameraTweens(sceneManager.camera, sceneManager.controls)
  }

  pinMap.forEach(({ object, wrapper, button, onClick }) => {
    button.removeEventListener('click', onClick)
    wrapper.remove()
    sceneManager?.scene?.remove(object)
  })
  pinMap.clear()
  pinEntries = []

  diorama?.dispose()
  diorama = null

  sceneManager?.dispose()
  sceneManager = null
}

async function initScene3D() {
  disposeScene3D()
  webglError.value = null
  webglErrorDetail.value = ''

  await nextTick()
  const container = canvasContainerRef.value
  if (!container) return

  try {
    const initTier = isCompactViewport() ? 'sedang' : 'tinggi'
    sceneManager = createSceneManager(container, { initialQuality: initTier })
    diorama = buildGeologyDiorama({ isMobile: isCompactViewport() })
    diorama.setQualityTier?.(initTier)
    diorama.setHazardMode?.('glossary')
    sceneManager.scene.add(diorama.group)

    // Auto-hide / collapse panel saat pengguna mulai drag / zoom / pan di kanvas 3D
    const onInteractStart = () => {
      is3DInteracting.value = true
      isTourActive.value = false
      isLeftVisible.value = false
      if (isCompactViewport()) {
        if (isRightVisible.value && activeTerm.value) {
          isSheetCollapsed.value = true
        }
      } else {
        isRightVisible.value = false
      }
    }
    const onInteractEnd = () => {
      is3DInteracting.value = false
    }
    sceneManager.controls.addEventListener('start', onInteractStart)
    sceneManager.controls.addEventListener('end', onInteractEnd)
    removeControlsStart = () =>
      sceneManager?.controls?.removeEventListener('start', onInteractStart)
    removeControlsEnd = () => sceneManager?.controls?.removeEventListener('end', onInteractEnd)

    educationStore.featured3DTerms.forEach((term) => {
      const entry = createPinEntry(term, diorama.markers?.[term.zoneId])
      sceneManager.scene.add(entry.object)
      pinMap.set(term.id, entry)
    })
    pinEntries = Array.from(pinMap.values())

    // Default Spotlight saat halaman dibuka: Awan Panas Guguran (atau istilah 3D pertama)
    try {
      const defaultTerm =
        educationStore.featured3DTerms.find((t) => t.id === 'awan-panas-guguran') ||
        educationStore.featured3DTerms[0]
      if (!educationStore.activeTermId && defaultTerm) {
        educationStore.selectTerm(defaultTerm, { triggerCamera: false })
        diorama.setHighlight?.(defaultTerm.zoneId, defaultTerm.pinPos || null)
        isRightVisible.value = !isCompactViewport()
      } else if (educationStore.activeTerm) {
        if (educationStore.has3DVisual(educationStore.activeTerm)) {
          diorama.setHighlight?.(educationStore.activeTerm.zoneId, educationStore.activeTerm.pinPos || null)
        }
        isRightVisible.value = !isCompactViewport()
      }
      syncPinStates()
    } catch (pinErr) {
      console.warn('[GeologyDioramaStage] Peringatan sinkronisasi pin awal:', pinErr)
    }

    let simTime = 0
    let frameCount = 0
    sceneManager.start((delta) => {
      simTime += delta
      frameCount += 1
      const activeZone = educationStore.has3DVisual(educationStore.activeTerm)
        ? educationStore.activeTerm?.zoneId
        : null
      diorama?.update(simTime, activeZone)

      if (sceneManager?.lights?.craterLight) {
        sceneManager.lights.craterLight.intensity = 15 + Math.sin(simTime * 3.1) * 3
      }
      if (sceneManager?.lights?.magmaLight) {
        sceneManager.lights.magmaLight.intensity = 13 + Math.cos(simTime * 2.4) * 2.5
      }

      if (frameCount % 3 === 0 && sceneManager && diorama) {
        try {
          updateOcclusion(
            sceneManager.camera,
            diorama.terrainMesh,
            pinEntries,
            educationStore.activeTermId,
            { dimInactive: true },
          )
        } catch {
          // Abaikan oklusi jika pin belum siap
        }
      }
    })

    window.addEventListener('keydown', handleKeydown)
  } catch (error) {
    console.error('[GeologyDioramaStage] Gagal memuat WebGL:', error)
    disposeScene3D()
    webglErrorDetail.value = error?.message ? String(error.message) : ''
    webglError.value =
      'Perangkat atau browser Anda belum mendukung WebGL. Gunakan daftar kamus di sidebar untuk membaca seluruh istilah.'
  }
}

onMounted(() => {
  // Di layar mobile & tablet sempit, mulai dengan sidebar tersembunyi agar kanvas 3D langsung lega
  if (isCompactViewport()) {
    isLeftVisible.value = false
  }
  initScene3D()
})

onBeforeUnmount(() => {
  disposeScene3D()
})
</script>

<template>
  <section
    class="relative m-0 flex-1 h-full min-h-0 w-full overflow-hidden bg-slate-50 p-0"
    aria-label="Glosarium Geologi 3D Full Viewport"
  >
    <!-- 1. LAPISAN DASAR: Kanvas 3D Penuh -->
    <div v-if="webglError" class="flex h-full w-full items-center justify-center p-6 text-center">
      <div class="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p class="text-sm font-bold text-slate-900">Mode 3D Tidak Tersedia</p>
        <p class="mt-1.5 text-xs leading-relaxed text-slate-600">{{ webglError }}</p>
        <p v-if="webglErrorDetail" class="mt-2 font-mono text-[10.5px] text-slate-400 break-words">
          {{ webglErrorDetail }}
        </p>
        <button
          type="button"
          class="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-700"
          @click="initScene3D"
        >
          <EduIcon name="refresh" class="text-[15px]" />
          <span>Muat Ulang 3D</span>
        </button>
      </div>
    </div>

    <div
      v-else
      ref="canvasContainerRef"
      class="absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing"
    />

    <!-- 2A. TOMBOL MINIMIZED / BUKA PANEL DI KIRI ATAS -->
    <button
      type="button"
      aria-label="Buka Panel Glosarium Geologi"
      class="absolute left-3 top-3 z-30 inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-bold text-slate-900 shadow-lg backdrop-blur-md transition-all duration-300 ease-out hover:bg-white hover:shadow-xl active:scale-95 sm:left-4 sm:top-4 sm:gap-2 sm:px-3.5 sm:py-2"
      :class="
        isLeftVisible
          ? 'pointer-events-none scale-75 opacity-0'
          : 'pointer-events-auto scale-100 opacity-100'
      "
      @click="handleOpenLeftSidebar"
    >
      <EduIcon name="menu_book" class="text-[17px] text-emerald-700 md:hidden" />
      <span class="md:hidden">Daftar Istilah</span>
      <span class="hidden md:inline">Buka Panel</span>
    </button>

    <!-- 2B. FLOATING CONTROL BAR MINIMALIS + TUR 3D TERPANDU (Mobile: Kanan Atas | Desktop: Tengah Atas) -->
    <div
      v-if="!webglError"
      class="pointer-events-none absolute right-3 top-3 z-30 flex max-w-[calc(100vw-1rem)] items-center gap-1 rounded-full border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-md md:left-1/2 md:right-auto md:top-3.5 md:-translate-x-1/2 sm:gap-1.5"
    >
      <template v-if="!isTourActive">
        <button
          type="button"
          class="pointer-events-auto inline-flex min-h-[36px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-sky-700 sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs"
          @click="handleStartTour"
        >
          <EduIcon name="play_circle" :filled="true" class="text-[16px]" />
          <span class="sm:hidden">Tur 3D</span>
          <span class="hidden sm:inline">Tur 3D ({{ tourTerms.length }} Fenomena)</span>
        </button>

        <button
          type="button"
          class="pointer-events-auto inline-flex min-h-[36px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs"
          @click="handleResetCamera"
        >
          <EduIcon name="center_focus_strong" class="text-[16px]" />
          <span class="hidden sm:inline">Reset Kamera</span>
        </button>
      </template>

      <template v-else>
        <span
          class="whitespace-nowrap rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-800 sm:px-3 sm:text-xs"
        >
          <span class="sm:hidden">{{ tourStepIndex + 1 }}/{{ tourTerms.length }}</span>
          <span class="hidden sm:inline"
            >Langkah {{ tourStepIndex + 1 }} / {{ tourTerms.length }}</span
          >
        </span>

        <button
          type="button"
          class="pointer-events-auto inline-flex min-h-[36px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 sm:px-3 sm:text-xs"
          aria-label="Langkah sebelumnya"
          @click="goToTourStep(tourStepIndex - 1)"
        >
          <EduIcon name="arrow_back" class="text-[15px]" />
          <span class="hidden sm:inline">Sebelumnya</span>
        </button>

        <button
          type="button"
          class="pointer-events-auto inline-flex min-h-[36px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-sky-700 sm:px-3 sm:text-xs"
          aria-label="Langkah berikutnya"
          @click="goToTourStep(tourStepIndex + 1)"
        >
          <span class="hidden sm:inline">Lanjut</span>
          <EduIcon name="arrow_forward" class="text-[15px]" />
        </button>

        <button
          type="button"
          class="pointer-events-auto inline-flex min-h-[36px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 sm:px-3 sm:text-xs"
          aria-label="Hentikan Tur"
          @click="handleStopTour"
        >
          <EduIcon name="stop_circle" :filled="true" class="text-[16px]" />
          <span class="hidden sm:inline">Hentikan Tur</span>
        </button>
      </template>
    </div>

    <!-- Backdrop Mobile Drawer (< md) -->
    <div
      v-if="isLeftVisible"
      class="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] transition-opacity md:hidden"
      aria-hidden="true"
      @click="handleMinimizeLeftSidebar"
    />

    <!-- 3. OVERLAY SIDEBAR KIRI (Mobile: Slide-Over Drawer | Desktop: Minimize ke Kiri Atas) -->
    <aside
      aria-label="Daftar Istilah Glosarium Geologi"
      class="fixed inset-y-0 left-0 z-50 flex w-[85vw] max-w-xs flex-col overflow-hidden bg-white shadow-2xl transition-all duration-300 ease-out md:absolute md:bottom-4 md:left-4 md:top-4 md:z-20 md:w-72 md:max-w-none md:origin-top-left md:rounded-2xl md:border md:border-slate-200/90 md:bg-white/92 md:shadow-xl md:backdrop-blur-md xl:w-80"
      :class="
        isLeftVisible
          ? 'pointer-events-auto translate-x-0 opacity-100 md:scale-100'
          : 'pointer-events-none -translate-x-full opacity-0 md:translate-x-0 md:scale-[0.2]'
      "
    >
      <!-- Header Sidebar Kiri -->
      <div class="shrink-0 space-y-2.5 border-b border-slate-200/80 p-4">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <EduIcon name="menu_book" class="text-[19px] text-sky-600" />
            <h1 class="text-sm font-bold tracking-tight text-slate-900">Glosarium Geologi</h1>
          </div>
          <div class="flex items-center gap-1.5">
            <span
              class="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600"
            >
              {{ educationStore.filteredTerms.length }} istilah
            </span>
            <button
              type="button"
              title="Sembunyikan panel"
              aria-label="Minimize panel kiri"
              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              @click="handleMinimizeLeftSidebar"
            >
              <EduIcon name="visibility_off" class="text-[15px]" />
            </button>
          </div>
        </div>

        <!-- Pencarian Terpadu -->
        <div class="relative">
          <EduIcon
            name="search"
            class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-slate-400"
          />
          <input
            type="text"
            :value="educationStore.searchQuery"
            placeholder="Cari istilah 3D atau kamus..."
            aria-label="Cari istilah 3D atau kamus"
            class="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8.5 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none sm:text-sm"
            @input="educationStore.setSearchQuery($event.target.value)"
          />
          <button
            v-if="educationStore.searchQuery"
            type="button"
            aria-label="Hapus pencarian"
            class="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            @click="educationStore.setSearchQuery('')"
          >
            <EduIcon name="close" class="text-[15px]" />
          </button>
        </div>

        <!-- 2 Mini Filter Pill -->
        <div class="grid grid-cols-2 gap-1.5" role="tablist">
          <button
            type="button"
            role="tab"
            :aria-selected="educationStore.filterMode === 'ALL'"
            class="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition"
            :class="
              educationStore.filterMode === 'ALL'
                ? 'bg-sky-100/90 text-sky-800'
                : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
            "
            @click="educationStore.setFilterMode('ALL')"
          >
            <EduIcon name="list_alt" class="text-[15px]" />
            <span>Semua ({{ educationStore.glossaryTerms.length }})</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="educationStore.filterMode === '3D'"
            class="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition"
            :class="
              educationStore.filterMode === '3D'
                ? 'bg-sky-100/90 text-sky-800'
                : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
            "
            @click="educationStore.setFilterMode('3D')"
          >
            <EduIcon name="view_in_ar" class="text-[15px]" />
            <span>Visual 3D ({{ educationStore.featured3DTerms.length }})</span>
          </button>
        </div>
      </div>

      <!-- Daftar Akordeon A–Z (Scrollable) -->
      <div class="flex-1 overflow-y-auto p-3">
        <div
          v-if="!educationStore.filteredTerms.length"
          class="py-10 text-center text-xs text-slate-400"
        >
          Istilah tidak ditemukan untuk kata kunci tersebut.
        </div>

        <div v-else class="space-y-1">
          <template v-for="letter in ALPHABET" :key="letter">
            <div v-if="educationStore.groupedTerms[letter]?.length">
              <button
                type="button"
                class="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition"
                :class="
                  isLetterExpanded(letter)
                    ? 'bg-sky-100/80 text-sky-700'
                    : 'text-slate-700 hover:bg-slate-100'
                "
                @click="educationStore.setExpandedLetter(letter)"
              >
                <span class="inline-flex items-center gap-1">
                  <EduIcon
                    :name="isLetterExpanded(letter) ? 'expand_more' : 'chevron_right'"
                    class="text-[16px]"
                  />
                  <span>{{ letter }}</span>
                </span>
                <span class="text-[11px] opacity-70">
                  {{ educationStore.groupedTerms[letter].length }}
                </span>
              </button>

              <ul
                v-if="isLetterExpanded(letter)"
                class="mt-1 mb-1.5 ml-2.5 space-y-0.5 border-l border-slate-200 pl-2.5"
              >
                <li v-for="term in educationStore.groupedTerms[letter]" :key="term.id">
                  <button
                    type="button"
                    class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition"
                    :class="
                      educationStore.activeTermId === term.id
                        ? 'bg-sky-600 font-semibold text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    "
                    @click="handleSelectFromSidebar(term)"
                  >
                    <span class="truncate">{{ term.title }}</span>
                    <span
                      v-if="educationStore.has3DVisual(term)"
                      class="inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide"
                      :class="
                        educationStore.activeTermId === term.id
                          ? 'bg-white/20 text-white'
                          : 'bg-sky-100 text-sky-700'
                      "
                    >
                      <EduIcon name="view_in_ar" class="text-[11px]" />
                      <span>3D</span>
                    </span>
                  </button>
                </li>
              </ul>
            </div>
          </template>
        </div>
      </div>
    </aside>

    <!-- 4A. MOBILE COLLAPSED MINI-BAR (< md saat Bottom Sheet dilipat, h-14) -->
    <div
      v-if="isRightVisible && activeTerm && isSheetCollapsed"
      class="fixed inset-x-3 bottom-3 z-40 flex h-14 items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-3.5 shadow-xl backdrop-blur-md md:hidden"
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        @click="isSheetCollapsed = false"
      >
        <EduIcon
          :name="educationStore.has3DVisual(activeTerm) ? 'view_in_ar' : 'dictionary'"
          class="text-[18px] text-sky-600"
        />
        <span class="truncate text-xs font-bold text-slate-900">{{ activeTerm.title }}</span>
      </button>
      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-slate-100 text-slate-700"
          aria-label="Perluas detail"
          @click="isSheetCollapsed = false"
        >
          <EduIcon name="expand_less" class="text-[18px]" />
        </button>
        <button
          type="button"
          class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
          aria-label="Tutup detail"
          @click="handleCloseRightSidebar"
        >
          <EduIcon name="close" class="text-[18px]" />
        </button>
      </div>
    </div>

    <!-- 4B. OVERLAY SIDEBAR KANAN (Mobile: Collapsible Bottom Sheet max-h-38dvh | Desktop: Kanan) -->
    <aside
      aria-label="Detail Istilah Glosarium"
      class="fixed inset-x-0 bottom-0 z-40 flex max-h-[38dvh] flex-col overflow-hidden rounded-t-2xl border-t border-slate-200 bg-white/95 shadow-2xl backdrop-blur-md transition-all duration-300 ease-out md:absolute md:bottom-auto md:left-auto md:right-4 md:top-4 md:z-20 md:max-h-[calc(100%-2rem)] md:w-80 md:rounded-2xl md:border md:border-slate-200/90 md:shadow-xl xl:w-96"
      :class="
        isRightVisible && activeTerm
          ? isSheetCollapsed
            ? 'pointer-events-none translate-y-full opacity-0 md:pointer-events-auto md:translate-x-0 md:translate-y-0 md:opacity-100'
            : 'translate-y-0 opacity-100 md:translate-x-0'
          : 'pointer-events-none translate-y-full opacity-0 md:translate-x-[120%] md:translate-y-0'
      "
    >
      <template v-if="activeTerm">
        <!-- Drag Handle Bar Mobile -->
        <button
          type="button"
          class="flex w-full shrink-0 cursor-pointer justify-center pt-2 pb-1 md:hidden"
          aria-label="Lipat panel detail"
          @click="isSheetCollapsed = true"
        >
          <span class="h-1 w-10 rounded-full bg-slate-300" />
        </button>

        <!-- Header Detail -->
        <div
          class="flex items-start justify-between gap-3 border-b border-slate-100 px-4 pt-2 pb-3.5 sm:p-5"
        >
          <div class="min-w-0">
            <span
              class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              :class="
                educationStore.has3DVisual(activeTerm)
                  ? 'bg-sky-100 text-sky-800'
                  : 'bg-slate-100 text-slate-600'
              "
            >
              <EduIcon
                :name="educationStore.has3DVisual(activeTerm) ? 'view_in_ar' : 'dictionary'"
                class="text-[14px]"
              />
              <span>{{
                educationStore.has3DVisual(activeTerm) ? 'Objek Visual 3D' : 'Definisi Kamus'
              }}</span>
            </span>

            <h2 class="mt-2 text-base font-bold leading-snug text-slate-900 sm:text-lg">
              {{ activeTerm.title }}
            </h2>

            <p v-if="activeTerm.synonyms?.length" class="mt-0.5 text-xs text-slate-400">
              {{ activeTerm.synonyms.join(' · ') }}
            </p>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <button
              type="button"
              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 md:hidden"
              aria-label="Lipat panel detail"
              @click="isSheetCollapsed = true"
            >
              <EduIcon name="expand_more" class="text-[20px]" />
            </button>
            <button
              type="button"
              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Tutup panel detail"
              @click="handleCloseRightSidebar"
            >
              <EduIcon name="close" class="text-[18px]" />
            </button>
          </div>
        </div>

        <!-- Isi Definisi, Referensi, Istilah Terkait & Pintasan Simulasi -->
        <div class="overflow-y-auto p-4 sm:p-5">
          <p class="text-sm leading-relaxed text-slate-600">
            {{ activeTerm.definition }}
          </p>

          <div
            v-if="activeTerm.reference"
            class="mt-4 flex items-start gap-1.5 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-400"
          >
            <EduIcon name="format_quote" class="mt-0.5 text-[15px] text-slate-400" />
            <span>
              <span class="font-semibold text-slate-500">Referensi:</span>
              {{ activeTerm.reference }}
            </span>
          </div>

          <!-- Istilah Terkait (Maksimal 3 Pill) -->
          <div v-if="relatedTerms.length" class="mt-4 border-t border-slate-100 pt-3">
            <p
              class="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase"
            >
              <EduIcon name="link" class="text-[14px]" />
              <span>Istilah Terkait</span>
            </p>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <button
                v-for="rel in relatedTerms"
                :key="rel.id"
                type="button"
                class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
                @click="handleSelectRelatedTerm(rel)"
              >
                <span>{{ rel.title }}</span>
                <span
                  v-if="educationStore.has3DVisual(rel)"
                  class="inline-flex items-center gap-0.5 rounded bg-sky-100 px-1 py-0.5 text-[9px] font-bold text-sky-700"
                >
                  <EduIcon name="view_in_ar" class="text-[10px]" />
                  <span>3D</span>
                </span>
              </button>
            </div>
          </div>

          <!-- Pintasan ke Simulasi Bencana (khusus istilah visual 3D) -->
          <div v-if="educationStore.has3DVisual(activeTerm)" class="mt-4">
            <RouterLink
              to="/edukasi/simulasi"
              class="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 transition hover:border-sky-300 hover:bg-sky-100"
            >
              <EduIcon name="volcano" class="text-[16px]" />
              <span>Uji Fenomena Ini di Simulasi Bencana</span>
              <EduIcon name="arrow_forward" class="text-[15px]" />
            </RouterLink>
          </div>
        </div>

        <!-- Footer Navigasi Cepat -->
        <div
          class="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 p-3.5 sm:px-5"
        >
          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            @click="educationStore.stepActiveTerm(-1)"
          >
            <EduIcon name="arrow_back" class="text-[14px]" />
            <span>Sebelumnya</span>
          </button>

          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            @click="educationStore.stepActiveTerm(1)"
          >
            <span>Berikutnya</span>
            <EduIcon name="arrow_forward" class="text-[14px]" />
          </button>
        </div>
      </template>
    </aside>
  </section>
</template>
