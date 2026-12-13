import gsap from 'gsap'

/**
 * Konfigurasi kamera overview default Diorama 3D (`{ x, y, z }`).
 */
export const DEFAULT_OVERVIEW_CAMERA = {
  camPos: { x: 0, y: 16, z: 26 },
  targetPos: { x: 0, y: 1.5, z: 0 },
}

/**
 * Preset kamera fokus untuk 3 mode Simulator Multi-Bahaya Geologi.
 */
export const HAZARD_MODE_CAMERAS = {
  volcano: {
    camPos: { x: -1.8, y: 15.0, z: 24.0 },
    targetPos: { x: 0, y: 2.4, z: -0.6 },
  },
  // Tarik mundur & bidik tebing kanan agar lereng, hujan, & kaki longsor terlihat penuh di ruang tengah
  landslide: {
    camPos: { x: 7.6, y: 7.4, z: 18.2 },
    targetPos: { x: 4.8, y: 1.2, z: 1.4 },
  },
  // Tarik mundur ke z=22.8 & bidik sisi potongan depan (x=7.4, y=-1.2, z=4.8) agar hiposenter (8.2,-2.45,8.12) & pesisir tsunami terlihat penuh
  earthquake: {
    camPos: { x: 9.2, y: 4.6, z: 22.8 },
    targetPos: { x: 7.4, y: -1.2, z: 4.8 },
  },
}

const FLY_DURATION = 0.75

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Mengonversi koordinat `{ x, y, z }` atau `[x, y, z]` secara aman menjadi `{ x, y, z }`.
 */
function toXYZ(coord, fallback) {
  if (Array.isArray(coord) && coord.length >= 3) {
    return { x: coord[0], y: coord[1], z: coord[2] }
  }
  if (coord && typeof coord === 'object' && 'x' in coord && 'y' in coord && 'z' in coord) {
    return { x: coord.x, y: coord.y, z: coord.z }
  }
  return fallback
}

/**
 * Menghentikan seluruh tween kamera GSAP yang sedang berjalan agar tidak bentrok.
 *
 * @param {import('three').PerspectiveCamera} camera
 * @param {import('three/examples/jsm/controls/OrbitControls.js').OrbitControls} controls
 */
export function killCameraTweens(camera, controls) {
  if (camera?.position) gsap.killTweensOf(camera.position)
  if (controls?.target) gsap.killTweensOf(controls.target)
}

/**
 * Menerbangkan kamera & target OrbitControls secara halus menggunakan GSAP (`1.3s`, `power3.inOut`).
 * Memanggil `gsap.killTweensOf` sebelum memulai animasi baru, mengunci `controls.enabled = false`
 * selama transisi, lalu mengaktifkannya kembali pada `onComplete`.
 *
 * @param {import('three').PerspectiveCamera} camera
 * @param {import('three/examples/jsm/controls/OrbitControls.js').OrbitControls} controls
 * @param {{ x: number, y: number, z: number }} camPos
 * @param {{ x: number, y: number, z: number }} targetPos
 * @param {{ onStart?: Function, onComplete?: Function, resumeAutoRotate?: boolean }} [options={}]
 */
function isMobilePortrait() {
  if (typeof window === 'undefined') return false
  const aspect = window.innerWidth / Math.max(window.innerHeight, 1)
  return window.innerWidth < 768 && aspect < 0.85
}

/**
 * Menyesuaikan posisi kamera & target pada layar portrait mobile (`window.innerWidth < 768`, `aspect < 0.85`):
 * - Menarik jarak kamera ~1.55x lebih mundur agar seluruh lebar maket masuk utuh ke layar HP.
 * - Menurunkan `controls.target.y` ke `-2.4` agar seluruh maket + penampang bawah tanah
 *   (hiposenter gempa, gelombang P/S, kantong magma) terangkat ke 55% bagian atas layar di atas bottom sheet.
 * - Memusatkan `target.x` ke `0.4` (untuk fokus sisi kanan Gempa/Longsor) atau `0` (Gunung/Glosarium).
 */
export function adjustForMobileViewport(cam, target) {
  if (!isMobilePortrait()) return { cam, target }
  const isRightFocus = target.x > 2.5
  const adjTarget = {
    x: isRightFocus ? 0.4 : 0,
    y: -2.4,
    z: target.z * 0.45,
  }
  const dx = cam.x - target.x
  const dy = cam.y - target.y
  const dz = cam.z - target.z
  const scale = 1.55
  return {
    cam: {
      x: adjTarget.x + dx * scale,
      y: Math.max(4.2, adjTarget.y + dy * scale),
      z: adjTarget.z + dz * scale,
    },
    target: adjTarget,
  }
}

export function flyToTarget(camera, controls, camPos, targetPos, options = {}) {
  if (!camera || !controls) return

  const rawCam = toXYZ(camPos, DEFAULT_OVERVIEW_CAMERA.camPos)
  const rawTarget = toXYZ(targetPos, DEFAULT_OVERVIEW_CAMERA.targetPos)
  const { cam, target } = adjustForMobileViewport(rawCam, rawTarget)

  killCameraTweens(camera, controls)
  controls.autoRotate = false
  options.onStart?.()

  if (options.instant || prefersReducedMotion()) {
    camera.position.set(cam.x, cam.y, cam.z)
    controls.target.set(target.x, target.y, target.z)
    controls.enabled = true
    if (options.resumeAutoRotate) controls.autoRotate = true
    controls.update()
    options.onComplete?.()
    return
  }

  controls.enabled = false
  const duration = Number.isFinite(options.duration) ? options.duration : FLY_DURATION

  gsap.to(camera.position, {
    x: cam.x,
    y: cam.y,
    z: cam.z,
    duration,
    ease: 'power2.out',
    onUpdate: () => controls.update(),
    onComplete: () => {
      controls.enabled = true
      if (options.resumeAutoRotate) controls.autoRotate = true
      controls.update()
      options.onComplete?.()
    },
  })

  gsap.to(controls.target, {
    x: target.x,
    y: target.y,
    z: target.z,
    duration,
    ease: 'power2.out',
  })
}

/**
 * Mengarahkan kamera menghadap tepat ke Utara (-Z) sambil mempertahankan jarak & ketinggian saat ini.
 *
 * @param {import('three').PerspectiveCamera} camera
 * @param {import('three/examples/jsm/controls/OrbitControls.js').OrbitControls} controls
 * @param {{ onStart?: Function, onComplete?: Function, resumeAutoRotate?: boolean }} [options={}]
 */
export function flyToNorth(camera, controls, options = {}) {
  if (!camera || !controls) return
  const target = {
    x: controls.target.x,
    y: controls.target.y,
    z: controls.target.z,
  }
  const dx = camera.position.x - target.x
  const dz = camera.position.z - target.z
  const horizRadius = Math.max(4, Math.hypot(dx, dz))
  const northCamPos = {
    x: target.x,
    y: camera.position.y,
    z: target.z + horizRadius,
  }
  flyToTarget(camera, controls, northCamPos, target, {
    duration: 0.65,
    ...options,
  })
}

/**
 * Mengembalikan kamera ke tampilan overview penuh `(0, 16, 26)` -> `(0, 1.5, 0)`.
 *
 * @param {import('three').PerspectiveCamera} camera
 * @param {import('three/examples/jsm/controls/OrbitControls.js').OrbitControls} controls
 * @param {{ onStart?: Function, onComplete?: Function, resumeAutoRotate?: boolean }} [options={}]
 */
export function resetCamera(camera, controls, options = {}) {
  flyToTarget(camera, controls, DEFAULT_OVERVIEW_CAMERA.camPos, DEFAULT_OVERVIEW_CAMERA.targetPos, {
    resumeAutoRotate: true,
    ...options,
  })
}
