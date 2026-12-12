<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import glossaryData from '../../data/glossaryTerms.json'
import { buildGeologyDiorama } from '../../three/buildGeologyDiorama'
import { DEFAULT_OVERVIEW_CAMERA, flyToTarget, killCameraTweens, resetCamera } from '../../three/cameraDirector'
import { createSceneManager } from '../../three/createSceneManager'
import {
  GLOSSARY_TERM_MATCHERS,
  LEVEL_SCENARIO_PRESETS,
  parseVarToSimulationState,
} from '../../three/varSimulationMapper'

const WIND_OPTIONS = [
  { key: 'U', label: 'Utara', angle: -Math.PI * 0.5 },
  { key: 'TL', label: 'Timur Laut', angle: -Math.PI * 0.25 },
  { key: 'T', label: 'Timur', angle: 0 },
  { key: 'TG', label: 'Tenggara', angle: Math.PI * 0.25 },
  { key: 'S', label: 'Selatan', angle: Math.PI * 0.5 },
  { key: 'BD', label: 'Barat Daya', angle: Math.PI * 0.75 },
  { key: 'B', label: 'Barat', angle: Math.PI },
  { key: 'BL', label: 'Barat Laut', angle: -Math.PI * 0.75 },
]

const containerRef = ref(null)
const isWebGLReady = ref(true)

// Default langsung ke Level III (Siaga) agar animasi erupsi langsung terlihat jelas
const activeLevel = ref(3)
const isAnimPlaying = ref(true)
const isAutoEscalating = ref(false)
const activeGlossaryTerm = ref(null)

// Parameter interaktif yang bisa diubah langsung oleh pengguna secara real-time
const ashPercent = ref(65)
const dangerRadiusKm = ref(5)
const windKey = ref('TG')
const hasPyroclasticFlow = ref(true)
const hasLaharRisk = ref(true)
const hasSeismicTremor = ref(true)

// Auto-hide sidebars & responsivitas
const isCompactViewport = () => typeof window !== 'undefined' && window.innerWidth < 1024
const isPanelsHidden = ref(isCompactViewport())
const showRightPanel = ref(!isCompactViewport())

const glossaryMap = new Map((glossaryData?.terms || []).map((term) => [term.id, term]))

const activePreset = computed(
  () => LEVEL_SCENARIO_PRESETS.find((p) => p.level === activeLevel.value) || LEVEL_SCENARIO_PRESETS[2],
)

const baseState = computed(() => parseVarToSimulationState(activePreset.value.varItem))

const activeWind = computed(
  () => WIND_OPTIONS.find((w) => w.key === windKey.value) || WIND_OPTIONS[3],
)

const simState = computed(() => {
  const base = baseState.value
  const ashRatio = Math.max(0, Math.min(1, ashPercent.value / 100))
  const estimatedMeters = Math.round(ashRatio * 2500)
  return {
    ...base,
    ashColumnHeight: Number((0.18 + ashRatio * 1.47).toFixed(2)),
    ashDensity: Number((0.15 + ashRatio * 0.85).toFixed(2)),
    ashHeightLabel: estimatedMeters < 40 ? 'Tipis / Nihil' : `±${estimatedMeters.toLocaleString('id-ID')} m`,
    windDirectionAngle: activeWind.value.angle,
    windDirectionLabel: activeWind.value.label,
    dangerRadiusKm: Number(dangerRadiusKm.value),
    activeHazards: {
      hasPyroclasticFlow: hasPyroclasticFlow.value,
      hasLaharRisk: hasLaharRisk.value,
      hasSeismicTremor: hasSeismicTremor.value,
    },
  }
})

/**
 * Menerapkan preset level (1–4) ke seluruh kontrol parameter interaktif.
 */
function applyLevelPreset(level, withCameraFly = true) {
  activeLevel.value = level
  activeGlossaryTerm.value = null

  const preset = LEVEL_SCENARIO_PRESETS.find((p) => p.level === level)
  if (!preset) return
  const parsed = parseVarToSimulationState(preset.varItem)

  ashPercent.value = Math.round(Math.min(100, Math.max(5, ((parsed.ashColumnHeight - 0.18) / 1.47) * 100)))
  dangerRadiusKm.value = parsed.dangerRadiusKm
  const matchedWind = WIND_OPTIONS.find((w) => w.label.toLowerCase() === parsed.windDirectionLabel.toLowerCase())
  windKey.value = matchedWind ? matchedWind.key : 'TG'
  hasPyroclasticFlow.value = parsed.activeHazards.hasPyroclasticFlow
  hasLaharRisk.value = parsed.activeHazards.hasLaharRisk
  hasSeismicTremor.value = parsed.activeHazards.hasSeismicTremor

  if (withCameraFly) {
    focusSimulationCamera(level)
  }
}

function selectLevel(level) {
  stopAutoEscalation()
  applyLevelPreset(level, true)
  showRightPanel.value = true
  if (isCompactViewport()) {
    isPanelsHidden.value = true
  }
}

/**
 * Memecah teks laporan menjadi segmen aman (tanpa v-html) dengan deteksi istilah glosarium.
 */
function tokenizeGlossaryText(text) {
  if (!text) return []
  const matches = []

  for (const matcher of GLOSSARY_TERM_MATCHERS) {
    if (!glossaryMap.has(matcher.id)) continue
    const re = new RegExp(matcher.regex.source, 'gi')
    let m = re.exec(text)
    while (m !== null) {
      matches.push({ start: m.index, end: m.index + m[0].length, text: m[0], termId: matcher.id })
      m = re.exec(text)
    }
  }

  if (!matches.length) return [{ text, termId: null }]

  matches.sort((a, b) => a.start - b.start || b.end - a.end)
  const nonOverlapping = []
  let cursor = 0
  for (const item of matches) {
    if (item.start >= cursor) {
      nonOverlapping.push(item)
      cursor = item.end
    }
  }

  const segments = []
  let pos = 0
  for (const item of nonOverlapping) {
    if (item.start > pos) segments.push({ text: text.slice(pos, item.start), termId: null })
    segments.push({ text: item.text, termId: item.termId })
    pos = item.end
  }
  if (pos < text.length) segments.push({ text: text.slice(pos), termId: null })
  return segments
}

const visualSegments = computed(() => tokenizeGlossaryText(simState.value.visualText))
const gempaSegments = computed(() => tokenizeGlossaryText(simState.value.gempaText))

function openGlossaryPopover(termId) {
  if (!termId) return
  const found = glossaryMap.get(termId)
  if (!found) return
  activeGlossaryTerm.value = activeGlossaryTerm.value?.id === found.id ? null : found
}

function togglePanels() {
  if (isPanelsHidden.value) {
    isPanelsHidden.value = false
    if (!isCompactViewport()) showRightPanel.value = true
    else showRightPanel.value = false
  } else {
    isPanelsHidden.value = true
    showRightPanel.value = false
  }
}

function toggleRightPanelCompact() {
  if (showRightPanel.value) {
    showRightPanel.value = false
  } else {
    showRightPanel.value = true
    if (isCompactViewport()) isPanelsHidden.value = true
  }
}

// =====================================================================
// Siklus hidup Three.js & Auto-Eskalasi
// =====================================================================

let sceneManager = null
let diorama = null
let escalationTimerId = 0
let animElapsed = 0
let lastFrameElapsed = 0

function syncDioramaToSimState(state) {
  if (!diorama || !state) return
  diorama.applySimulationState(state)

  if (sceneManager?.lights) {
    const g = state.magmaGlowIntensity || 1
    if (sceneManager.lights.craterLight) sceneManager.lights.craterLight.intensity = 10 * g
    if (sceneManager.lights.magmaLight) sceneManager.lights.magmaLight.intensity = 12 * g
  }
}

function focusSimulationCamera(level) {
  if (!sceneManager) return
  const camPos =
    level >= 4
      ? { x: -3.5, y: 15.0, z: 24.0 }
      : level === 3
        ? { x: -2.2, y: 14.5, z: 23.0 }
        : level === 2
          ? { x: 1.8, y: 14.8, z: 23.5 }
          : { x: 3.0, y: 15.8, z: 25.0 }
  flyToTarget(sceneManager.camera, sceneManager.controls, camPos, { x: 0, y: 2.2, z: -0.5 }, {
    resumeAutoRotate: false,
  })
}

function stopAutoEscalation() {
  if (escalationTimerId) {
    window.clearInterval(escalationTimerId)
    escalationTimerId = 0
  }
  isAutoEscalating.value = false
}

function toggleAutoEscalation() {
  if (isAutoEscalating.value) {
    stopAutoEscalation()
    return
  }
  isAnimPlaying.value = true
  isAutoEscalating.value = true
  applyLevelPreset(1, true)
  let nextLevel = 2
  escalationTimerId = window.setInterval(() => {
    applyLevelPreset(nextLevel, true)
    nextLevel = nextLevel >= 4 ? 1 : nextLevel + 1
  }, 4500)
}

function handleResetCamera() {
  if (!sceneManager) return
  resetCamera(sceneManager.camera, sceneManager.controls, { resumeAutoRotate: true })
}

function handleKeydown(e) {
  if (e.key === 'Escape') {
    if (activeGlossaryTerm.value) activeGlossaryTerm.value = null
    else handleResetCamera()
  }
}

watch(simState, (nextState) => {
  syncDioramaToSimState(nextState)
})

onMounted(() => {
  applyLevelPreset(3, false)

  if (!containerRef.value) return
  try {
    sceneManager = createSceneManager(containerRef.value)
    diorama = buildGeologyDiorama()
    sceneManager.scene.add(diorama.group)

    sceneManager.camera.position.set(
      DEFAULT_OVERVIEW_CAMERA.camPos.x,
      DEFAULT_OVERVIEW_CAMERA.camPos.y,
      DEFAULT_OVERVIEW_CAMERA.camPos.z,
    )
    sceneManager.controls.target.set(
      DEFAULT_OVERVIEW_CAMERA.targetPos.x,
      DEFAULT_OVERVIEW_CAMERA.targetPos.y,
      DEFAULT_OVERVIEW_CAMERA.targetPos.z,
    )
    sceneManager.controls.autoRotate = true
    sceneManager.controls.autoRotateSpeed = 0.35
    sceneManager.controls.update()

    // Auto-hide sidebars saat pengguna mulai memutar/zoom diorama 3D
    sceneManager.controls.addEventListener('start', () => {
      if (!isPanelsHidden.value || showRightPanel.value) {
        isPanelsHidden.value = true
        showRightPanel.value = false
      }
    })

    syncDioramaToSimState(simState.value)

    sceneManager.start((elapsedTime) => {
      const dt = Math.min(Math.max(elapsedTime - lastFrameElapsed, 0), 0.05)
      lastFrameElapsed = elapsedTime
      if (isAnimPlaying.value) {
        animElapsed += dt
        diorama?.update(animElapsed, null)
      }
    })
  } catch (err) {
    console.error('[SimulationStage3D] WebGL gagal diinisialisasi:', err)
    isWebGLReady.value = false
  }

  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  stopAutoEscalation()
  window.removeEventListener('keydown', handleKeydown)
  if (sceneManager) {
    killCameraTweens(sceneManager.camera, sceneManager.controls)
  }
  diorama?.dispose()
  sceneManager?.dispose()
  diorama = null
  sceneManager = null
})
</script>

<template>
  <section
    class="relative h-[calc(100dvh-52px)] min-h-[480px] w-full overflow-hidden bg-[#e0f2fe] text-slate-900 select-none"
    aria-label="Simulasi Aktivitas Gunung Api 3D"
  >
    <!-- Lapisan 1: Kanvas 3D Penuh -->
    <div ref="containerRef" class="absolute inset-0 h-full w-full" />

    <!-- Fallback jika WebGL tidak tersedia -->
    <div
      v-if="!isWebGLReady"
      class="absolute inset-0 z-10 flex items-center justify-center bg-slate-50/95 p-6 text-center"
    >
      <div class="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-lg">
        <h2 class="text-base font-bold text-slate-900">Tampilan 3D Tidak Tersedia</h2>
        <p class="mt-2 text-sm text-slate-600">
          Browser Anda tidak mendukung WebGL. Gunakan browser modern untuk melihat animasi simulasi
          gunung api 3D.
        </p>
      </div>
    </div>

    <!-- Lapisan 2: Top-Center Floating Control Bar -->
    <div
      class="pointer-events-none absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 px-2"
    >
      <div
        class="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/92 px-2 py-1.5 shadow-lg backdrop-blur-md"
      >
        <button
          type="button"
          class="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition"
          :class="
            isPanelsHidden && !showRightPanel
              ? 'bg-sky-600 text-white hover:bg-sky-700'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          "
          @click="togglePanels"
        >
          <span>{{ isPanelsHidden && !showRightPanel ? 'Tampilkan Panel' : 'Mode Fokus 3D' }}</span>
        </button>

        <button
          type="button"
          class="flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition"
          :class="
            isAnimPlaying
              ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
          "
          @click="isAnimPlaying = !isAnimPlaying"
        >
          <span>{{ isAnimPlaying ? 'Jeda' : 'Lanjut' }}</span>
        </button>

        <button
          type="button"
          class="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 lg:hidden"
          :class="{ 'bg-sky-100 text-sky-800': showRightPanel }"
          @click="toggleRightPanelCompact"
        >
          <span>Info Level</span>
        </button>

        <button
          type="button"
          class="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
          title="Reset Kamera (Esc)"
          @click="handleResetCamera"
        >
          <span class="hidden sm:inline">Reset Kamera</span>
          <span class="sm:hidden">Reset</span>
        </button>
      </div>
    </div>

    <!-- Lapisan 3: Overlay Sidebar Kiri (Kontrol Simulasi Level I–IV & Parameter 3D) -->
    <aside
      class="absolute inset-x-3 bottom-3 z-20 flex max-h-[50dvh] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/92 shadow-xl backdrop-blur-md transition-all duration-300 md:inset-x-auto md:top-4 md:bottom-4 md:left-4 md:max-h-none md:w-72 xl:w-80"
      :class="
        isPanelsHidden
          ? 'pointer-events-none translate-y-6 opacity-0 md:translate-y-0 md:-translate-x-6'
          : 'pointer-events-auto translate-y-0 opacity-100 md:translate-x-0'
      "
    >
      <!-- Header Sidebar Kiri -->
      <div class="border-b border-slate-200/80 px-4 pt-3.5 pb-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h1 class="text-sm font-bold tracking-tight text-slate-900">Simulasi Gunung Api</h1>
            <p class="text-[11px] text-slate-500">Eksplorasi Interaktif Level I–IV</p>
          </div>
          <span
            class="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold"
            :class="simState.badgeClass"
          >
            Lv {{ simState.statusLevel }}
          </span>
        </div>

        <!-- Tombol Auto-Simulasi Eskalasi -->
        <button
          type="button"
          class="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition"
          :class="
            isAutoEscalating
              ? 'bg-rose-600 text-white hover:bg-rose-700'
              : 'bg-sky-600 text-white hover:bg-sky-700'
          "
          @click="toggleAutoEscalation"
        >
          <span>{{ isAutoEscalating ? 'Hentikan Eskalasi Otomatis' : 'Putar Simulasi Level I → IV' }}</span>
        </button>
      </div>

      <!-- Konten Scrollable Sidebar Kiri -->
      <div class="flex-1 space-y-4 overflow-y-auto px-3.5 py-3">
        <!-- 4 Preset Level Aktivitas -->
        <div>
          <p class="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            Tingkat Aktivitas (PVMBG)
          </p>
          <div class="mt-1.5 grid grid-cols-2 gap-1.5">
            <button
              v-for="preset in LEVEL_SCENARIO_PRESETS"
              :key="preset.code"
              type="button"
              class="rounded-xl border px-2.5 py-2 text-left transition"
              :class="
                activeLevel === preset.level
                  ? 'border-sky-500 bg-sky-50/90 shadow-xs'
                  : 'border-slate-200/80 bg-white hover:border-slate-300'
              "
              @click="selectLevel(preset.level)"
            >
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-bold text-slate-900">{{ preset.shortLabel }}</span>
                <span
                  class="h-2 w-2 rounded-full"
                  :class="parseVarToSimulationState(preset.varItem).dotClass"
                />
              </div>
              <p class="text-[11px] font-medium text-slate-600">{{ preset.title }}</p>
            </button>
          </div>
        </div>

        <!-- Kontrol Parameter Visual 3D -->
        <div class="space-y-3 border-t border-slate-200/80 pt-3">
          <p class="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            Kontrol Animasi 3D
          </p>

          <!-- Slider Tinggi Kolom Abu -->
          <div>
            <div class="flex items-center justify-between text-[11px]">
              <span class="font-semibold text-slate-700">Kolom Abu Vulkanik</span>
              <span class="font-bold text-sky-700">{{ simState.ashHeightLabel }}</span>
            </div>
            <input
              v-model.number="ashPercent"
              type="range"
              min="0"
              max="100"
              step="5"
              class="mt-1 w-full accent-sky-600"
            />
          </div>

          <!-- Slider Radius KRB -->
          <div>
            <div class="flex items-center justify-between text-[11px]">
              <span class="font-semibold text-slate-700">Cincin Radius KRB</span>
              <span class="font-bold text-sky-700">{{ dangerRadiusKm }} km</span>
            </div>
            <input
              v-model.number="dangerRadiusKm"
              type="range"
              min="0.5"
              max="8"
              step="0.5"
              class="mt-1 w-full accent-sky-600"
            />
          </div>

          <!-- Arah Angin -->
          <div>
            <div class="flex items-center justify-between text-[11px]">
              <span class="font-semibold text-slate-700">Arah Sebaran Angin</span>
              <span class="font-bold text-slate-800">{{ activeWind.label }}</span>
            </div>
            <div class="mt-1.5 grid grid-cols-4 gap-1">
              <button
                v-for="w in WIND_OPTIONS"
                :key="w.key"
                type="button"
                class="rounded-lg border py-1 text-[10px] font-bold transition"
                :class="
                  windKey === w.key
                    ? 'border-sky-500 bg-sky-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                "
                @click="windKey = w.key"
              >
                {{ w.key }}
              </button>
            </div>
          </div>

          <!-- Toggle Fenomena Bahaya -->
          <div class="space-y-1.5">
            <label
              class="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs"
            >
              <span class="font-semibold text-slate-700">Awan Panas Guguran</span>
              <input v-model="hasPyroclasticFlow" type="checkbox" class="h-4 w-4 accent-orange-600" />
            </label>
            <label
              class="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs"
            >
              <span class="font-semibold text-slate-700">Aliran Lahar Hujan</span>
              <input v-model="hasLaharRisk" type="checkbox" class="h-4 w-4 accent-amber-600" />
            </label>
            <label
              class="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs"
            >
              <span class="font-semibold text-slate-700">Getaran Tremor Seismik</span>
              <input v-model="hasSeismicTremor" type="checkbox" class="h-4 w-4 accent-rose-600" />
            </label>
          </div>
        </div>
      </div>
    </aside>

    <!-- Lapisan 4: Overlay Sidebar Kanan (Edukasi Level & Glosarium Kontekstual, tinggi adaptif konten) -->
    <aside
      class="absolute inset-x-3 bottom-3 z-20 flex max-h-[50dvh] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xl backdrop-blur-md transition-all duration-300 md:inset-x-auto md:top-4 md:right-4 md:bottom-auto md:max-h-[calc(100%-2rem)] md:w-80 xl:w-96"
      :class="
        !showRightPanel
          ? 'pointer-events-none translate-y-6 opacity-0 md:translate-y-0 md:translate-x-6'
          : 'pointer-events-auto translate-y-0 opacity-100 md:translate-x-0'
      "
    >
      <!-- Header Info -->
      <div class="flex items-start justify-between gap-2 border-b border-slate-200/80 px-4 pt-3.5 pb-3">
        <div class="min-w-0">
          <span
            class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
            :class="simState.badgeClass"
          >
            <span class="h-1.5 w-1.5 rounded-full" :class="simState.dotClass" />
            {{ simState.statusRaw }}
          </span>
          <h2 class="mt-1 truncate text-base font-bold text-slate-900">
            {{ activePreset.shortLabel }} — {{ activePreset.title }}
          </h2>
          <p class="text-[11px] text-slate-500">{{ activePreset.summary }}</p>
        </div>

        <button
          type="button"
          class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          aria-label="Tutup panel info"
          @click="showRightPanel = false"
        >
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Isi Scrollable -->
      <div class="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5 text-xs">
        <!-- Popover Inline Definisi Glosarium -->
        <div
          v-if="activeGlossaryTerm"
          class="rounded-xl border border-sky-200 bg-sky-50/95 p-3 shadow-xs"
        >
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="text-[10px] font-bold tracking-wider text-sky-700 uppercase">
                Glosarium Kebencanaan
              </span>
              <h3 class="text-xs font-bold text-slate-900">{{ activeGlossaryTerm.title }}</h3>
            </div>
            <button
              type="button"
              class="rounded p-0.5 text-slate-400 hover:bg-sky-100 hover:text-slate-700"
              aria-label="Tutup definisi"
              @click="activeGlossaryTerm = null"
            >
              ✕
            </button>
          </div>
          <p class="mt-1.5 text-[11px] leading-relaxed text-slate-700">
            {{ activeGlossaryTerm.definition }}
          </p>
          <p v-if="activeGlossaryTerm.reference" class="mt-1.5 text-[10px] italic text-slate-500">
            Sumber: {{ activeGlossaryTerm.reference }}
          </p>
        </div>

        <!-- Karakteristik Visual -->
        <div>
          <div class="flex items-center justify-between">
            <p class="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              Karakteristik Visual
            </p>
            <span class="text-[10px] text-sky-600">Klik istilah bergaris bawah</span>
          </div>
          <p class="mt-1 leading-relaxed text-slate-700">
            <template v-for="(seg, idx) in visualSegments" :key="`v-${idx}`">
              <button
                v-if="seg.termId"
                type="button"
                class="inline cursor-pointer rounded bg-sky-50 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2 transition hover:bg-sky-100"
                @click="openGlossaryPopover(seg.termId)"
              >
                {{ seg.text }}
              </button>
              <span v-else>{{ seg.text }}</span>
            </template>
          </p>
        </div>

        <!-- Karakteristik Kegempaan -->
        <div>
          <p class="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            Aktivitas Kegempaan
          </p>
          <p class="mt-1 leading-relaxed text-slate-700">
            <template v-for="(seg, idx) in gempaSegments" :key="`g-${idx}`">
              <button
                v-if="seg.termId"
                type="button"
                class="inline cursor-pointer rounded bg-sky-50 px-1 font-semibold text-sky-700 underline decoration-sky-400 decoration-dotted underline-offset-2 transition hover:bg-sky-100"
                @click="openGlossaryPopover(seg.termId)"
              >
                {{ seg.text }}
              </button>
              <span v-else>{{ seg.text }}</span>
            </template>
          </p>
        </div>

        <!-- Rekomendasi Kesiapsiagaan -->
        <div v-if="simState.recommendationsList.length">
          <p class="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            Langkah Kesiapsiagaan
          </p>
          <ul class="mt-1.5 space-y-1.5">
            <li
              v-for="(rec, idx) in simState.recommendationsList"
              :key="`rec-${idx}`"
              class="flex gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700"
            >
              <span class="font-bold text-slate-400">{{ idx + 1 }}.</span>
              <span>{{ rec }}</span>
            </li>
          </ul>
        </div>
      </div>
    </aside>
  </section>
</template>
