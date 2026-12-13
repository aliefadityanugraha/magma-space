<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import * as THREE from 'three'
import gsap from 'gsap'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import bagData from '../../data/emergencyBagItems.json'
import EduIcon from '../EduIcon.vue'
import { buildUniversalBag3D } from '../../three/buildUniversalBag3D'
import {
  BAG_MODE_CAMERAS,
  animateSequentialPack,
  focusItemInMode,
  killAllBagTweens,
  resetModeCamera,
  transitionToMode,
} from '../../three/bagCameraDirector'

const STORAGE_KEY = 'magma_tsb_packed_items'

const VIEW_MODES = [
  { id: 'CLOSED', label: 'Tampilan Luar', icon: 'backpack' },
  { id: 'INTERIOR_POV', label: 'POV Isi Tas', icon: 'inventory_2' },
  { id: 'EXPLODED_VIEW', label: 'Breakdown Isi', icon: 'hub' },
]

const PRIORITY_FILTERS = [
  {
    id: 'ALL',
    label: 'Semua (11)',
    icon: 'backpack',
    colorHex: 0x0284c7,
    ids: [],
  },
  {
    id: 'ERUPSI',
    label: 'Prioritas Erupsi',
    icon: 'volcano',
    colorHex: 0xf97316,
    ids: ['masker', 'air-mineral', 'alat-penerangan', 'dokumen-berharga'],
  },
  {
    id: 'GEMPA',
    label: 'Prioritas Gempa',
    icon: 'earthquake',
    colorHex: 0x0284c7,
    ids: ['peluit', 'p3k-obat', 'ponsel-powerbank', 'makanan-tahan-lama'],
  },
]

const COMPARTMENT_FILTERS = [
  { id: 'ALL', label: 'Semua' },
  { id: 'UTAMA', label: 'Utama' },
  { id: 'SEKAT_DALAM', label: 'Sekat Dalam' },
  { id: 'SAKU_DEPAN', label: 'Saku Depan' },
]

const items = Array.isArray(bagData?.items) ? bagData.items : []
const viewMode = ref('EXPLODED_VIEW') // 'CLOSED' | 'INTERIOR_POV' | 'EXPLODED_VIEW'
const lastOpenMode = ref('EXPLODED_VIEW')
const activeItemId = ref(null)
const packedIds = ref([])
const searchQuery = ref('')
const compartmentFilter = ref('ALL')
const priorityFilter = ref('ALL') // 'ALL' | 'ERUPSI' | 'GEMPA'
const isPackingAnimating = ref(false)
const webglError = ref(null)

// Kontrol visibilitas overlay sidebar (auto-hide saat user drag/zoom 3D)
const isLeftVisible = ref(true)
const isRightVisible = ref(false)
const isSheetCollapsed = ref(false)
const hoveredItem = ref(null)
const tooltipPos = ref({ x: 0, y: 0 })

const canvasHostRef = ref(null)

let scene = null
let camera = null
let renderer = null
let labelRenderer = null
let envRenderTarget = null
let controls = null
let bagRig = null
let resizeObserver = null
let frameId = null
let hoverRafId = null
let lastMoveEvent = null
let hoveredItemId = null
let removeControlsStart = null
const itemEntryMap = new Map() // itemId -> bagRig entry (O(1) lookup)
const labelMap = new Map() // itemId -> { object, wrapper, button, dot, entry, onClick }

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
const _worldPos = new THREE.Vector3()
const _toCam = new THREE.Vector3()
const _frontNormal = new THREE.Vector3(0, 0.2, 1).normalize()
let pointerDown = { x: 0, y: 0 }

const activeItem = computed(() => {
  if (!activeItemId.value) return null
  return items.find((it) => it.id === activeItemId.value) || null
})

const activePriorityMeta = computed(
  () => PRIORITY_FILTERS.find((p) => p.id === priorityFilter.value) || PRIORITY_FILTERS[0],
)
const activePrioritySet = computed(() => new Set(activePriorityMeta.value.ids || []))
const packedIdSet = computed(() => new Set(packedIds.value))

const filteredItems = computed(() => {
  const q = String(searchQuery.value || '')
    .trim()
    .toLowerCase()
  const comp = compartmentFilter.value || 'ALL'
  const prioIds = activePriorityMeta.value.ids || []

  return items.filter((item) => {
    if (prioIds.length && !prioIds.includes(item.id)) return false
    if (comp !== 'ALL' && item.compartmentGroup !== comp) return false
    if (!q) return true
    return (
      item.title?.toLowerCase().includes(q) ||
      item.compartment?.toLowerCase().includes(q) ||
      item.description?.toLowerCase().includes(q)
    )
  })
})

const packedCount = computed(() => packedIds.value.length)
const progressPercent = computed(() =>
  items.length ? Math.round((packedCount.value / items.length) * 100) : 0,
)
const isActivePacked = computed(() =>
  Boolean(activeItemId.value && packedIds.value.includes(activeItemId.value)),
)

function isCompactViewport() {
  return typeof window !== 'undefined' && window.innerWidth < 768
}

function computeResponsiveFov(width, height) {
  const aspect = width / Math.max(height, 1)
  if (aspect >= 1.15) return 42
  const t = Math.min(1, Math.max(0, (1.15 - aspect) / 0.65))
  return 42 + t * 22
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

function setMode(nextMode) {
  if (!nextMode) return
  viewMode.value = nextMode
  if (nextMode !== 'CLOSED') {
    lastOpenMode.value = nextMode
  }
  activeItemId.value = null
  isRightVisible.value = false
  clearHoverState()

  if (controls) {
    controls.autoRotate = nextMode === 'CLOSED'
  }
  transitionToMode(nextMode, bagRig, camera, controls)
  syncLabels()
}

function focusItem(item, { fromSidebar = false } = {}) {
  if (!item) return

  // Jika tas masih tertutup, buka ke mode terbuka terakhir terlebih dahulu
  if (viewMode.value === 'CLOSED') {
    const targetOpenMode = lastOpenMode.value || 'EXPLODED_VIEW'
    viewMode.value = targetOpenMode
    if (controls) controls.autoRotate = false
    transitionToMode(targetOpenMode, bagRig, camera, controls)
  }

  activeItemId.value = item.id
  isRightVisible.value = true
  isSheetCollapsed.value = false
  if (isCompactViewport()) {
    isLeftVisible.value = false
  }

  if (controls) controls.autoRotate = false
  focusItemInMode(item, viewMode.value, bagRig, camera, controls)
  syncLabels()
}

function handleCloseDetail() {
  activeItemId.value = null
  isRightVisible.value = false
  isSheetCollapsed.value = false
  resetModeCamera(viewMode.value, bagRig, camera, controls)
  syncLabels()
}

function setPriorityFilter(nextId) {
  priorityFilter.value = nextId || 'ALL'
  if (viewMode.value === 'CLOSED' && nextId !== 'ALL') {
    setMode('EXPLODED_VIEW')
  } else {
    syncLabels()
  }
}

function handleSimulatePack() {
  if (!bagRig || !camera || !controls) return
  isPackingAnimating.value = true
  viewMode.value = 'INTERIOR_POV'
  lastOpenMode.value = 'INTERIOR_POV'
  activeItemId.value = null
  isRightVisible.value = false
  clearHoverState()
  controls.autoRotate = false

  animateSequentialPack(bagRig, camera, controls, () => {
    isPackingAnimating.value = false
    syncLabels()
  })
  syncLabels()
}

function handleResetCamera() {
  isPackingAnimating.value = false
  activeItemId.value = null
  isRightVisible.value = false
  resetModeCamera(viewMode.value, bagRig, camera, controls)
  syncLabels()
}

function handleStepItem(delta) {
  const list = filteredItems.value.length ? filteredItems.value : items
  if (!list.length) return
  const idx = list.findIndex((it) => it.id === activeItemId.value)
  const nextIdx = idx < 0 ? 0 : (((idx + delta) % list.length) + list.length) % list.length
  focusItem(list[nextIdx], { fromSidebar: false })
}

function handleTogglePack(itemId) {
  if (!itemId) return
  if (packedIds.value.includes(itemId)) {
    packedIds.value = packedIds.value.filter((id) => id !== itemId)
  } else {
    packedIds.value = [...packedIds.value, itemId]
  }
  syncLabels()
}

function handleResetPacked() {
  packedIds.value = []
  syncLabels()
}

function createPinLabel(entry) {
  // Wrapper luar milik CSS2DRenderer agar hover/scale/opacity pada tombol tidak menggeser koordinat
  const wrapper = document.createElement('div')
  wrapper.style.pointerEvents = 'none'

  const button = document.createElement('button')
  button.type = 'button'
  button.style.pointerEvents = 'auto'
  button.style.transition =
    'opacity 0.25s ease, transform 0.22s ease, background-color 0.15s ease, border-color 0.15s ease'
  button.className =
    'flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300 bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-slate-800 shadow-sm hover:scale-105 hover:border-sky-600 sm:px-2.5 sm:py-1 sm:text-[11px]'

  const dot = document.createElement('span')
  dot.className =
    'inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold'

  const text = document.createElement('span')
  text.className = 'max-w-[115px] truncate sm:max-w-none'
  text.textContent = entry.item.title

  button.appendChild(dot)
  button.appendChild(text)
  wrapper.appendChild(button)

  const onClick = (event) => {
    event.stopPropagation()
    focusItem(entry.item, { fromSidebar: false })
  }
  button.addEventListener('click', onClick)

  const object = new CSS2DObject(wrapper)
  object.position.set(0, 0.56, 0.14)
  entry.group.add(object)

  return { object, wrapper, button, dot, entry, onClick }
}

/**
 * Menyelaraskan tampilan label + oklusi 3D (memudarkan label saat kamera berputar ke belakang tas).
 */
function updateLabelOcclusion() {
  if (!camera) return
  const mode = viewMode.value
  const currentId = activeItemId.value

  labelMap.forEach(({ object, button }, itemId) => {
    const isSelected = currentId === itemId
    const modeAllows =
      mode === 'EXPLODED_VIEW' || (mode === 'INTERIOR_POV' && (!currentId || isSelected))

    let occluded = !modeAllows
    if (!occluded && !isSelected) {
      object.getWorldPosition(_worldPos)
      _toCam.subVectors(camera.position, _worldPos).normalize()
      // Di mode INTERIOR_POV, sembunyikan label saat melihat dari belakang tas
      const dotThreshold = mode === 'INTERIOR_POV' ? 0.12 : -0.18
      if (_toCam.dot(_frontNormal) < dotThreshold) {
        occluded = true
      }
    }

    const nextState = occluded ? 'hidden' : isSelected ? 'active' : 'visible'
    if (button.dataset.occState === nextState) return
    button.dataset.occState = nextState

    if (occluded) {
      button.style.opacity = '0'
      button.style.pointerEvents = 'none'
      button.style.transform = 'scale(0.85)'
    } else {
      button.style.opacity = '1'
      button.style.pointerEvents = 'auto'
      button.style.transform = isSelected ? 'scale(1.06)' : ''
    }
  })
}

function syncLabels() {
  const packedSet = packedIdSet.value
  const prioSet = activePrioritySet.value
  const hasPrio = prioSet.size > 0
  const mode = viewMode.value
  const currentId = activeItemId.value

  labelMap.forEach(({ object, wrapper, button, dot }, itemId) => {
    const isSelected = currentId === itemId
    const isPriority = hasPrio && prioSet.has(itemId)
    const show = mode !== 'CLOSED'

    object.visible = show
    wrapper.style.display = show ? 'block' : 'none'
    object.position.set(0, mode === 'EXPLODED_VIEW' ? 0.62 : 0.38, 0.14)

    const isPacked = packedSet.has(itemId)
    dot.textContent = isPacked ? '✓' : '•'
    dot.style.backgroundColor = isPacked ? '#059669' : isPriority ? '#f97316' : '#e2e8f0'
    dot.style.color = isPacked || isPriority ? '#ffffff' : '#334155'

    button.style.borderColor = isSelected
      ? '#0284c7'
      : isPriority
        ? '#f97316'
        : isPacked
          ? '#10b981'
          : ''
    button.style.backgroundColor = isSelected
      ? '#f0f9ff'
      : isPriority
        ? '#fff7ed'
        : isPacked
          ? '#ecfdf5'
          : ''
    // Paksa re-evaluasi oklusi
    delete button.dataset.occState
  })

  updateLabelOcclusion()
}

function updatePointerFromEvent(event) {
  const rect = renderer.domElement.getBoundingClientRect()
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
  return rect
}

function clearHoverState() {
  if (hoverRafId !== null) {
    window.cancelAnimationFrame(hoverRafId)
    hoverRafId = null
  }
  if (hoveredItemId) {
    const prev = itemEntryMap.get(hoveredItemId)
    if (prev && hoveredItemId !== activeItemId.value) {
      gsap.to(prev.group.scale, { x: 1, y: 1, z: 1, duration: 0.22, ease: 'power2.out' })
    }
  }
  hoveredItemId = null
  hoveredItem.value = null
}

function runHoverRaycast() {
  hoverRafId = null
  const event = lastMoveEvent
  if (!event || viewMode.value === 'CLOSED' || !renderer || !camera || !bagRig) {
    if (hoveredItemId) clearHoverState()
    return
  }

  const rect = updatePointerFromEvent(event)
  raycaster.setFromCamera(pointer, camera)
  const hits = raycaster.intersectObjects(bagRig.clickableMeshes, false)
  const nextId = hits.length > 0 ? hits[0].object.userData?.itemId : null

  if (nextId) {
    tooltipPos.value = {
      x: event.clientX - rect.left + 14,
      y: event.clientY - rect.top - 12,
    }
  }

  if (nextId === hoveredItemId) return

  if (hoveredItemId) {
    const prev = itemEntryMap.get(hoveredItemId)
    if (prev && hoveredItemId !== activeItemId.value) {
      gsap.to(prev.group.scale, { x: 1, y: 1, z: 1, duration: 0.22, ease: 'power2.out' })
    }
  }

  hoveredItemId = nextId
  if (nextId) {
    const entry = itemEntryMap.get(nextId)
    hoveredItem.value = entry?.item || null
    if (entry && nextId !== activeItemId.value) {
      gsap.to(entry.group.scale, { x: 1.08, y: 1.08, z: 1.08, duration: 0.22, ease: 'power2.out' })
    }
  } else {
    hoveredItem.value = null
  }
}

function handlePointerMove(event) {
  // Lewati hover raycasting pada layar sentuh agar bebas beban CPU di mobile
  if (event.pointerType === 'touch') return
  lastMoveEvent = event
  if (hoverRafId === null) {
    hoverRafId = window.requestAnimationFrame(runHoverRaycast)
  }
}

function handlePointerDown(event) {
  pointerDown = { x: event.clientX, y: event.clientY }
}

function handlePointerUp(event) {
  if (viewMode.value === 'CLOSED' || !renderer || !camera || !bagRig) return
  if (Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 6) return

  updatePointerFromEvent(event)
  raycaster.setFromCamera(pointer, camera)
  const hits = raycaster.intersectObjects(bagRig.clickableMeshes, false)
  if (hits.length > 0) {
    const id = hits[0].object.userData?.itemId
    const entry = itemEntryMap.get(id)
    if (entry?.item) focusItem(entry.item, { fromSidebar: false })
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape') {
    if (activeItemId.value) handleCloseDetail()
    else if (isLeftVisible.value) isLeftVisible.value = false
  }
}

watch(
  packedIds,
  (ids) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids))
    } catch {
      // Abaikan quota error
    }
  },
  { deep: true },
)

let removeVisibilityListener = null

onMounted(() => {
  if (isCompactViewport()) {
    isLeftVisible.value = false
  }

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) {
        const valid = new Set(items.map((it) => it.id))
        packedIds.value = parsed.filter((id) => valid.has(id))
      }
    }
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }

  const host = canvasHostRef.value
  if (!host) return

  try {
    const width = host.clientWidth || 1024
    const height = host.clientHeight || 600

    scene = new THREE.Scene()
    scene.background = new THREE.Color('#f1f5f9')
    scene.fog = null

    camera = new THREE.PerspectiveCamera(
      computeResponsiveFov(width, height),
      width / height,
      0.1,
      100,
    )
    const initCam = BAG_MODE_CAMERAS.EXPLODED_VIEW
    camera.position.set(initCam.camPos.x, initCam.camPos.y, initCam.camPos.z)

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 2))
    renderer.setSize(width, height)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.domElement.style.display = 'block'
    host.appendChild(renderer.domElement)

    // Environment Map studio (pantulan alami botol PET, layar ponsel & logam ritsleting)
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    const roomEnv = new RoomEnvironment()
    envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04)
    scene.environment = envRenderTarget.texture
    scene.environmentIntensity = 0.4
    roomEnv.traverse((obj) => {
      obj.geometry?.dispose()
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
        else obj.material.dispose()
      }
    })
    pmremGenerator.dispose()

    labelRenderer = new CSS2DRenderer()
    labelRenderer.setSize(width, height)
    labelRenderer.domElement.style.position = 'absolute'
    labelRenderer.domElement.style.inset = '0'
    labelRenderer.domElement.style.pointerEvents = 'none'
    labelRenderer.domElement.style.overflow = 'hidden'
    labelRenderer.domElement.style.zIndex = '10'
    host.appendChild(labelRenderer.domElement)

    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.minDistance = 1.8
    controls.maxDistance = 28
    controls.maxPolarAngle = Math.PI / 1.85
    controls.target.set(initCam.targetPos.x, initCam.targetPos.y, initCam.targetPos.z)
    controls.autoRotate = false
    controls.autoRotateSpeed = 0.65
    controls.update()

    // Auto-hide / collapse panel saat user mulai drag / zoom / pan di kanvas 3D
    const onInteractStart = () => {
      controls.autoRotate = false
      isLeftVisible.value = false
      if (isCompactViewport()) {
        if (isRightVisible.value && activeItemId.value) {
          isSheetCollapsed.value = true
        }
      } else {
        isRightVisible.value = false
      }
    }
    controls.addEventListener('start', onInteractStart)
    removeControlsStart = () => controls?.removeEventListener('start', onInteractStart)

    // Pencahayaan studio tajam Light Mode + rim light belakang
    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.9))

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55)
    keyLight.position.set(6, 10, 8)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.near = 1
    keyLight.shadow.camera.far = 28
    keyLight.shadow.camera.left = -7
    keyLight.shadow.camera.right = 7
    keyLight.shadow.camera.top = 7
    keyLight.shadow.camera.bottom = -7
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.45)
    fillLight.position.set(-7, 5, 5)
    scene.add(fillLight)

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.45)
    rimLight.position.set(-6, 8, -8)
    scene.add(rimLight)

    bagRig = buildUniversalBag3D(items)
    scene.add(bagRig.rootGroup)

    bagRig.itemEntries.forEach((entry) => {
      itemEntryMap.set(entry.id, entry)
      labelMap.set(entry.id, createPinLabel(entry))
    })
    transitionToMode('EXPLODED_VIEW', bagRig, camera, controls)

    // Default active item saat halaman dimuat: Dokumen & Surat Berharga
    const defaultItem = items.find((it) => it.id === 'dokumen-berharga') || items[0]
    if (defaultItem) {
      activeItemId.value = defaultItem.id
      isRightVisible.value = !isCompactViewport()
    }
    syncLabels()

    renderer.domElement.addEventListener('pointermove', handlePointerMove)
    renderer.domElement.addEventListener('pointerleave', clearHoverState)
    renderer.domElement.addEventListener('pointerdown', handlePointerDown)
    renderer.domElement.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('keydown', handleKeydown)

    resizeObserver = new ResizeObserver(() => {
      const nw = host.clientWidth
      const nh = host.clientHeight
      if (!nw || !nh) return
      camera.aspect = nw / nh
      camera.fov = computeResponsiveFov(nw, nh)
      camera.updateProjectionMatrix()
      renderer.setSize(nw, nh)
      labelRenderer.setSize(nw, nh)
    })
    resizeObserver.observe(host)

    const clock = new THREE.Clock()
    let frameCount = 0
    const loop = () => {
      if (document.hidden) {
        frameId = null
        return
      }
      frameId = window.requestAnimationFrame(loop)
      frameCount += 1
      bagRig?.update(
        clock.getElapsedTime(),
        viewMode.value,
        activeItemId.value,
        packedIdSet.value,
        activePrioritySet.value,
        activePriorityMeta.value.colorHex,
      )
      controls?.update()
      if (frameCount % 3 === 0) updateLabelOcclusion()
      renderer?.render(scene, camera)
      labelRenderer?.render(scene, camera)
    }
    const onVisibilityChange = () => {
      if (!document.hidden && frameId === null) {
        clock.getDelta()
        loop()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    removeVisibilityListener = () =>
      document.removeEventListener('visibilitychange', onVisibilityChange)
    loop()
  } catch (err) {
    console.error('[EmergencyBagStage3D] WebGL error:', err)
    webglError.value =
      'Perangkat atau browser Anda belum mendukung WebGL. Gunakan daftar checklist di sidebar untuk mempelajari 11 perlengkapan darurat.'
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  removeControlsStart?.()
  removeVisibilityListener?.()
  if (frameId !== null) window.cancelAnimationFrame(frameId)
  if (hoverRafId !== null) window.cancelAnimationFrame(hoverRafId)
  resizeObserver?.disconnect()
  killAllBagTweens(bagRig, camera, controls)

  if (renderer?.domElement) {
    renderer.domElement.removeEventListener('pointermove', handlePointerMove)
    renderer.domElement.removeEventListener('pointerleave', clearHoverState)
    renderer.domElement.removeEventListener('pointerdown', handlePointerDown)
    renderer.domElement.removeEventListener('pointerup', handlePointerUp)
  }

  labelMap.forEach(({ object, wrapper, button, onClick }) => {
    button.removeEventListener('click', onClick)
    wrapper.remove()
    object.parent?.remove(object)
  })
  labelMap.clear()
  itemEntryMap.clear()

  envRenderTarget?.dispose()
  bagRig?.dispose()
  controls?.dispose()
  renderer?.dispose()
  renderer?.domElement?.remove()
  labelRenderer?.domElement?.remove()
})
</script>

<template>
  <section
    class="relative m-0 h-full w-full overflow-hidden bg-slate-100 p-0"
    aria-label="Simulasi 3D Tas Siaga Bencana Full Viewport"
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
      ref="canvasHostRef"
      class="absolute inset-0 h-full w-full touch-none"
      :class="hoveredItem ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'"
    />

    <!-- Tooltip Singkat Saat Hover Item 3D -->
    <div
      v-if="hoveredItem"
      class="pointer-events-none absolute z-30 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-white shadow-md backdrop-blur-xs"
      :style="{ left: `${tooltipPos.x}px`, top: `${tooltipPos.y}px` }"
    >
      <EduIcon :name="hoveredItem.icon" class="text-[15px] text-sky-300" />
      <span>{{ hoveredItem.title }}</span>
    </div>

    <!-- 2A. TOMBOL MINIMIZED / BUKA PANEL DI KIRI ATAS -->
    <button
      type="button"
      aria-label="Buka Panel Tas Siaga Bencana"
      class="absolute left-3 top-[68px] z-30 inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-zinc-100 bg-white/95 px-3 py-1.5 text-xs font-bold text-zinc-900 shadow-lg backdrop-blur-md transition-all duration-300 ease-out hover:bg-white hover:shadow-xl active:scale-95 sm:left-4 sm:top-[74px] sm:gap-2 sm:px-3.5 sm:py-2"
      :class="
        isLeftVisible
          ? 'pointer-events-none scale-75 opacity-0'
          : 'pointer-events-auto scale-100 opacity-100'
      "
      @click="handleOpenLeftSidebar"
    >
      <EduIcon name="backpack" class="text-[17px] text-emerald-700 md:hidden" />
      <span class="md:hidden">Checklist ({{ packedCount }}/{{ items.length }})</span>
      <span class="hidden md:inline">Buka Panel</span>
    </button>

    <!-- 2B. FLOATING CONTROL BAR ATAS (Mobile: Kanan Atas | Desktop: Tengah Atas) -->
    <div
      v-if="!webglError"
      class="pointer-events-none absolute right-3 top-[68px] z-30 flex max-w-[calc(100vw-1rem)] items-center gap-1 rounded-full border border-zinc-100 bg-white/95 p-1 shadow-lg backdrop-blur-md md:left-1/2 md:right-auto md:top-[74px] md:-translate-x-1/2 sm:gap-1.5"
    >
      <button
        type="button"
        class="pointer-events-auto inline-flex min-h-[36px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-[#1e3a5f] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-slate-800 sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs"
        @click="handleSimulatePack"
      >
        <EduIcon name="play_circle" :filled="true" class="text-[16px]" />
        <span class="sm:hidden">Kemas</span>
        <span class="hidden sm:inline">Simulasikan Kemas Tas</span>
      </button>

      <button
        type="button"
        class="pointer-events-auto inline-flex min-h-[36px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs"
        @click="handleResetCamera"
      >
        <EduIcon name="center_focus_strong" class="text-[16px]" />
        <span class="hidden sm:inline">Reset Kamera</span>
      </button>
    </div>

    <!-- Backdrop Mobile Drawer (< md) -->
    <div
      v-if="isLeftVisible"
      class="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] transition-opacity md:hidden"
      aria-hidden="true"
      @click="handleMinimizeLeftSidebar"
    />

    <!-- 3. OVERLAY SIDEBAR KIRI: Checklist 11 Perlengkapan (Mobile: Slide-Over Drawer | Desktop: Minimize ke Kiri Atas) -->
    <aside
      aria-label="Checklist Tas Siaga Bencana"
      class="fixed top-[68px] bottom-[56px] left-0 z-45 flex w-[82vw] max-w-xs flex-col overflow-hidden rounded-br-3xl bg-white shadow-2xl transition-all duration-300 ease-out md:absolute md:bottom-4 md:left-4 md:top-[74px] md:z-20 md:w-72 md:max-w-none md:origin-top-left md:rounded-3xl md:border md:border-zinc-100 md:bg-white/95 md:shadow-xl md:backdrop-blur-md xl:w-80"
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
            <EduIcon name="backpack" class="text-[19px] text-[#1e3a5f]" />
            <h1 class="text-sm font-bold tracking-tight text-slate-900">Tas Siaga Bencana</h1>
          </div>
          <div class="flex items-center gap-1.5">
            <button
              v-if="packedCount > 0"
              type="button"
              class="inline-flex cursor-pointer items-center gap-0.5 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              @click="handleResetPacked"
            >
              <EduIcon name="restart_alt" class="text-[14px]" />
              <span>Reset</span>
            </button>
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

        <!-- Progres Ringkas -->
        <div>
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-slate-600">
              Tersedia:
              <strong class="text-slate-900">{{ packedCount }} / {{ items.length }}</strong> Barang
            </span>
            <span class="text-[11px] font-bold text-sky-700">{{ progressPercent }}%</span>
          </div>
          <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              class="h-full rounded-full transition-all duration-300"
              :class="packedCount === items.length ? 'bg-emerald-600' : 'bg-[#1e3a5f]'"
              :style="{ width: `${progressPercent}%` }"
            />
          </div>
        </div>

        <!-- 3 Chip Prioritas Berdasarkan Jenis Bencana -->
        <div class="flex flex-wrap gap-1" role="group" aria-label="Sorotan Prioritas Bencana">
          <button
            v-for="prio in PRIORITY_FILTERS"
            :key="prio.id"
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold transition"
            :class="
              priorityFilter === prio.id
                ? prio.id === 'ERUPSI'
                  ? 'border-orange-300 bg-orange-50 text-orange-800'
                  : prio.id === 'GEMPA'
                    ? 'border-sky-300 bg-sky-50 text-sky-800'
                    : 'border-slate-300 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="setPriorityFilter(prio.id)"
          >
            <EduIcon :name="prio.icon" class="text-[13px]" />
            <span>{{ prio.label }}</span>
          </button>
        </div>

        <!-- Pencarian Cepat -->
        <div class="relative">
          <EduIcon
            name="search"
            class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-slate-400"
          />
          <input
            type="text"
            v-model="searchQuery"
            placeholder="Cari perlengkapan darurat..."
            aria-label="Cari perlengkapan darurat"
            class="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8.5 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none sm:text-sm"
          />
          <button
            v-if="searchQuery"
            type="button"
            aria-label="Hapus pencarian"
            class="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            @click="searchQuery = ''"
          >
            <EduIcon name="close" class="text-[15px]" />
          </button>
        </div>

        <!-- Filter Kompartemen Mini (4 Pill) -->
        <div class="flex flex-wrap gap-1" role="tablist">
          <button
            v-for="comp in COMPARTMENT_FILTERS"
            :key="comp.id"
            type="button"
            role="tab"
            :aria-selected="compartmentFilter === comp.id"
            class="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition"
            :class="
              compartmentFilter === comp.id
                ? 'bg-sky-100/90 text-sky-800'
                : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
            "
            @click="compartmentFilter = comp.id"
          >
            {{ comp.id === 'ALL' ? `${comp.label} (${items.length})` : comp.label }}
          </button>
        </div>
      </div>

      <!-- Daftar 11 Perlengkapan (Scrollable) -->
      <div class="flex-1 overflow-y-auto p-3">
        <div v-if="!filteredItems.length" class="py-8 text-center text-xs text-slate-400">
          Perlengkapan tidak ditemukan.
        </div>

        <ul v-else class="space-y-1">
          <li v-for="item in filteredItems" :key="item.id">
            <div
              class="flex items-center gap-2 rounded-xl border px-2.5 py-2 transition"
              :class="
                activeItemId === item.id
                  ? 'border-sky-300 bg-sky-50/90'
                  : 'border-transparent hover:bg-slate-100/80'
              "
            >
              <button
                type="button"
                class="flex shrink-0 cursor-pointer items-center justify-center transition"
                :class="
                  packedIds.includes(item.id)
                    ? 'text-emerald-600 hover:text-emerald-700'
                    : 'text-slate-300 hover:text-sky-600'
                "
                :aria-label="`Tandai ${item.title} siap`"
                @click.stop="handleTogglePack(item.id)"
              >
                <EduIcon
                  :name="packedIds.includes(item.id) ? 'check_circle' : 'radio_button_unchecked'"
                  :filled="packedIds.includes(item.id)"
                  class="text-[20px]"
                />
              </button>

              <button
                type="button"
                class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                @click="focusItem(item, { fromSidebar: true })"
              >
                <span
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"
                  :class="{ 'bg-sky-100 text-sky-700': activeItemId === item.id }"
                >
                  <EduIcon :name="item.icon" class="text-[16px]" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-xs font-semibold text-slate-800">
                    {{ item.title }}
                  </p>
                  <p class="truncate text-[10px] text-slate-400">
                    {{ item.compartment }}
                  </p>
                </div>
              </button>
            </div>
          </li>
        </ul>
      </div>
    </aside>

    <!-- 4A. MOBILE COLLAPSED MINI-BAR (< md saat Bottom Sheet dilipat, h-14) -->
    <div
      v-if="isRightVisible && activeItem && isSheetCollapsed"
      class="fixed inset-x-3 bottom-3 z-40 flex h-14 items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-3.5 shadow-xl backdrop-blur-md md:hidden"
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        @click="isSheetCollapsed = false"
      >
        <EduIcon :name="activeItem.icon" class="text-[18px] text-[#1e3a5f]" />
        <span class="truncate text-xs font-bold text-slate-900">{{ activeItem.title }}</span>
      </button>
      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-slate-100 text-slate-700"
          aria-label="Perluas detail barang"
          @click="isSheetCollapsed = false"
        >
          <EduIcon name="expand_less" class="text-[18px]" />
        </button>
        <button
          type="button"
          class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
          aria-label="Tutup detail barang"
          @click="handleCloseDetail"
        >
          <EduIcon name="close" class="text-[18px]" />
        </button>
      </div>
    </div>

    <!-- 4B. OVERLAY SIDEBAR KANAN: Detail Barang Aktif (Mobile: max-h-38dvh | Desktop: Kanan) -->
    <aside
      aria-label="Detail Perlengkapan Tas Siaga"
      class="fixed inset-x-0 bottom-[56px] z-40 flex max-h-[38dvh] flex-col overflow-hidden rounded-t-3xl border-t border-zinc-100 bg-white/95 shadow-2xl backdrop-blur-md transition-all duration-300 ease-out md:absolute md:bottom-auto md:left-auto md:right-4 md:top-[74px] md:z-20 md:max-h-[calc(100%-8.5rem)] md:w-80 md:rounded-3xl md:border md:border-zinc-100 md:shadow-xl xl:w-96"
      :class="
        isRightVisible && activeItem
          ? isSheetCollapsed
            ? 'pointer-events-none translate-y-full opacity-0 md:pointer-events-auto md:translate-x-0 md:translate-y-0 md:opacity-100'
            : 'translate-y-0 opacity-100 md:translate-x-0'
          : 'pointer-events-none translate-y-full opacity-0 md:translate-x-[120%] md:translate-y-0'
      "
    >
      <template v-if="activeItem">
        <!-- Drag Handle Bar Mobile -->
        <button
          type="button"
          class="flex w-full shrink-0 cursor-pointer justify-center pt-2 pb-1 md:hidden"
          aria-label="Lipat detail barang"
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
              class="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800"
            >
              <EduIcon name="category" class="text-[13px]" />
              <span>{{ activeItem.compartment }}</span>
            </span>
            <h2
              class="mt-2 flex items-center gap-2 text-base font-bold leading-snug text-slate-900 sm:text-lg"
            >
              <EduIcon :name="activeItem.icon" class="text-[21px] text-[#1e3a5f]" />
              <span>{{ activeItem.title }}</span>
            </h2>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <button
              type="button"
              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 md:hidden"
              aria-label="Lipat detail barang"
              @click="isSheetCollapsed = true"
            >
              <EduIcon name="expand_more" class="text-[20px]" />
            </button>
            <button
              type="button"
              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Tutup detail barang"
              @click="handleCloseDetail"
            >
              <EduIcon name="close" class="text-[18px]" />
            </button>
          </div>
        </div>

        <!-- Konten Fungsi & Tips (Scrollable jika panjang) -->
        <div class="space-y-3.5 overflow-y-auto p-4 sm:p-5">
          <div>
            <h3 class="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Mengapa Penting
            </h3>
            <p class="mt-1 text-sm leading-relaxed text-slate-600">
              {{ activeItem.description }}
            </p>
          </div>

          <div
            class="flex items-start gap-2 rounded-xl border border-sky-100 bg-sky-50/80 p-3 text-xs leading-relaxed text-slate-700"
          >
            <EduIcon name="lightbulb" class="mt-0.5 text-[16px] text-sky-700" />
            <div>
              <span class="font-bold text-sky-900">Tips Penataan:</span>
              {{ activeItem.tip }}
            </div>
          </div>

          <button
            type="button"
            class="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm"
            :class="
              isActivePacked
                ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'bg-[#1e3a5f] text-white hover:bg-slate-800'
            "
            @click="handleTogglePack(activeItem.id)"
          >
            <EduIcon name="task_alt" :filled="isActivePacked" class="text-[18px]" />
            <span>{{ isActivePacked ? 'Sudah Siap di Tas' : 'Tandai Sudah Siap' }}</span>
          </button>
        </div>

        <!-- Footer Navigasi Cepat -->
        <div
          class="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 p-3.5 sm:px-5"
        >
          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            @click="handleStepItem(-1)"
          >
            <EduIcon name="arrow_back" class="text-[14px]" />
            <span>Sebelumnya</span>
          </button>

          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            @click="handleStepItem(1)"
          >
            <span>Berikutnya</span>
            <EduIcon name="arrow_forward" class="text-[14px]" />
          </button>
        </div>
      </template>
    </aside>

    <!-- 5. BAR 3 MODE TAMPILAN 3D DI BAWAH TENGAH (Terangkat otomatis di atas mini-bar/sheet mobile) -->
    <div
      v-if="!webglError"
      class="pointer-events-none absolute left-1/2 z-30 flex -translate-x-1/2 justify-center px-2 transition-all duration-300 sm:px-3 md:bottom-5"
      :class="
        isRightVisible && activeItem
          ? isSheetCollapsed
            ? 'bottom-19'
            : 'bottom-[40dvh] md:bottom-5'
          : 'bottom-3.5'
      "
    >
      <div
        class="pointer-events-auto inline-flex max-w-[calc(100vw-1rem)] items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-md sm:p-1.5"
        role="tablist"
        aria-label="Mode Tampilan 3D Tas Siaga"
      >
        <button
          v-for="mode in VIEW_MODES"
          :key="mode.id"
          type="button"
          role="tab"
          :aria-selected="viewMode === mode.id"
          class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition sm:px-4 sm:py-2 sm:text-sm"
          :class="
            viewMode === mode.id
              ? 'bg-[#1e3a5f] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          "
          @click="setMode(mode.id)"
        >
          <EduIcon :name="mode.icon" class="text-[17px]" />
          <span>{{ mode.label }}</span>
        </button>
      </div>
    </div>
  </section>
</template>
