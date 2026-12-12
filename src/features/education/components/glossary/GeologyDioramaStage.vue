<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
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

// Kontrol visibilitas overlay sidebar (auto-hide saat user berinteraksi dengan 3D)
const isLeftVisible = ref(true)
const isRightVisible = ref(false)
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
  return typeof window !== 'undefined' && window.innerWidth < 1024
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
  // Di layar mobile & tablet (< 1024px), tutup sidebar kiri agar area 3D tetap lega
  if (isCompactViewport()) {
    isLeftVisible.value = false
  }
}

function handleSelectFromPin(term) {
  isTourActive.value = false
  educationStore.selectTerm(term)
  // Saat klik pin 3D, Sidebar Kanan otomatis muncul sementara Sidebar Kiri tetap sesuai kondisi terakhir
  isRightVisible.value = true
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
  if (isCompactViewport()) {
    isLeftVisible.value = false
  }
}

function handleCloseRightSidebar() {
  isTourActive.value = false
  isRightVisible.value = false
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
    'flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300 bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-slate-800 shadow-sm hover:scale-105 hover:border-sky-600 hover:bg-sky-600 hover:text-white sm:text-[11px]'

  const dot = document.createElement('span')
  dot.className = 'inline-block h-2 w-2 shrink-0 rounded-full bg-sky-600'

  const label = document.createElement('span')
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
    object.position.set(term.pinPos.x, term.pinPos.y, term.pinPos.z)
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
    updateOcclusion(sceneManager.camera, diorama.terrainMesh, pinEntries, activeId, { dimInactive: true })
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

onMounted(() => {
  // Di layar mobile & tablet sempit, mulai dengan sidebar tersembunyi agar kanvas 3D langsung lega
  if (isCompactViewport()) {
    isLeftVisible.value = false
  }

  const container = canvasContainerRef.value
  if (!container) return

  try {
    sceneManager = createSceneManager(container)
    diorama = buildGeologyDiorama()
    sceneManager.scene.add(diorama.group)

    // Auto-hide kedua sidebar begitu pengguna mulai drag / zoom / pan di kanvas 3D
    const onInteractStart = () => {
      is3DInteracting.value = true
      isTourActive.value = false
      isLeftVisible.value = false
      isRightVisible.value = false
    }
    const onInteractEnd = () => {
      is3DInteracting.value = false
    }
    sceneManager.controls.addEventListener('start', onInteractStart)
    sceneManager.controls.addEventListener('end', onInteractEnd)
    removeControlsStart = () => sceneManager?.controls?.removeEventListener('start', onInteractStart)
    removeControlsEnd = () => sceneManager?.controls?.removeEventListener('end', onInteractEnd)

    educationStore.featured3DTerms.forEach((term) => {
      const entry = createPinEntry(term, diorama.markers?.[term.zoneId])
      sceneManager.scene.add(entry.object)
      pinMap.set(term.id, entry)
    })
    pinEntries = Array.from(pinMap.values())

    // Default Spotlight saat halaman dibuka: Awan Panas Guguran (atau istilah 3D pertama)
    const defaultTerm =
      educationStore.featured3DTerms.find((t) => t.id === 'awan-panas-guguran') ||
      educationStore.featured3DTerms[0]
    if (!educationStore.activeTermId && defaultTerm) {
      educationStore.selectTerm(defaultTerm, { triggerCamera: false })
      diorama.setHighlight(defaultTerm.zoneId, defaultTerm.pinPos || null)
      isRightVisible.value = !isCompactViewport()
    } else if (educationStore.activeTerm) {
      if (educationStore.has3DVisual(educationStore.activeTerm)) {
        diorama.setHighlight(educationStore.activeTerm.zoneId, educationStore.activeTerm.pinPos || null)
      }
      isRightVisible.value = !isCompactViewport()
    }
    syncPinStates()

    let simTime = 0
    let frameCount = 0
    sceneManager.start((delta) => {
      simTime += delta
      frameCount += 1
      const activeZone = educationStore.has3DVisual(educationStore.activeTerm)
        ? educationStore.activeTerm?.zoneId
        : null
      diorama?.update(simTime, activeZone)

      sceneManager.lights.craterLight.intensity = 15 + Math.sin(simTime * 3.1) * 3
      sceneManager.lights.magmaLight.intensity = 13 + Math.cos(simTime * 2.4) * 2.5

      if (frameCount % 3 === 0) {
        updateOcclusion(
          sceneManager.camera,
          diorama.terrainMesh,
          pinEntries,
          educationStore.activeTermId,
          { dimInactive: true },
        )
      }
    })

    window.addEventListener('keydown', handleKeydown)
  } catch (error) {
    console.error('[GeologyDioramaStage] Gagal memuat WebGL:', error)
    webglError.value =
      'Perangkat atau browser Anda belum mendukung WebGL. Gunakan daftar kamus di sidebar untuk membaca seluruh istilah.'
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  removeControlsStart?.()
  removeControlsEnd?.()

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
})
</script>

<template>
  <section
    class="relative m-0 h-full w-full overflow-hidden bg-slate-50 p-0"
    aria-label="Glosarium Geologi 3D Full Viewport"
  >
    <!-- 1. LAPISAN DASAR: Kanvas 3D Penuh -->
    <div v-if="webglError" class="flex h-full w-full items-center justify-center p-6 text-center">
      <div class="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p class="text-sm font-bold text-slate-900">Mode 3D Tidak Tersedia</p>
        <p class="mt-1.5 text-xs leading-relaxed text-slate-600">{{ webglError }}</p>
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
      class="absolute left-3 top-3 z-30 inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-2 text-xs font-bold text-slate-900 shadow-lg backdrop-blur-md transition-all duration-300 ease-out hover:bg-white hover:shadow-xl active:scale-95 sm:left-4 sm:top-4"
      :class="
        isLeftVisible
          ? 'pointer-events-none scale-75 opacity-0'
          : 'pointer-events-auto scale-100 opacity-100'
      "
      @click="handleOpenLeftSidebar"
    >
      <EduIcon name="dock_to_right" class="text-[18px] text-emerald-700" />
      <span>Buka Panel</span>
    </button>

    <!-- 2B. FLOATING CONTROL BAR MINIMALIS + TUR 3D TERPANDU (Atas Tengah, z-30) -->
    <div
      v-if="!webglError"
      class="pointer-events-none absolute left-1/2 top-3 z-30 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-full border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-md sm:top-3.5 sm:gap-1.5"
    >
      <template v-if="!isTourActive">
        <button
          type="button"
          class="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-sky-600 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-sky-700 sm:px-3.5 sm:py-1.5 sm:text-xs"
          @click="handleStartTour"
        >
          <EduIcon name="play_circle" :filled="true" class="text-[16px]" />
          <span>Tur 3D ({{ tourTerms.length }} Fenomena)</span>
        </button>

        <button
          type="button"
          class="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 sm:px-3.5 sm:py-1.5 sm:text-xs"
          @click="handleResetCamera"
        >
          <EduIcon name="center_focus_strong" class="text-[16px]" />
          <span>Reset Kamera</span>
        </button>
      </template>

      <template v-else>
        <span
          class="whitespace-nowrap rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-800 sm:px-3 sm:text-xs"
        >
          Langkah {{ tourStepIndex + 1 }} / {{ tourTerms.length }}
        </span>

        <button
          type="button"
          class="pointer-events-auto inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 sm:px-3 sm:text-xs"
          @click="goToTourStep(tourStepIndex - 1)"
        >
          <EduIcon name="arrow_back" class="text-[14px]" />
          <span>Sebelumnya</span>
        </button>

        <button
          type="button"
          class="pointer-events-auto inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-sky-700 sm:px-3 sm:text-xs"
          @click="goToTourStep(tourStepIndex + 1)"
        >
          <span>Lanjut</span>
          <EduIcon name="arrow_forward" class="text-[14px]" />
        </button>

        <button
          type="button"
          class="pointer-events-auto inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 sm:px-3 sm:text-xs"
          @click="handleStopTour"
        >
          <EduIcon name="stop_circle" :filled="true" class="text-[15px]" />
          <span>Hentikan Tur</span>
        </button>
      </template>
    </div>

    <!-- 3. OVERLAY SIDEBAR KIRI (Animasi Minimize ke Kiri Atas) -->
    <aside
      aria-label="Daftar Istilah Glosarium Geologi"
      class="absolute inset-x-3 top-14 z-20 flex max-h-[60dvh] origin-top-left flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/92 shadow-xl backdrop-blur-md transition-all duration-300 ease-out md:inset-x-auto md:bottom-4 md:left-4 md:top-4 md:max-h-none md:w-72 xl:w-80"
      :class="
        isLeftVisible
          ? 'pointer-events-auto scale-100 opacity-100'
          : 'pointer-events-none scale-[0.2] opacity-0'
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
            <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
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

    <!-- 4. OVERLAY SIDEBAR KANAN: Detail Istilah Aktif (Desktop: Kanan | Mobile: Bottom Sheet) -->
    <aside
      aria-label="Detail Istilah Glosarium"
      class="absolute bottom-0 left-0 right-0 z-20 flex max-h-[48dvh] flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white/95 shadow-xl backdrop-blur-md transition-all duration-300 ease-out md:bottom-auto md:left-auto md:right-4 md:top-4 md:max-h-[calc(100%-2rem)] md:w-80 md:rounded-2xl xl:w-96"
      :class="
        isRightVisible && activeTerm
          ? 'translate-y-0 opacity-100 md:translate-x-0'
          : 'pointer-events-none translate-y-full opacity-0 md:translate-x-[120%] md:translate-y-0'
      "
    >
      <template v-if="activeTerm">
        <!-- Header Detail -->
        <div class="flex items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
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
              <span>{{ educationStore.has3DVisual(activeTerm) ? 'Objek Visual 3D' : 'Definisi Kamus' }}</span>
            </span>

            <h2 class="mt-2 text-base font-bold leading-snug text-slate-900 sm:text-lg">
              {{ activeTerm.title }}
            </h2>

            <p v-if="activeTerm.synonyms?.length" class="mt-0.5 text-xs text-slate-400">
              {{ activeTerm.synonyms.join(' · ') }}
            </p>
          </div>

          <button
            type="button"
            class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup panel detail"
            @click="handleCloseRightSidebar"
          >
            <EduIcon name="close" class="text-[18px]" />
          </button>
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
            <p class="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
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
        <div class="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 p-3.5 sm:px-5">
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
