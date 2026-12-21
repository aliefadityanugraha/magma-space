<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { createSceneManager } from '@/features/education/three/createSceneManager'
import { buildGeologyDiorama } from '@/features/education/three/buildGeologyDiorama'
import {
  DEFAULT_OVERVIEW_CAMERA,
  adjustForMobileViewport,
} from '@/features/education/three/cameraDirector'

const HAZARD_CYCLE_STAGES = [
  {
    // Kondisi 1: Semua Fenomena Aktif (Gunung Api + Longsor + Gempa & Tsunami)
    mode: 'glossary',
    state: null,
    eqPreview: {
      isTsunami: true,
      tsunamiWaveHeight: 1.3,
      hasLiquefaction: false,
      shakeAmplitude: 0.015,
      waveFrequency: 1.4,
    },
  },
  {
    // Kondisi 2: Gunung Api Awas (Erupsi penuh, lava pijar, awan panas, lahar)
    mode: 'volcano',
    state: {
      statusLevel: 4,
      hasPlume: true,
      ashDensity: 0.95,
      plumeHeightMeters: 1400,
      magmaGlowIntensity: 2.4,
      windDirectionAngle: 0.35,
      ashColorHex: 0x94a3b8,
      hasLavaGlow: true,
      hasPyroclasticFlow: true,
      hasLaharRisk: true,
      hasExplicitRadius: true,
      radiusKm: 6,
      windSpeed: 0.8,
      windDirDeg: 245,
      seismicIntensity: 0.85,
      activeHazards: {
        hasLavaGlow: true,
        hasPyroclasticFlow: true,
        hasLaharRisk: true,
      },
    },
  },
  {
    // Kondisi 3: Gempa Bumi & Tsunami (Gelombang tsunami, likuefaksi & getaran)
    mode: 'earthquake',
    state: {
      statusLevel: 4,
      isTsunami: true,
      tsunamiWaveHeight: 1.5,
      hasLiquefaction: true,
      shakeAmplitude: 0.03,
      waveFrequency: 1.8,
    },
  },
  {
    // Kondisi 4: Gerakan Tanah (Longsor aktif & hujan)
    mode: 'landslide',
    state: {
      statusLevel: 3,
      slopeMotion: 'moving',
      isRainTriggered: true,
      rainIntensity: 0.58,
      slideSpeed: 0.85,
      slideVolume: 0.85,
      groundSaturation: 0.72,
      zoneColorHex: 0xef4444,
    },
  },
]

const containerRef = ref(null)
const loadFailed = ref(false)

let sceneManager = null
let diorama = null
let cycleTimer = null
let resumeRotateTimer = null
let currentStageIdx = 0

function applyStage(idx) {
  if (!diorama || !sceneManager) return
  const stage = HAZARD_CYCLE_STAGES[idx % HAZARD_CYCLE_STAGES.length]
  diorama.applyHazardState(stage.mode, stage.state)
}

function updateHeroCameraFraming() {
  if (!sceneManager || typeof window === 'undefined') return
  const { cam, target } = adjustForMobileViewport(
    DEFAULT_OVERVIEW_CAMERA.camPos,
    DEFAULT_OVERVIEW_CAMERA.targetPos,
  )
  const zoomScale = 0.88
  sceneManager.camera.position.set(cam.x * zoomScale, cam.y * zoomScale - 0.35, cam.z * zoomScale)
  // Arahkan target sedikit lebih rendah agar gunung naik tepat di tengah vertikal layar
  sceneManager.controls.target.set(target.x, target.y - 0.85, target.z)
  sceneManager.controls.update()
}

function handleControlsEnd() {
  if (resumeRotateTimer) window.clearTimeout(resumeRotateTimer)
  resumeRotateTimer = window.setTimeout(() => {
    if (sceneManager?.controls) {
      sceneManager.controls.autoRotate = true
    }
  }, 2200)
}

onMounted(() => {
  const el = containerRef.value
  if (!el || typeof window === 'undefined') return

  try {
    const isMobile = window.innerWidth < 768
    // Kualitas penuh + latar transparan murni (alpha: true) agar menyatu langsung tanpa kotak
    sceneManager = createSceneManager(el, {
      initialQuality: 'tinggi',
      transparentBackground: true,
    })
    diorama = buildGeologyDiorama({ isMobile })
    sceneManager.scene.add(diorama.group)

    // Hilangkan lantai garis-garis melingkar & kotak biru lapisan jenuh air di sisi depan
    if (diorama.group.children[0]) {
      diorama.group.children[0].visible = false
    }
    diorama.group.traverse((obj) => {
      if (
        obj.isMesh &&
        obj.geometry?.type === 'BoxGeometry' &&
        obj.material?.color?.getHex?.() === 0x0ea5e9
      ) {
        obj.visible = false
      }
    })

    updateHeroCameraFraming()
    sceneManager.controls.enableZoom = false
    sceneManager.controls.enablePan = false
    sceneManager.controls.autoRotate = true
    sceneManager.controls.autoRotateSpeed = 0.85
    sceneManager.controls.addEventListener('end', handleControlsEnd)
    sceneManager.controls.update()

    window.addEventListener('resize', updateHeroCameraFraming, { passive: true })

    applyStage(0)

    sceneManager.start((_delta, elapsed) => {
      diorama.update(elapsed, null)
    })

    cycleTimer = window.setInterval(() => {
      currentStageIdx = (currentStageIdx + 1) % HAZARD_CYCLE_STAGES.length
      applyStage(currentStageIdx)
    }, 15000)
  } catch {
    loadFailed.value = true
  }
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', updateHeroCameraFraming)
  }
  if (resumeRotateTimer) {
    window.clearTimeout(resumeRotateTimer)
    resumeRotateTimer = null
  }
  if (cycleTimer) {
    window.clearInterval(cycleTimer)
    cycleTimer = null
  }
  if (sceneManager) {
    try {
      sceneManager.controls?.removeEventListener('end', handleControlsEnd)
      sceneManager.dispose()
    } catch {
      // Abaikan error saat cleanup
    }
    sceneManager = null
    diorama = null
  }
})
</script>

<template>
  <div class="relative w-full overflow-hidden">
    <div
      ref="containerRef"
      aria-label="Diorama 3D interaktif kebencanaan geologi yang dapat diputar"
      class="h-[380px] w-full cursor-grab touch-pan-y active:cursor-grabbing sm:h-[480px] lg:h-[calc(100dvh-5.5rem)]"
    />

    <div
      v-if="loadFailed"
      class="flex h-[380px] items-center justify-center p-6 text-center text-xs text-[#57534E] sm:h-[480px] lg:h-[calc(100dvh-5.5rem)]"
    >
      Pratinjau 3D tidak tersedia pada perangkat ini.
    </div>
  </div>
</template>
