import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { DEFAULT_OVERVIEW_CAMERA } from './cameraDirector'
import { createContactShadowTexture, createSkyGradientTexture } from './proceduralTextures'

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
export function updateOcclusion(camera, terrainMesh, markers, activeTermId = null) {
  if (!camera || !markers?.length) return

  for (let i = 0; i < markers.length; i++) {
    const { object, button, normal } = markers[i]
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
    const nextState = isOccluded ? 'hidden' : isActive ? 'active' : 'visible'
    if (button.dataset.occState === nextState) continue
    button.dataset.occState = nextState

    if (isOccluded) {
      button.style.opacity = '0'
      button.style.pointerEvents = 'none'
      button.style.transform = 'scale(0.85)'
    } else {
      button.style.opacity = '1'
      button.style.pointerEvents = 'auto'
      button.style.transform = isActive ? 'scale(1.08)' : ''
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
export function createSceneManager(container) {
  const width = container.clientWidth || 1280
  const height = container.clientHeight || 640
  const isCompactViewport = width < 768
  const pixelRatio = Math.min(window.devicePixelRatio || 1, isCompactViewport ? 1.5 : 2)

  // ===== Scene & latar gradasi langit cerah (tanpa kabut agar warna 100% tajam) =====
  const scene = new THREE.Scene()
  const skyTexture = createSkyGradientTexture()
  scene.background = skyTexture
  scene.fog = null

  function computeResponsiveFov(w, h) {
    const aspect = w / Math.max(h, 1)
    if (aspect >= 1.25) return 42
    // Perlebar FOV pada layar sempit/portrait agar seluruh maket 24-unit tetap muat
    const t = Math.min(1, Math.max(0, (1.25 - aspect) / 0.7))
    return 42 + t * 24
  }

  const { camPos, targetPos } = DEFAULT_OVERVIEW_CAMERA
  const camera = new THREE.PerspectiveCamera(computeResponsiveFov(width, height), width / height, 0.1, 220)
  camera.position.set(camPos.x, camPos.y, camPos.z)

  // ===== Renderer sinematik =====
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(width, height)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // Shadow map hanya diperbarui sekali per frame (di pass akhir), bukan di pass bloom
  renderer.shadowMap.autoUpdate = false
  renderer.domElement.style.display = 'block'
  container.appendChild(renderer.domElement)

  // ===== Environment map prosedural (pantulan alami air, batuan basah, atap) =====
  const pmremGenerator = new THREE.PMREMGenerator(renderer)
  const roomEnvironment = new RoomEnvironment()
  const envRenderTarget = pmremGenerator.fromScene(roomEnvironment, 0.04)
  scene.environment = envRenderTarget.texture
  scene.environmentIntensity = 0.2
  roomEnvironment.traverse((obj) => {
    obj.geometry?.dispose()
    if (obj.material) disposeMaterial(obj.material)
  })
  pmremGenerator.dispose()

  // ===== CSS2DRenderer (pointerEvents none agar OrbitControls tetap mulus) =====
  const labelRenderer = new CSS2DRenderer()
  labelRenderer.setSize(width, height)
  labelRenderer.domElement.style.position = 'absolute'
  labelRenderer.domElement.style.inset = '0'
  labelRenderer.domElement.style.pointerEvents = 'none'
  labelRenderer.domElement.style.overflow = 'hidden'
  labelRenderer.domElement.style.zIndex = '10'
  container.appendChild(labelRenderer.domElement)

  // ===== OrbitControls + rotasi otomatis idle =====
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.maxPolarAngle = Math.PI / 2.05
  controls.minDistance = 6
  controls.maxDistance = 54
  controls.target.set(targetPos.x, targetPos.y, targetPos.z)
  controls.autoRotate = true
  controls.autoRotateSpeed = 0.45
  controls.update()

  // Rotasi otomatis berhenti begitu user mulai drag/zoom diorama
  const handleUserInteractionStart = () => {
    controls.autoRotate = false
  }
  controls.addEventListener('start', handleUserInteractionStart)

  // ===== Pencahayaan studio 3 titik (dimensi terang-bayangan tegas) =====
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x92400e, 0.65)
  hemiLight.position.set(0, 30, 0)
  scene.add(hemiLight)

  const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.45)
  dirLight.position.set(18, 28, 20)
  dirLight.castShadow = true
  const shadowRes = isCompactViewport ? 1024 : 2048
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

  // ===== Bingkai alas maket arsitektural (dark slate #1e293b + contact shadow lembut) =====
  const plinth = new THREE.Group()

  const slate = new THREE.Mesh(
    new THREE.BoxGeometry(24.8, 0.25, 16.8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.1 }),
  )
  slate.position.y = -4.62
  slate.receiveShadow = true
  plinth.add(slate)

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
  contactShadow.position.y = -4.77
  contactShadow.renderOrder = -1
  plinth.add(contactShadow)
  scene.add(plinth)

  // ===== Post-processing: bloom selektif =====
  // 1) bloomComposer merender HANYA objek di BLOOM_LAYER (sisanya digelapkan) lalu memberi bloom.
  // 2) finalComposer merender scene normal, menambahkan tekstur bloom, lalu OutputPass (ACES + sRGB).
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.45, 0.6, 0.85)

  const bloomComposer = new EffectComposer(renderer)
  bloomComposer.renderToScreen = false
  bloomComposer.setPixelRatio(pixelRatio)
  bloomComposer.setSize(width, height)
  bloomComposer.addPass(new RenderPass(scene, camera))
  bloomComposer.addPass(bloomPass)

  const mixPass = new ShaderPass(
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

  const outputPass = new OutputPass()

  const finalComposer = new EffectComposer(renderer)
  finalComposer.setPixelRatio(pixelRatio)
  finalComposer.setSize(width, height)
  finalComposer.addPass(new RenderPass(scene, camera))
  finalComposer.addPass(mixPass)
  finalComposer.addPass(outputPass)

  const bloomLayer = new THREE.Layers()
  bloomLayer.set(BLOOM_LAYER)
  const darkMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })
  const storedMaterials = new Map()
  const hiddenObjects = []

  function darkenNonBloomed(obj) {
    if (bloomLayer.test(obj.layers)) return
    if (obj.isPoints || obj.isLine || obj.isSprite) {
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
    const background = scene.background
    scene.background = null
    scene.traverse(darkenNonBloomed)
    bloomComposer.render()
    restoreMaterials()
    scene.background = background

    renderer.shadowMap.needsUpdate = true
    finalComposer.render()
  }

  // ===== Loop render & resize =====
  let frameId = null
  let resizeObserver = null
  const clock = new THREE.Clock()
  let elapsed = 0

  function resize() {
    const nextWidth = container.clientWidth
    const nextHeight = container.clientHeight
    if (!nextWidth || !nextHeight) return

    camera.aspect = nextWidth / nextHeight
    camera.fov = computeResponsiveFov(nextWidth, nextHeight)
    camera.updateProjectionMatrix()
    renderer.setSize(nextWidth, nextHeight)
    labelRenderer.setSize(nextWidth, nextHeight)
    bloomComposer.setSize(nextWidth, nextHeight)
    finalComposer.setSize(nextWidth, nextHeight)
  }

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(container)
  }

  let activeTick = null
  let isPausedByVisibility = false

  function handleVisibilityChange() {
    if (document.hidden) {
      isPausedByVisibility = true
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId)
        frameId = null
      }
    } else if (isPausedByVisibility && activeTick !== null) {
      isPausedByVisibility = false
      clock.getDelta()
      start(activeTick)
    }
  }
  document.addEventListener('visibilitychange', handleVisibilityChange)

  /**
   * Memulai loop render `requestAnimationFrame`.
   *
   * @param {(delta: number, elapsed: number) => void} [onTick] - Callback animasi per frame.
   */
  function start(onTick) {
    activeTick = onTick || (() => {})
    if (frameId !== null || document.hidden) return
    clock.start()

    const renderFrame = () => {
      frameId = window.requestAnimationFrame(renderFrame)
      const delta = Math.min(clock.getDelta(), 0.05)
      elapsed += delta

      activeTick(delta, elapsed)

      controls.update()
      renderFrameComposited()
      labelRenderer.render(scene, camera)
    }

    renderFrame()
  }

  function stop() {
    if (frameId !== null) {
      window.cancelAnimationFrame(frameId)
      frameId = null
    }
  }

  /**
   * Menyalakan / mematikan rotasi otomatis idle.
   *
   * @param {boolean} enabled
   */
  function setAutoRotate(enabled) {
    controls.autoRotate = Boolean(enabled)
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

    controls.removeEventListener('start', handleUserInteractionStart)
    controls.dispose()

    scene.traverse((obj) => {
      obj.geometry?.dispose()
      if (obj.material) {
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
        materials.forEach(disposeMaterial)
      }
      if (obj.isInstancedMesh) obj.dispose()
    })

    darkMaterial.dispose()
    mixPass.dispose()
    bloomPass.dispose()
    outputPass.dispose()
    bloomComposer.dispose()
    finalComposer.dispose()

    skyTexture.dispose()
    envRenderTarget.dispose()
    scene.background = null
    scene.environment = null
    scene.fog = null

    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.remove()
    labelRenderer.domElement.replaceChildren()
    labelRenderer.domElement.remove()
  }

  return {
    scene,
    camera,
    controls,
    renderer,
    lights: { craterLight, magmaLight },
    setAutoRotate,
    start,
    stop,
    resize,
    dispose,
  }
}
