import * as THREE from 'three'
import gsap from 'gsap'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { DEFAULT_OVERVIEW_CAMERA, adjustForMobileViewport } from './cameraDirector'
import { createContactShadowTexture } from './proceduralTextures'

const STATUS_LED_HEX = {
  1: 0x10b981, // Normal (Hijau)
  2: 0xeab308, // Waspada (Kuning)
  3: 0xf97316, // Siaga (Oranye)
  4: 0xef4444, // Awas (Merah)
}

/**
 * Kubah langit gradasi vertikal berbasis ShaderMaterial (`SphereGeometry(65, 32, 24)`)
 * yang reaktif terhadap cuaca klimatologi & status gunung api tanpa kabut global.
 */
function createSkyDome() {
  const uniforms = {
    uTopColor: { value: new THREE.Color('#bae6fd') },
    uMidColor: { value: new THREE.Color('#f0f9ff') },
    uBottomColor: { value: new THREE.Color('#f8fafc') },
  }

  const geometry = new THREE.SphereGeometry(65, 32, 24)
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uBottomColor;
      varying vec3 vLocalPos;
      void main() {
        float h = clamp(vLocalPos.y, -0.35, 1.0);
        vec3 col = h < 0.15
          ? mix(uBottomColor, uMidColor, smoothstep(-0.22, 0.15, h))
          : mix(uMidColor, uTopColor, smoothstep(0.15, 0.78, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.renderOrder = -10
  mesh.frustumCulled = false
  mesh.userData.skipBloomPass = true
  return { mesh, uniforms }
}

/**
 * Layer khusus objek yang boleh berpendar (lava, magma, episentrum, cincin sorot).
 * Objek di luar layer ini tidak ikut bloom sehingga bagian terang lain (rumah, pasir) tidak silau.
 */
export const BLOOM_LAYER = 1

// Objek sementara yang dipakai ulang untuk cek oklusi pin 3D (bebas alokasi memori per frame)
const _occlusionRaycaster = new THREE.Raycaster()
const _pinToCamera = new THREE.Vector3()
const _cameraToPin = new THREE.Vector3()

/**
 * Memperbarui visibilitas oklusi seluruh pin `CSS2DObject` menggunakan metode hibrida:
 * 1) Cek Dot Product antara arah pin→kamera dan vektor normal permukaan pin (`dot < 0.05` = tersembunyi).
 * 2) Cek Raycaster terhadap `terrainMesh` dengan toleransi jarak `0.35` unit agar pin yang menempel
 *    di permukaan tidak terhalang tanahnya sendiri.
 * Pin yang sedang aktif dipilih (`activeTermId`) selalu tetap terlihat.
 *
 * @param {THREE.PerspectiveCamera} camera
 * @param {THREE.Mesh | null} terrainMesh
 * @param {Array<{ object: import('three/examples/jsm/renderers/CSS2DRenderer.js').CSS2DObject, button: HTMLButtonElement, normal: THREE.Vector3 }>} markers
 * @param {string | null} [activeTermId=null]
 */
export function updateOcclusion(
  camera,
  terrainMesh,
  markers,
  activeTermId = null,
  { dimInactive = false } = {},
) {
  if (!camera || !markers?.length) return

  const hasActive = Boolean(activeTermId)

  for (let i = 0; i < markers.length; i++) {
    const entry = markers[i]
    const { object, button, normal } = entry
    const isActive = Boolean(activeTermId && object.userData?.id === activeTermId)

    let isOccluded = false

    if (!isActive) {
      _pinToCamera.subVectors(camera.position, object.position)
      const dist = _pinToCamera.length()

      if (dist > 0.001) {
        _pinToCamera.divideScalar(dist)

        // Lapis 1: Dot Product arah hadap permukaan
        if (normal && _pinToCamera.dot(normal) < 0.05) {
          isOccluded = true
        }

        // Lapis 2: Raycaster terhadap permukaan terrain gunung api
        if (!isOccluded && terrainMesh && dist > 0.45) {
          _cameraToPin.copy(_pinToCamera).negate()
          _occlusionRaycaster.set(camera.position, _cameraToPin)
          _occlusionRaycaster.near = 0.1
          _occlusionRaycaster.far = dist - 0.35

          const intersects = _occlusionRaycaster.intersectObject(terrainMesh, false)
          if (intersects.length > 0) {
            isOccluded = true
          }
        }
      }
    }

    // Hanya tulis style DOM jika status oklusi/aktif benar-benar berubah (hemat reflow/repaint)
    const nextState = isOccluded
      ? 'hidden'
      : isActive
        ? 'active'
        : hasActive && dimInactive
          ? 'dimmed'
          : 'visible'
    if (button.dataset.occState === nextState) continue
    button.dataset.occState = nextState

    const visiblePointer = entry.nonInteractive ? 'none' : 'auto'
    if (isOccluded) {
      button.style.opacity = '0'
      button.style.pointerEvents = 'none'
      button.style.transform = 'scale(0.85)'
    } else if (isActive) {
      button.style.opacity = '1'
      button.style.pointerEvents = visiblePointer
      button.style.transform = 'scale(1.1)'
    } else if (nextState === 'dimmed') {
      button.style.opacity = '0.35'
      button.style.pointerEvents = visiblePointer
      button.style.transform = 'scale(0.96)'
    } else {
      button.style.opacity = '1'
      button.style.pointerEvents = visiblePointer
      button.style.transform = ''
    }
  }
}

/**
 * Membersihkan material beserta seluruh tekstur yang menempel padanya.
 *
 * @param {THREE.Material} material
 */
function disposeMaterial(material) {
  Object.values(material).forEach((value) => {
    if (value && value.isTexture) value.dispose()
  })
  material.dispose()
}

/**
 * Mengelola seluruh inti Three.js secara terisolasi dari komponen Vue:
 * renderer sinematik (ACES + sRGB), environment map prosedural, kabut atmosfer,
 * alas maket studio, pencahayaan 3 titik, OrbitControls + auto-orbit idle,
 * post-processing bloom selektif, CSS2DRenderer, ResizeObserver, render loop, dan dispose.
 *
 * @param {HTMLElement} container - Elemen DOM pembungkus kanvas 3D.
 */
export function createSceneManager(container, options = {}) {
  const width = container.clientWidth || 1280
  const height = container.clientHeight || 640
  const isCompactViewport = width < 768
  const transparentBackground = Boolean(options.transparentBackground)
  let qualityTier = options.initialQuality || (isCompactViewport ? 'sedang' : 'tinggi')
  let pixelRatio = Math.min(window.devicePixelRatio || 1, isCompactViewport ? 1.5 : 2)

  // ===== Scene & kubah langit reaktif (tanpa kabut agar objek gunung 100% tajam) =====
  const scene = new THREE.Scene()
  scene.background = transparentBackground ? null : new THREE.Color('#f0f9ff')
  scene.fog = null

  const skyDome = createSkyDome()
  if (transparentBackground) skyDome.mesh.visible = false
  scene.add(skyDome.mesh)

  function computeResponsiveFov(w, h) {
    const aspect = w / Math.max(h, 1)
    if (aspect >= 1.25) return 42
    // Perlebar FOV pada layar sempit/portrait agar seluruh maket 24-unit tetap muat
    const t = Math.min(1, Math.max(0, (1.25 - aspect) / 0.7))
    return 42 + t * 24
  }

  const { cam: initCamPos, target: initTargetPos } = adjustForMobileViewport(
    DEFAULT_OVERVIEW_CAMERA.camPos,
    DEFAULT_OVERVIEW_CAMERA.targetPos,
  )
  const camera = new THREE.PerspectiveCamera(
    computeResponsiveFov(width, height),
    width / height,
    0.1,
    220,
  )
  camera.position.set(initCamPos.x, initCamPos.y, initCamPos.z)

  // ===== Renderer sinematik (bayangan mati di HP agar hemat GPU & tetap >= 30 fps) =====
  function createRendererWithFallback() {
    const attempts = [
      {
        antialias: !isCompactViewport,
        alpha: transparentBackground,
        powerPreference: isCompactViewport ? 'default' : 'high-performance',
      },
      { antialias: false, alpha: transparentBackground, powerPreference: 'default' },
      {
        antialias: false,
        alpha: transparentBackground,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: false,
      },
    ]
    let lastErr = null
    for (const opts of attempts) {
      try {
        return new THREE.WebGLRenderer(opts)
      } catch (err) {
        lastErr = err
      }
    }
    throw lastErr || new Error('WebGLRenderer tidak dapat diinisialisasi')
  }

  const renderer = createRendererWithFallback()
  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(width, height)
  if (transparentBackground) {
    renderer.setClearColor(0x000000, 0)
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  renderer.shadowMap.enabled = !isCompactViewport && qualityTier !== 'hemat'
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // Shadow map hanya diperbarui sekali per frame (di pass akhir), bukan di pass bloom
  renderer.shadowMap.autoUpdate = false
  renderer.domElement.style.display = 'block'
  container.appendChild(renderer.domElement)

  // ===== Environment map prosedural (pantulan alami air, batuan basah, atap) =====
  let envRenderTarget = null
  try {
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    const roomEnvironment = new RoomEnvironment()
    envRenderTarget = pmremGenerator.fromScene(roomEnvironment, 0.04)
    scene.environment = envRenderTarget.texture
    scene.environmentIntensity = 0.2
    roomEnvironment.traverse((obj) => {
      obj.geometry?.dispose()
      if (obj.material) disposeMaterial(obj.material)
    })
    pmremGenerator.dispose()
  } catch {
    envRenderTarget = null
  }

  // ===== CSS2DRenderer (pointerEvents none agar OrbitControls tetap mulus) =====
  const labelRenderer = new CSS2DRenderer()
  labelRenderer.setSize(width, height)
  labelRenderer.domElement.style.position = 'absolute'
  labelRenderer.domElement.style.inset = '0'
  labelRenderer.domElement.style.pointerEvents = 'none'
  labelRenderer.domElement.style.overflow = 'hidden'
  labelRenderer.domElement.style.zIndex = '10'
  container.appendChild(labelRenderer.domElement)

  // ===== OrbitControls + rotasi otomatis idle + batas zoom aman =====
  const controls = new OrbitControls(camera, renderer.domElement)
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minPolarAngle = 0.22
  controls.maxPolarAngle = Math.PI / 2.08
  controls.minDistance = 8.5
  controls.maxDistance = 48
  controls.target.set(initTargetPos.x, initTargetPos.y, initTargetPos.z)
  controls.autoRotate = !reduceMotion
  controls.autoRotateSpeed = 0.35
  controls.update()

  // Rotasi otomatis berhenti begitu user mulai drag/zoom diorama
  let isUserInteracting = false
  const handleUserInteractionStart = () => {
    isUserInteracting = true
    controls.autoRotate = false
  }
  const handleUserInteractionEnd = () => {
    isUserInteracting = false
  }
  controls.addEventListener('start', handleUserInteractionStart)
  controls.addEventListener('end', handleUserInteractionEnd)

  // ===== Pencahayaan studio 3 titik (dimensi terang-bayangan tegas) =====
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x92400e, 0.65)
  hemiLight.position.set(0, 30, 0)
  scene.add(hemiLight)

  const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.45)
  dirLight.position.set(18, 28, 20)
  dirLight.castShadow = !isCompactViewport && qualityTier !== 'hemat'
  const shadowRes = isCompactViewport ? 512 : 1024
  dirLight.shadow.mapSize.set(shadowRes, shadowRes)
  dirLight.shadow.camera.near = 2
  dirLight.shadow.camera.far = 90
  dirLight.shadow.camera.left = -19
  dirLight.shadow.camera.right = 19
  dirLight.shadow.camera.top = 19
  dirLight.shadow.camera.bottom = -19
  dirLight.shadow.bias = -0.0004
  dirLight.shadow.normalBias = 0.02
  scene.add(dirLight)

  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.25)
  fillLight.position.set(-16, 12, -14)
  scene.add(fillLight)

  // Cahaya oranye hangat di kawah & di depan potongan kantong magma
  const craterLight = new THREE.PointLight(0xff6b2b, 16, 12, 1.6)
  craterLight.position.set(0, 7.4, -1)
  scene.add(craterLight)

  const magmaLight = new THREE.PointLight(0xff4d1a, 14, 9, 1.5)
  magmaLight.position.set(0, -2.3, 9.6)
  scene.add(magmaLight)

  // ===== Bingkai pedestal status arsitektural (dark slate #1e293b + strip LED status + contact shadow) =====
  const plinth = new THREE.Group()

  const slate = new THREE.Mesh(
    new THREE.BoxGeometry(24.8, 0.25, 16.8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.1 }),
  )
  slate.position.y = -4.65
  slate.receiveShadow = true
  plinth.add(slate)

  // Garis strip LED tipis di sekeliling tepi alas maket (berpendar lembut sesuai level aktivitas)
  const ledMaterial = new THREE.MeshStandardMaterial({
    color: STATUS_LED_HEX[1],
    emissive: new THREE.Color(STATUS_LED_HEX[1]),
    emissiveIntensity: 1.65,
    roughness: 0.3,
    metalness: 0.1,
  })
  const ledDepth = 0.06
  const ledHeight = 0.055
  const ledFront = new THREE.Mesh(new THREE.BoxGeometry(24.92, ledHeight, ledDepth), ledMaterial)
  ledFront.position.set(0, -4.65, 8.43)
  const ledBack = new THREE.Mesh(new THREE.BoxGeometry(24.92, ledHeight, ledDepth), ledMaterial)
  ledBack.position.set(0, -4.65, -8.43)
  const ledLeft = new THREE.Mesh(new THREE.BoxGeometry(ledDepth, ledHeight, 16.86), ledMaterial)
  ledLeft.position.set(-12.43, -4.65, 0)
  const ledRight = new THREE.Mesh(new THREE.BoxGeometry(ledDepth, ledHeight, 16.86), ledMaterial)
  ledRight.position.set(12.43, -4.65, 0)
  ;[ledFront, ledBack, ledLeft, ledRight].forEach((strip) => {
    strip.layers.enable(BLOOM_LAYER)
    plinth.add(strip)
  })

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 26),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  )
  contactShadow.rotation.x = -Math.PI / 2
  contactShadow.position.y = -4.81
  contactShadow.renderOrder = -1
  if (transparentBackground) contactShadow.visible = false
  plinth.add(contactShadow)
  scene.add(plinth)

  /**
   * Memperbarui warna kubah langit (berdasarkan cuaca & status) serta strip LED pedestal
   * dengan transisi halus via GSAP.
   *
   * @param {{ weatherType?: 'clear' | 'rainy', statusLevel?: number, instant?: boolean }} [opts]
   */
  function setAtmosphere({ weatherType = 'clear', statusLevel = 1, instant = false } = {}) {
    const isRainy = weatherType === 'rainy'
    const targetTop = new THREE.Color(isRainy ? '#cbd5e1' : '#bae6fd')
    const targetMid = new THREE.Color(isRainy ? '#e2e8f0' : '#f0f9ff')
    const targetBottom = new THREE.Color(isRainy ? '#f1f5f9' : '#f8fafc')

    // Sentuhan hangat lembut #fed7aa pada garis horizon bawah untuk Level III Siaga / IV Awas
    if (statusLevel >= 3) {
      targetBottom.lerp(new THREE.Color('#fed7aa'), statusLevel >= 4 ? 0.58 : 0.36)
    }

    const ledHex = STATUS_LED_HEX[statusLevel] || STATUS_LED_HEX[1]
    const targetLed = new THREE.Color(ledHex)

    const { uTopColor, uMidColor, uBottomColor } = skyDome.uniforms
    gsap.killTweensOf([
      uTopColor.value,
      uMidColor.value,
      uBottomColor.value,
      ledMaterial.color,
      ledMaterial.emissive,
    ])

    if (instant) {
      uTopColor.value.copy(targetTop)
      uMidColor.value.copy(targetMid)
      uBottomColor.value.copy(targetBottom)
      ledMaterial.color.copy(targetLed)
      ledMaterial.emissive.copy(targetLed)
      return
    }

    const dur = 0.9
    gsap.to(uTopColor.value, {
      r: targetTop.r,
      g: targetTop.g,
      b: targetTop.b,
      duration: dur,
      ease: 'power2.out',
    })
    gsap.to(uMidColor.value, {
      r: targetMid.r,
      g: targetMid.g,
      b: targetMid.b,
      duration: dur,
      ease: 'power2.out',
    })
    gsap.to(uBottomColor.value, {
      r: targetBottom.r,
      g: targetBottom.g,
      b: targetBottom.b,
      duration: dur,
      ease: 'power2.out',
    })
    gsap.to(ledMaterial.color, {
      r: targetLed.r,
      g: targetLed.g,
      b: targetLed.b,
      duration: dur,
      ease: 'power2.out',
    })
    gsap.to(ledMaterial.emissive, {
      r: targetLed.r,
      g: targetLed.g,
      b: targetLed.b,
      duration: dur,
      ease: 'power2.out',
    })
  }

  // ===== Post-processing: bloom selektif (HANYA desktop & kualitas tinggi; HP langsung single-pass) =====
  let bloomPass = null
  let bloomComposer = null
  let mixPass = null
  let outputPass = null
  let finalComposer = null
  const bloomLayer = new THREE.Layers()
  bloomLayer.set(BLOOM_LAYER)
  const darkMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })
  const storedMaterials = new Map()
  const hiddenObjects = []

  if (!isCompactViewport && !transparentBackground) {
    try {
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.45, 0.6, 0.85)
      bloomComposer = new EffectComposer(renderer)
      bloomComposer.renderToScreen = false
      bloomComposer.setPixelRatio(pixelRatio)
      bloomComposer.setSize(width, height)
      bloomComposer.addPass(new RenderPass(scene, camera))
      bloomComposer.addPass(bloomPass)

      mixPass = new ShaderPass(
        new THREE.ShaderMaterial({
          uniforms: {
            baseTexture: { value: null },
            bloomTexture: { value: bloomComposer.renderTarget2.texture },
          },
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: /* glsl */ `
            uniform sampler2D baseTexture;
            uniform sampler2D bloomTexture;
            varying vec2 vUv;
            void main() {
              gl_FragColor = texture2D(baseTexture, vUv) + vec4(1.0) * texture2D(bloomTexture, vUv);
            }
          `,
        }),
        'baseTexture',
      )
      mixPass.needsSwap = true

      outputPass = new OutputPass()
      finalComposer = new EffectComposer(renderer)
      finalComposer.setPixelRatio(pixelRatio)
      finalComposer.setSize(width, height)
      finalComposer.addPass(new RenderPass(scene, camera))
      finalComposer.addPass(mixPass)
      finalComposer.addPass(outputPass)
    } catch {
      bloomPass = null
      bloomComposer = null
      mixPass = null
      outputPass = null
      finalComposer = null
    }
  }

  let useBloom =
    !isCompactViewport && qualityTier === 'tinggi' && Boolean(bloomComposer && finalComposer)

  function applyQualityTier(nextTier, autoDegraded = false) {
    const clean =
      nextTier === 'hemat' || nextTier === 'sedang' || nextTier === 'tinggi' ? nextTier : 'sedang'
    // HP tidak pernah mengaktifkan bloom atau bayangan berat meski diminta 'tinggi'
    const effective = isCompactViewport && clean === 'tinggi' ? 'sedang' : clean
    qualityTier = effective

    const maxDpr = effective === 'hemat' ? 1.25 : effective === 'sedang' ? 1.5 : 2.0
    pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      isCompactViewport ? Math.min(1.5, maxDpr) : maxDpr,
    )
    renderer.setPixelRatio(pixelRatio)
    if (bloomComposer) bloomComposer.setPixelRatio(pixelRatio)
    if (finalComposer) finalComposer.setPixelRatio(pixelRatio)

    const enableShadows = !isCompactViewport && effective !== 'hemat'
    renderer.shadowMap.enabled = enableShadows
    dirLight.castShadow = enableShadows
    useBloom =
      !isCompactViewport && effective === 'tinggi' && Boolean(bloomComposer && finalComposer)

    options.onQualityChange?.(effective, autoDegraded)
  }
  applyQualityTier(qualityTier, false)

  function darkenNonBloomed(obj) {
    if (bloomLayer.test(obj.layers)) return
    if (obj.userData?.skipBloomPass || obj.isPoints || obj.isLine || obj.isSprite) {
      if (obj.visible) {
        obj.visible = false
        hiddenObjects.push(obj)
      }
      return
    }
    if (obj.isMesh) {
      storedMaterials.set(obj, obj.material)
      obj.material = darkMaterial
    }
  }

  function restoreMaterials() {
    storedMaterials.forEach((material, obj) => {
      obj.material = material
    })
    storedMaterials.clear()
    hiddenObjects.forEach((obj) => {
      obj.visible = true
    })
    hiddenObjects.length = 0
  }

  function renderFrameComposited() {
    if (!useBloom || !bloomComposer || !finalComposer) {
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true
      renderer.render(scene, camera)
      return
    }

    const background = scene.background
    scene.background = null
    scene.traverse(darkenNonBloomed)
    bloomComposer.render()
    restoreMaterials()
    scene.background = background

    if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true
    finalComposer.render()
  }

  // ===== Loop render, ResizeObserver & IntersectionObserver (jeda saat di luar layar) =====
  let frameId = null
  let resizeObserver = null
  let intersectionObserver = null
  const clock = new THREE.Clock()
  let elapsed = 0
  let isOffscreen = false
  let isDocHidden = typeof document !== 'undefined' ? document.hidden : false
  let activeTick = null

  // Pemantauan FPS bergulir: turunkan kualitas otomatis jika FPS < 28 selama >= 3 detik
  let lastFrameWallMs = 0
  let fpsSampleFrames = 0
  let fpsSampleElapsedSec = 0
  let lowFpsDurationSec = 0

  function resize() {
    const nextWidth = container.clientWidth
    const nextHeight = container.clientHeight
    if (!nextWidth || !nextHeight) return

    camera.aspect = nextWidth / nextHeight
    camera.fov = computeResponsiveFov(nextWidth, nextHeight)
    camera.updateProjectionMatrix()
    renderer.setSize(nextWidth, nextHeight)
    labelRenderer.setSize(nextWidth, nextHeight)
    bloomComposer?.setSize(nextWidth, nextHeight)
    finalComposer?.setSize(nextWidth, nextHeight)
  }

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(container)
  }

  function syncPauseState() {
    const shouldPause = isDocHidden || isOffscreen
    if (shouldPause) {
      stop()
    } else if (activeTick !== null && frameId === null) {
      clock.getDelta()
      lastFrameWallMs = performance.now()
      start(activeTick)
    }
  }

  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        isOffscreen = entry ? !entry.isIntersecting : false
        syncPauseState()
      },
      { threshold: 0.01 },
    )
    intersectionObserver.observe(container)
  }

  function handleVisibilityChange() {
    isDocHidden = Boolean(document.hidden)
    syncPauseState()
  }
  document.addEventListener('visibilitychange', handleVisibilityChange)

  /**
   * Memulai loop render `requestAnimationFrame`.
   * - Jeda otomatis bila tab tersembunyi atau stage di luar viewport.
   * - Batasi <= 30 fps di HP ketika hanya rotasi otomatis idle.
   * - Turunkan kualitas otomatis jika FPS rata-rata < 28 selama 3 detik berturut-turut.
   */
  function start(onTick) {
    activeTick = onTick || (() => {})
    if (frameId !== null || isDocHidden || isOffscreen) return
    clock.start()
    lastFrameWallMs = performance.now()

    const renderFrame = (nowMs) => {
      frameId = window.requestAnimationFrame(renderFrame)

      const now = Number.isFinite(nowMs) ? nowMs : performance.now()
      const wallDiffMs = now - lastFrameWallMs

      // Di HP, batasi 30 fps saat hanya rotasi otomatis idle (hemat baterai & suhu)
      const isMobileAutoRotateIdle = isCompactViewport && !isUserInteracting && controls.autoRotate
      if (isMobileAutoRotateIdle && wallDiffMs < 32.5) {
        return
      }
      lastFrameWallMs = now

      const delta = Math.min(clock.getDelta(), 0.05)
      elapsed += delta

      // Monitor FPS hanya pada frame non-throttled agar tidak salah trigger auto-degrade
      if (
        !isMobileAutoRotateIdle &&
        qualityTier !== 'hemat' &&
        wallDiffMs > 0 &&
        wallDiffMs < 500
      ) {
        fpsSampleFrames++
        fpsSampleElapsedSec += wallDiffMs / 1000
        if (fpsSampleElapsedSec >= 0.75) {
          const avgFps = fpsSampleFrames / fpsSampleElapsedSec
          if (avgFps < 18) {
            lowFpsDurationSec += fpsSampleElapsedSec
            if (lowFpsDurationSec >= 4.5) {
              lowFpsDurationSec = 0
              const nextTier = qualityTier === 'tinggi' ? 'sedang' : 'hemat'
              applyQualityTier(nextTier, true)
            }
          } else {
            lowFpsDurationSec = Math.max(0, lowFpsDurationSec - fpsSampleElapsedSec)
          }
          fpsSampleFrames = 0
          fpsSampleElapsedSec = 0
        }
      }

      activeTick(delta, elapsed)

      controls.update()
      renderFrameComposited()
      labelRenderer.render(scene, camera)
    }

    renderFrame(performance.now())
  }

  function stop() {
    if (frameId !== null) {
      window.cancelAnimationFrame(frameId)
      frameId = null
    }
  }

  function setAutoRotate(enabled) {
    controls.autoRotate = Boolean(enabled)
  }

  function getQualityTier() {
    return qualityTier
  }

  /**
   * Membersihkan seluruh resource: loop, observer, controls, geometri, material, tekstur,
   * InstancedMesh, environment map, composer bloom, renderer WebGL, dan elemen DOM CSS2D.
   */
  function dispose() {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    activeTick = null
    stop()

    if (resizeObserver) {
      resizeObserver.disconnect()
      resizeObserver = null
    }
    if (intersectionObserver) {
      intersectionObserver.disconnect()
      intersectionObserver = null
    }

    controls.removeEventListener('start', handleUserInteractionStart)
    controls.removeEventListener('end', handleUserInteractionEnd)
    controls.dispose()

    // Hentikan animasi & lepas DOM seketika agar transisi Vue Router langsung mulus tanpa freeze
    renderer.domElement.remove()
    labelRenderer.domElement.replaceChildren()
    labelRenderer.domElement.remove()

    const { uTopColor, uMidColor, uBottomColor } = skyDome.uniforms
    gsap.killTweensOf([
      uTopColor.value,
      uMidColor.value,
      uBottomColor.value,
      ledMaterial.color,
      ledMaterial.emissive,
    ])

    // Tunda pembersihan memori GPU (geometri, material, composer, renderer) ke macrotask berikutnya
    // dan hindari renderer.forceContextLoss() yang menyebabkan stall sinkron pada main thread Chrome.
    window.setTimeout(() => {
      try {
        scene.traverse((obj) => {
          obj.geometry?.dispose()
          if (obj.material) {
            const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
            materials.forEach(disposeMaterial)
          }
          if (obj.isInstancedMesh) obj.dispose()
        })

        darkMaterial.dispose()
        mixPass?.dispose()
        bloomPass?.dispose()
        outputPass?.dispose()
        bloomComposer?.dispose()
        finalComposer?.dispose()

        envRenderTarget?.dispose()
        scene.background = null
        scene.environment = null
        scene.fog = null

        renderer.dispose()
      } catch {
        // Abaikan error saat cleanup asinkron
      }
    }, 0)
  }

  return {
    scene,
    camera,
    controls,
    renderer,
    lights: { craterLight, magmaLight },
    isCompactViewport,
    setAtmosphere,
    setAutoRotate,
    setQualityTier: (tier) => applyQualityTier(tier, false),
    getQualityTier,
    start,
    stop,
    resize,
    dispose,
  }
}
