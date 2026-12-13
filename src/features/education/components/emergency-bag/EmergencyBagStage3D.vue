<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import * as THREE from 'three'
import gsap from 'gsap'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import bagData from '../../data/emergencyBagItems.json'
import EduIcon from '../EduIcon.vue'
import BottomSheet from '@/features/information/components/BottomSheet.vue'
import { useBreakpoint } from '@/features/information/composables/useBreakpoint'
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
  { id: 'CLOSED', label: 'Tampilan Luar', mobileLabel: 'Tampilan Luar', icon: 'backpack' },
  { id: 'INTERIOR_POV', label: 'POV Isi Tas', mobileLabel: 'POV Isi Tas', icon: 'inventory_2' },
  { id: 'EXPLODED_VIEW', label: 'Breakdown Isi', mobileLabel: 'Breakdown', icon: 'hub' },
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

// Kontrol visibilitas overlay sidebar & BottomSheet mobile
const { isMobile, isCompactViewport: isCompactBp } = useBreakpoint()
const isLeftVisible = ref(true)
const isRightVisible = ref(false)
const isSheetCollapsed = ref(false)
const isMobileChecklistOpen = ref(false)
const mobileItemSnap = ref('half')
const mobileChecklistSnap = ref('half')
const mobileSheetHeightPx = ref(0)
const isMobileSheetDragging = ref(false)
const hoveredItem = ref(null)
const tooltipPos = ref({ x: 0, y: 0 })

function onMobileSheetHeightChange(h) {
  mobileSheetHeightPx.value = Math.max(0, Number(h) || 0)
}

function toggleMobileItemCollapse() {
  mobileItemSnap.value = mobileItemSnap.value === 'compact' ? 'half' : 'compact'
}

function getItemPriorityLabel(itemId) {
  const isErupsi = PRIORITY_FILTERS[1]?.ids?.includes(itemId)
  const isGempa = PRIORITY_FILTERS[2]?.ids?.includes(itemId)
  if (isErupsi && isGempa) return 'Prioritas Erupsi & Gempa'
  if (isErupsi) return 'Prioritas Erupsi'
  if (isGempa) return 'Prioritas Gempa'
  return 'Perlengkapan Inti'
}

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
  return typeof window !== 'undefined' && window.innerWidth < 1024
}

function computeResponsiveFov(width, height) {
  const aspect = width / Math.max(height, 1)
  if (aspect >= 1.15) return 42
  const t = Math.min(1, Math.max(0, (1.15 - aspect) / 0.65))
  return 42 + t * 22
}

function handleOpenLeftSidebar() {
  if (isCompactViewport()) {
    isMobileChecklistOpen.value = true
    mobileChecklistSnap.value = 'half'
    return
  }
  isLeftVisible.value = true
}

function handleMinimizeLeftSidebar() {
  isLeftVisible.value = false
  isMobileChecklistOpen.value = false
}

const activeViewModeIndex = computed(() => {
  const idx = VIEW_MODES.findIndex((m) => m.id === viewMode.value)
  return idx >= 0 ? idx : 0
})

const activeViewModeMeta = computed(() => VIEW_MODES[activeViewModeIndex.value] || VIEW_MODES[0])

function handleCloseMobileChecklist() {
  isMobileChecklistOpen.value = false
  if (!isRightVisible.value) {
    mobileSheetHeightPx.value = 0
  }
}

function cycleMobileViewMode() {
  const nextIdx = (activeViewModeIndex.value + 1) % VIEW_MODES.length
  setMode(VIEW_MODES[nextIdx].id)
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
    isMobileChecklistOpen.value = false
    mobileItemSnap.value = 'half'
  }

  if (controls) controls.autoRotate = false
  focusItemInMode(item, viewMode.value, bagRig, camera, controls)
  syncLabels()
}

function handleCloseDetail() {
  activeItemId.value = null
  isRightVisible.value = false
  isSheetCollapsed.value = false
  mobileSheetHeightPx.value = 0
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
  if (isCompactViewport()) {
    isLeftVisible.value = false
    isMobileChecklistOpen.value = false
    mobileSheetHeightPx.value = 0
  }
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
    'flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300 bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-slate-800 shadow-sm hover:scale-105 hover:border-[#FEBC2C] sm:px-2.5 sm:py-1 sm:text-[11px]'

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
  const hoverId = hoveredItemId
  const packedSet = packedIdSet.value

  labelMap.forEach(({ object, button }, itemId) => {
    const isSelected = currentId === itemId
    const isHovered = hoverId === itemId
    const isPacked = packedSet.has(itemId)
    const isInsideBag = mode === 'CLOSED' || mode === 'INTERIOR_POV'

    // Saat dibungkus (packed) atau berada di dalam tas (CLOSED / INTERIOR_POV),
    // badge disembunyikan dan hanya muncul ketika di-hover atau diklik/dipilih.
    const modeAllows =
      mode !== 'CLOSED' && (isSelected || isHovered || (mode === 'EXPLODED_VIEW' && !isPacked))

    let occluded = !modeAllows
    if (!occluded && !isSelected && !isHovered) {
      object.getWorldPosition(_worldPos)
      _toCam.subVectors(camera.position, _worldPos).normalize()
      if (_toCam.dot(_frontNormal) < -0.18) {
        occluded = true
      }
    }

    const nextState = occluded ? 'hidden' : isSelected ? 'active' : isHovered ? 'hover' : 'visible'
    if (button.dataset.occState === nextState) return
    button.dataset.occState = nextState

    if (occluded) {
      button.style.opacity = '0'
      button.style.pointerEvents = 'none'
      button.style.transform = 'scale(0.85)'
    } else {
      button.style.opacity = '1'
      button.style.pointerEvents = isInsideBag && !isSelected && !isHovered ? 'none' : 'auto'
      button.style.transform = isSelected ? 'scale(1.06)' : isHovered ? 'scale(1.03)' : ''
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
    const isHovered = hoveredItemId === itemId
    const isPacked = packedSet.has(itemId)
    const isPriority = hasPrio && prioSet.has(itemId)
    const show = mode !== 'CLOSED' || isSelected || isHovered

    object.visible = show
    wrapper.style.display = show ? 'block' : 'none'
    object.position.set(0, mode === 'EXPLODED_VIEW' ? 0.62 : 0.38, 0.14)

    dot.textContent = isPacked ? '✓' : '•'
    dot.style.backgroundColor = isPacked ? '#181A19' : isPriority ? '#FEBC2C' : '#e2e8f0'
    dot.style.color = isPacked ? '#ffffff' : isPriority ? '#18181b' : '#334155'

    button.style.borderColor = isSelected
      ? '#FEBC2C'
      : isPriority
        ? '#FEBC2C'
        : isPacked
          ? '#181A19'
          : ''
    button.style.backgroundColor = isSelected
      ? '#FEF9E7'
      : isPriority
        ? '#FEF9E7'
        : isPacked
          ? '#ffffff'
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
  updateLabelOcclusion()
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
  updateLabelOcclusion()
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

    renderer = new THREE.WebGLRenderer({
      antialias: width >= 768,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 768 ? 1.25 : 1.5))
    renderer.setSize(width, height)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0
    renderer.shadowMap.enabled = width >= 768
    renderer.shadowMap.type = THREE.PCFShadowMap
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
    controls.minDistance = 2.6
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
    keyLight.castShadow = width >= 768
    keyLight.shadow.mapSize.set(512, 512)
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
      if (viewMode.value !== 'CLOSED' || activeItemId.value || hoveredItemId) {
        labelRenderer?.render(scene, camera)
      }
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
      class="absolute inset-0 touch-none"
      :class="[
        hoveredItem ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
        isCompactBp && !isMobileSheetDragging
          ? 'transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
          : '',
      ]"
      :style="
        isCompactBp && mobileSheetHeightPx > 0
          ? {
              transform: `translate3d(0, -${Math.round((mobileSheetHeightPx + (isMobile ? 64 : 0)) * 0.45)}px, 0)`,
              willChange: 'transform',
            }
          : undefined
      "
    />

    <!-- Tooltip Singkat Saat Hover Item 3D -->
    <div
      v-if="hoveredItem"
      class="pointer-events-none absolute z-30 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-white shadow-md backdrop-blur-xs"
      :style="{ left: `${tooltipPos.x}px`, top: `${tooltipPos.y}px` }"
    >
      <EduIcon :name="hoveredItem.icon" class="text-[15px] text-[#FEBC2C]" />
      <span>{{ hoveredItem.title }}</span>
    </div>

    <!-- 2A. TOMBOL MINIMIZED / BUKA PANEL DI KIRI ATAS -->
    <button
      type="button"
      aria-label="Buka Panel Tas Siaga Bencana"
      class="absolute left-3 top-[78px] z-25 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/95 px-3 py-1.5 text-xs font-bold text-zinc-900 shadow-md backdrop-blur-md transition-all duration-300 ease-out hover:bg-white active:scale-95 lg:left-4 lg:top-[88px] lg:gap-2 lg:px-3.5 lg:py-2"
      :class="
        !isCompactBp && isLeftVisible
          ? 'pointer-events-none scale-75 opacity-0'
          : 'pointer-events-auto scale-100 opacity-100'
      "
      @click="handleOpenLeftSidebar"
    >
      <EduIcon name="fact_check" class="text-[17px] text-[#B45309]" />
      <span class="lg:hidden">Checklist ({{ packedCount }}/{{ items.length }})</span>
      <span class="hidden lg:inline">Buka Panel</span>
    </button>

    <!-- 2B. FLOATING CONTROL BAR ATAS (Mobile/Tablet Portrait: Kanan Atas | Desktop/Tablet Lanskap: Tengah Atas) -->
    <div
      v-if="!webglError"
      class="pointer-events-none absolute right-3 top-[78px] z-25 flex max-w-[calc(100vw-1rem)] items-center gap-1 rounded-full border border-zinc-200/90 bg-white/95 p-1 shadow-md backdrop-blur-md lg:left-1/2 lg:right-auto lg:top-[88px] lg:-translate-x-1/2 sm:gap-1.5"
    >
      <button
        type="button"
        class="pointer-events-auto inline-flex min-h-[34px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-[#FEBC2C] px-3 py-1 text-[11px] font-semibold text-[#18181B] transition hover:bg-[#F5B01C] sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs"
        @click="handleSimulatePack"
      >
        <EduIcon name="play_circle" :filled="true" class="text-[16px]" />
        <span class="sm:hidden">Kemas</span>
        <span class="hidden sm:inline">Simulasikan Kemas Tas</span>
      </button>

      <button
        type="button"
        aria-label="Reset kamera"
        class="pointer-events-auto inline-flex min-h-[34px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs"
        @click="handleResetCamera"
      >
        <EduIcon name="center_focus_strong" class="text-[16px]" />
        <span class="hidden sm:inline">Reset Kamera</span>
      </button>
    </div>

    <!-- 2C. TOGGLE RINGKAS 3 KONDISI DI BAWAH (Khusus Mobile <1024px: Tampilan Luar → POV Isi Tas → Breakdown) -->
    <div
      v-if="!webglError"
      class="pointer-events-none fixed inset-x-0 bottom-[calc(70px+env(safe-area-inset-bottom,0px))] z-30 flex justify-center px-4 lg:hidden"
    >
      <button
        type="button"
        class="pointer-events-auto inline-flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-full border border-zinc-200/90 bg-white/95 px-4 py-2 text-xs font-extrabold text-zinc-900 shadow-lg backdrop-blur-md transition active:scale-95"
        aria-label="Ganti mode tampilan 3D Tas Siaga"
        @click="cycleMobileViewMode"
      >
        <span
          class="flex h-6 w-6 items-center justify-center rounded-full bg-[#FEBC2C] text-[#18181B]"
        >
          <EduIcon :name="activeViewModeMeta.icon" class="text-[15px]" />
        </span>
        <span>{{ activeViewModeMeta.mobileLabel || activeViewModeMeta.label }}</span>
        <!-- 3 titik indikator kondisi (1: Luar, 2: POV, 3: Breakdown) -->
        <span class="flex items-center gap-1 pl-0.5" aria-hidden="true">
          <span
            v-for="(m, idx) in VIEW_MODES"
            :key="m.id"
            class="h-1.5 rounded-full transition-all"
            :class="idx === activeViewModeIndex ? 'w-3.5 bg-[#FEBC2C]' : 'w-1.5 bg-zinc-300'"
          />
        </span>
        <EduIcon name="swap_horiz" class="text-[16px] text-stone-400" />
      </button>
    </div>

    <!-- 3. OVERLAY SIDEBAR KIRI: Checklist 11 Perlengkapan (Desktop >= 768px) -->
    <aside
      aria-label="Checklist Tas Siaga Bencana"
      class="hidden lg:flex lg:absolute lg:bottom-4 lg:left-4 lg:top-[88px] lg:z-20 lg:w-64 lg:origin-top-left lg:flex-col lg:overflow-hidden lg:rounded-3xl lg:border lg:border-zinc-100 lg:bg-white/95 lg:shadow-xl lg:backdrop-blur-md transition-all duration-300 ease-out xl:w-72 2xl:w-80"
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
            <EduIcon name="backpack" class="text-[19px] text-[#B45309]" />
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
            <span class="text-[11px] font-bold text-[#B45309]">{{ progressPercent }}%</span>
          </div>
          <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              class="h-full rounded-full transition-all duration-300"
              :class="packedCount === items.length ? 'bg-[#181A19]' : 'bg-[#FEBC2C]'"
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
                    ? 'border-[#FEBC2C]/30 bg-[#FEF3C7] text-[#B45309]'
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
            class="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8.5 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#FEBC2C] focus:outline-none sm:text-sm"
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
                ? 'bg-[#FEF3C7] text-[#B45309]'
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
                  ? 'border-[#FEBC2C]/30 bg-[#FEF3C7]/80'
                  : 'border-transparent hover:bg-slate-100/80'
              "
            >
              <button
                type="button"
                class="flex shrink-0 cursor-pointer items-center justify-center transition"
                :class="
                  packedIds.includes(item.id)
                    ? 'text-[#B45309] hover:text-[#92400E]'
                    : 'text-slate-300 hover:text-[#FEBC2C]'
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
                  :class="{ 'bg-[#FEF3C7] text-[#B45309]': activeItemId === item.id }"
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
        <EduIcon :name="activeItem.icon" class="text-[18px] text-[#B45309]" />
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

    <!-- 4B. OVERLAY SIDEBAR KANAN: Detail Barang Aktif (Desktop >= 768px) -->
    <aside
      aria-label="Detail Perlengkapan Tas Siaga"
      class="hidden lg:flex lg:absolute lg:bottom-auto lg:left-auto lg:right-4 lg:top-[88px] lg:z-20 lg:max-h-[calc(100%-9.25rem)] lg:w-72 lg:flex-col lg:overflow-hidden lg:rounded-3xl lg:border lg:border-zinc-100 lg:bg-white/95 lg:shadow-xl lg:backdrop-blur-md transition-all duration-300 ease-out xl:w-80 2xl:w-96"
      :class="
        isRightVisible && activeItem
          ? 'translate-x-0 opacity-100'
          : 'pointer-events-none translate-x-[120%] opacity-0'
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
              class="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]"
            >
              <EduIcon name="category" class="text-[13px]" />
              <span>{{ activeItem.compartment }}</span>
            </span>
            <h2
              class="mt-2 flex items-center gap-2 text-base font-bold leading-snug text-slate-900 sm:text-lg"
            >
              <EduIcon :name="activeItem.icon" class="text-[21px] text-[#B45309]" />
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
            class="flex items-start gap-2 rounded-xl border border-[#FEBC2C]/15 bg-[#FEF3C7]/70 p-3 text-xs leading-relaxed text-slate-700"
          >
            <EduIcon name="lightbulb" class="mt-0.5 text-[16px] text-[#B45309]" />
            <div>
              <span class="font-bold text-[#B45309]">Tips Penataan:</span>
              {{ activeItem.tip }}
            </div>
          </div>

          <button
            type="button"
            class="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm"
            :class="
              isActivePacked
                ? 'border border-[#FEBC2C]/50 bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                : 'bg-[#FEBC2C] text-[#18181B] hover:bg-[#F5B01C]'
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

    <!-- 5. BAR 3 MODE TAMPILAN 3D DI BAWAH TENGAH (Khusus Desktop >= 768px) -->
    <div
      v-if="!webglError"
      class="pointer-events-none fixed bottom-5 left-1/2 z-30 hidden -translate-x-1/2 justify-center px-3 lg:flex"
    >
      <div
        class="pointer-events-auto inline-flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-lg backdrop-blur-md"
        role="tablist"
        aria-label="Mode Tampilan 3D Tas Siaga"
      >
        <button
          v-for="mode in VIEW_MODES"
          :key="mode.id"
          type="button"
          role="tab"
          :aria-selected="viewMode === mode.id"
          class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition xl:px-4 xl:py-2 xl:text-sm"
          :class="
            viewMode === mode.id
              ? 'bg-[#FEBC2C] text-[#18181B] shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          "
          @click="setMode(mode.id)"
        >
          <EduIcon :name="mode.icon" class="text-[17px]" />
          <span>{{ mode.label }}</span>
        </button>
      </div>
    </div>

    <!-- 6A. MOBILE BOTTOM SHEET: PANEL BARANG (< 768px) -->
    <BottomSheet
      v-if="isCompactBp && !isMobileChecklistOpen && isRightVisible && activeItem"
      v-model="mobileItemSnap"
      aria-label="Detail Perlengkapan Tas Siaga Mobile"
      :bottom-offset="isMobile ? 'calc(64px + env(safe-area-inset-bottom, 0px))' : '0px'"
      compact-height="128px"
      half-height="42dvh"
      :full-height="
        isMobile ? 'calc(65dvh - 64px - env(safe-area-inset-bottom, 0px))' : 'calc(68dvh - 76px)'
      "
      :max-height="
        isMobile ? 'calc(65dvh - 64px - env(safe-area-inset-bottom, 0px))' : 'calc(68dvh - 76px)'
      "
      z-index-class="z-30"
      @height-change="onMobileSheetHeightChange"
      @drag-state="isMobileSheetDragging = $event"
    >
      <!-- Header Tetap Panel Barang -->
      <div class="shrink-0 border-b border-slate-100 px-4 pb-2.5">
        <div class="flex items-center justify-between gap-2">
          <span
            class="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#B45309]"
          >
            <EduIcon name="category" class="text-[13px]" />
            <span>{{ activeItem.compartment }}</span>
          </span>
          <div class="flex shrink-0 items-center gap-1">
            <button
              type="button"
              :aria-label="
                mobileItemSnap === 'compact' ? 'Buka detail barang' : 'Lipat detail barang'
              "
              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              @click="toggleMobileItemCollapse"
            >
              <EduIcon
                :name="mobileItemSnap === 'compact' ? 'expand_less' : 'expand_more'"
                class="text-[19px]"
              />
            </button>
            <button
              type="button"
              aria-label="Tutup detail barang"
              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              @click="handleCloseDetail"
            >
              <EduIcon name="close" class="text-[18px]" />
            </button>
          </div>
        </div>
        <h2
          class="mt-1.5 flex items-center gap-1.5 truncate text-base font-extrabold leading-snug text-slate-900"
        >
          <EduIcon :name="activeItem.icon" class="text-[19px] text-[#B45309] shrink-0" />
          <span class="truncate">{{ activeItem.title }}</span>
        </h2>
      </div>

      <!-- Isi Digulir: MENGAPA PENTING + Tips Penataan -->
      <div
        v-show="mobileItemSnap !== 'compact'"
        class="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-xs"
      >
        <div>
          <h3 class="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            Mengapa Penting
          </h3>
          <p class="mt-1 text-[13px] leading-relaxed text-slate-700">
            {{ activeItem.description }}
          </p>
        </div>

        <div
          class="flex items-start gap-2 rounded-xl border border-[#FEBC2C]/20 bg-[#FFFBEB] p-3 text-xs leading-relaxed text-slate-700"
        >
          <EduIcon name="lightbulb" class="mt-0.5 text-[16px] text-[#B45309] shrink-0" />
          <div>
            <span class="font-bold text-[#B45309]">Tips Penataan:</span>
            {{ activeItem.tip }}
          </div>
        </div>
      </div>

      <!-- Footer Tetap Panel Barang: [<-] [Tandai sudah dikemas] [->] -->
      <div
        class="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 bg-white px-4 py-2.5"
      >
        <button
          type="button"
          aria-label="Barang sebelumnya"
          class="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
          @click="handleStepItem(-1)"
        >
          <EduIcon name="arrow_back" class="text-[16px]" />
        </button>

        <button
          type="button"
          class="flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition"
          :class="
            isActivePacked
              ? 'border border-[#FEBC2C]/30 bg-[#FEF3C7] text-[#B45309]'
              : 'bg-[#FEBC2C] text-[#18181B]'
          "
          @click="handleTogglePack(activeItem.id)"
        >
          <EduIcon name="task_alt" :filled="isActivePacked" class="text-[16px]" />
          <span>{{ isActivePacked ? 'Sudah dikemas' : 'Tandai sudah dikemas' }}</span>
        </button>

        <button
          type="button"
          aria-label="Barang berikutnya"
          class="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
          @click="handleStepItem(1)"
        >
          <EduIcon name="arrow_forward" class="text-[16px]" />
        </button>
      </div>
    </BottomSheet>

    <!-- 6B. MOBILE BOTTOM SHEET: CHECKLIST TAS SIAGA (< 768px) -->
    <BottomSheet
      v-if="isCompactBp && isMobileChecklistOpen"
      v-model="mobileChecklistSnap"
      aria-label="Checklist Tas Siaga Bencana Mobile"
      :bottom-offset="isMobile ? 'calc(64px + env(safe-area-inset-bottom, 0px))' : '0px'"
      compact-height="136px"
      half-height="48dvh"
      :full-height="
        isMobile ? 'calc(65dvh - 64px - env(safe-area-inset-bottom, 0px))' : 'calc(68dvh - 76px)'
      "
      :max-height="
        isMobile ? 'calc(65dvh - 64px - env(safe-area-inset-bottom, 0px))' : 'calc(68dvh - 76px)'
      "
      z-index-class="z-35"
      @height-change="onMobileSheetHeightChange"
      @drag-state="isMobileSheetDragging = $event"
    >
      <div class="shrink-0 space-y-2 border-b border-slate-100 px-4 pb-2.5">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-extrabold text-slate-900">Checklist Tas Siaga Bencana</h2>
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-semibold text-[#B45309] tabular-nums">
              {{ packedCount }} dari {{ items.length }}
            </span>
            <button
              type="button"
              aria-label="Tutup checklist"
              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              @click="handleCloseMobileChecklist"
            >
              <EduIcon name="close" class="text-[18px]" />
            </button>
          </div>
        </div>

        <!-- Filter Prioritas (3 Pill) -->
        <div class="ps-hide-scroll flex items-center gap-1.5 overflow-x-auto py-0.5">
          <button
            v-for="prio in PRIORITY_FILTERS"
            :key="`mob-prio-${prio.id}`"
            type="button"
            class="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition"
            :class="
              priorityFilter === prio.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            "
            @click="setPriorityFilter(prio.id)"
          >
            <EduIcon :name="prio.icon" class="text-[13px]" />
            <span>{{ prio.label }}</span>
          </button>
        </div>

        <!-- Filter Sekat (4 Pill) -->
        <div class="ps-hide-scroll flex items-center gap-1.5 overflow-x-auto py-0.5">
          <button
            v-for="comp in COMPARTMENT_FILTERS"
            :key="`mob-comp-${comp.id}`"
            type="button"
            class="shrink-0 cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition"
            :class="
              compartmentFilter === comp.id
                ? 'bg-[#FEBC2C] text-[#18181B]'
                : 'bg-slate-100 text-slate-700'
            "
            @click="compartmentFilter = comp.id"
          >
            {{ comp.label }}
          </button>
        </div>

        <!-- Kolom Cari -->
        <div class="relative">
          <EduIcon
            name="search"
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[16px] text-slate-400"
          />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Cari barang..."
            class="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#FEBC2C] focus:bg-white focus:outline-none"
          />
          <button
            v-if="searchQuery"
            type="button"
            aria-label="Hapus pencarian"
            class="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400"
            @click="searchQuery = ''"
          >
            <EduIcon name="close" class="text-[14px]" />
          </button>
        </div>
      </div>

      <!-- Daftar 11 Barang -->
      <div
        v-show="mobileChecklistSnap !== 'compact'"
        class="flex-1 overflow-y-auto divide-y divide-slate-100 px-4 py-1"
      >
        <div v-if="!filteredItems.length" class="py-8 text-center text-xs text-slate-400">
          Barang tidak ditemukan untuk filter tersebut.
        </div>
        <div
          v-for="item in filteredItems"
          :key="`mob-bag-${item.id}`"
          class="flex min-h-[52px] items-center justify-between gap-2.5 py-2"
        >
          <button
            type="button"
            :aria-label="`Tandai ${item.title}`"
            class="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border transition"
            :class="
              packedIdSet.has(item.id)
                ? 'border-[#FEBC2C] bg-[#FEBC2C] text-[#18181B]'
                : 'border-slate-300 bg-white text-transparent'
            "
            @click="handleTogglePack(item.id)"
          >
            <EduIcon name="check" class="text-[14px]" />
          </button>

          <div class="min-w-0 flex-1">
            <div class="truncate text-xs font-bold text-slate-900">{{ item.title }}</div>
            <div class="truncate text-[11px] text-slate-500">
              {{ item.compartment }} · {{ getItemPriorityLabel(item.id) }}
            </div>
          </div>

          <button
            type="button"
            class="shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#FEBC2C] hover:text-[#B45309]"
            @click="focusItem(item, { fromSidebar: true })"
          >
            Lihat
          </button>
        </div>
      </div>
    </BottomSheet>
  </section>
</template>

<style scoped>
.ps-hide-scroll {
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.ps-hide-scroll::-webkit-scrollbar {
  display: none;
}
</style>
