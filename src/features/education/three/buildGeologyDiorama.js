import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BLOOM_LAYER } from './createSceneManager'
import {
  createLavaCrackTexture,
  createRoadTexture,
  createRockNoiseTexture,
  createSeededRandom,
  createStrataTexture,
  createTopographicGridTexture,
  createWaterRippleTexture,
} from './proceduralTextures'

// =====================================================================
// Utilitas matematika & material
// =====================================================================

const smoothstep = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}
const lerp = (a, b, t) => a + (b - a) * t

function hash2D(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}

/**
 * MeshStandardMaterial bergaya stylized (flatShading tajam).
 */
function stylizedMat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: 0.86,
    metalness: 0.04,
    ...extra,
  })
}

/**
 * Memasukkan objek (beserta seluruh anaknya) ke layer bloom agar berpendar.
 */
function markBloom(object) {
  object.traverse((child) => child.layers.enable(BLOOM_LAYER))
  return object
}

function withShadows(mesh, cast = true, receive = true) {
  mesh.castShadow = cast
  mesh.receiveShadow = receive
  return mesh
}

// =====================================================================
// Jalur prosedural (lahar, jalan desa, lembah awan panas)
// =====================================================================

function createFlatCurve(points) {
  return new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  )
}

const laharCurve = createFlatCurve([
  [-3.7, 2.1],
  [-4.7, 3.0],
  [-5.7, 3.9],
  [-6.5, 4.8],
  [-6.9, 6.1],
  [-6.75, 7.95],
])
const roadCurve = createFlatCurve([
  [-11.95, -0.5],
  [-9.6, -0.15],
  [-7.6, -0.75],
  [-5.9, -1.5],
  [-4.4, -2.5],
])
const pyroCurve = createFlatCurve([
  [-0.45, -0.55],
  [-1.6, 0.45],
  [-2.8, 1.55],
  [-3.9, 2.55],
  [-5.0, 3.4],
  [-5.8, 4.05],
])

const LAHAR_SAMPLES = laharCurve.getSpacedPoints(48)
const ROAD_SAMPLES = roadCurve.getSpacedPoints(40)
const PYRO_SAMPLES = pyroCurve.getSpacedPoints(40)

function distanceToPolyline(x, z, samples) {
  let min = Infinity
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    const abx = b.x - a.x
    const abz = b.z - a.z
    const lenSq = abx * abx + abz * abz || 1
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / lenSq))
    const d = Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t))
    if (d < min) min = d
  }
  return min
}

// =====================================================================
// Fungsi elevasi terrain (deterministik)
// =====================================================================

/**
 * Elevasi permukaan diorama pada `(x, z)` (x: -12..12, z: -8..8).
 * Dipakai bersama oleh mesh terrain, dinding strata, jalan, lahar, rumah, pohon, dan animasi
 * sehingga seluruh objek selalu menempel tepat di permukaan tanah.
 *
 * @param {number} x
 * @param {number} z
 * @returns {number}
 */
export function getTerrainHeight(x, z) {
  const vx = x
  const vz = z + 1
  const r = Math.hypot(vx, vz)
  const angle = Math.atan2(vz, vx)

  // Kerucut gunung api utama (puncak di x: 0, z: -1)
  let y = 0.25 + 7.75 * Math.exp(-(r * r) / 17.5)

  // Kawah cekung
  if (r < 1.15) {
    y -= Math.cos((r / 1.15) * (Math.PI / 2)) * 1.45
  }

  // Alur jurang & igir radial tajam (radial gullies / ridges)
  const gullyAmp = smoothstep(1.3, 2.3, r) * (1 - smoothstep(4.6, 6.8, r)) * 0.38
  const gully = Math.sin(angle * 14 + r * 1.8)
  y += gullyAmp * (gully > 0 ? gully * 0.45 : gully)

  // Lembah utama jalur awan panas menuju lereng kiri-depan (-4, 3)
  const ux = -4
  const uz = 4
  const proj = Math.max(0, Math.min(1, (vx * ux + vz * uz) / (ux * ux + uz * uz)))
  if (proj > 0.08 && proj < 1.05) {
    const distToValley = Math.hypot(vx - proj * ux, vz - proj * uz)
    y -= Math.exp(-(distToValley * distToValley) / 1.15) * Math.sin(proj * Math.PI) * 1.35
  }

  // Tekstur punggungan halus
  const slopeMask = Math.min(1, Math.max(0, (y - 0.5) / 3.5))
  y += Math.sin(x * 1.3) * Math.cos(z * 1.3) * 0.35 * (0.25 + slopeMask * 0.75)

  // Bukit lereng kanan (lokasi longsoran)
  const lx = x - 5.2
  const lz = z - 0.5
  y += 2.55 * Math.exp(-(lx * lx) / 3.2 - (lz * lz) / 6.5)

  // Tebing runtuhan bertingkat (terraced crown scarp) berbentuk tapal kuda
  const scarpE = Math.hypot((x - 5.2) / 1.7, (z - 1.35) / 1.3)
  if (scarpE < 1 && y > 0.45) {
    const step = 0.46
    const base = Math.floor(y / step) * step
    const stepped = base + (y - base) * 0.2
    const w = 1 - smoothstep(0.65, 1.0, scarpE)
    y = lerp(y, stepped - 0.2 * w, w)
  }

  // Gundukan material longsoran di kaki lereng
  y += 0.5 * Math.exp(-((x - 5.4) ** 2 + (z - 3.0) ** 2) / 0.55)

  // Dataran rendah kiri (pemukiman & likuefaksi)
  if (x < -4.5) {
    const flatBlend = Math.min(1, (-4.5 - x) / 3.2) * 0.82
    const gentlePlain = 0.2 + Math.sin(x * 0.6) * Math.cos(z * 0.6) * 0.06
    y = y * (1 - flatBlend) + gentlePlain * flatBlend
  }

  // Kanal sungai lahar
  if (x < -3.2 && z > 1.6) {
    const d = distanceToPolyline(x, z, LAHAR_SAMPLES)
    if (d < 0.9) y -= (1 - smoothstep(0.25, 0.9, d)) * 0.16
  }

  // Dasar laut menurun di sisi kanan hingga y = -1.2
  if (x > 6.6) {
    const seaT = Math.min(1, (x - 6.6) / 5.4)
    const smoothSea = seaT * seaT * (3 - 2 * seaT)
    y = y * (1 - smoothSea) + -1.2 * smoothSea
  }

  return y
}

/**
 * Pita (ribbon) yang mengikuti kontur terrain di sepanjang kurva — untuk jalan & lahar.
 */
function buildRibbonGeometry(curve, samples, width, yOffset, vScale = 1) {
  const points = curve.getSpacedPoints(samples)
  const positions = []
  const uvs = []
  const indices = []
  let distance = 0

  for (let i = 0; i <= samples; i++) {
    const p = points[i]
    const tangent = curve.getTangentAt(i / samples)
    const len = Math.hypot(tangent.x, tangent.z) || 1
    const nx = -tangent.z / len
    const nz = tangent.x / len
    if (i > 0) distance += p.distanceTo(points[i - 1])

    for (const side of [-1, 1]) {
      const x = p.x + nx * width * 0.5 * side
      const z = p.z + nz * width * 0.5 * side
      positions.push(x, getTerrainHeight(x, z) + yOffset, z)
      uvs.push(side < 0 ? 0 : 1, distance * vScale)
    }
  }

  for (let i = 0; i < samples; i++) {
    const a = i * 2
    const b = a + 1
    const c = a + 2
    const d = a + 3
    indices.push(a, b, c, b, d, c)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// =====================================================================
// 1. Terrain resolusi tinggi & dinding penampang strata
// =====================================================================

function buildTerrain(textures) {
  const geometry = new THREE.PlaneGeometry(24, 16, 160, 112)
  geometry.rotateX(-Math.PI / 2)

  const pos = geometry.attributes.position
  const colors = []
  const c = {
    scorched: new THREE.Color(0x292524),
    craterRim: new THREE.Color(0x94a3b8),
    upperRock: new THREE.Color(0x475569),
    forestDark: new THREE.Color(0x14532d),
    forestBright: new THREE.Color(0x16a34a),
    wetSoil: new THREE.Color(0x713f12),
    wetSoilDark: new THREE.Color(0x451a03),
    debris: new THREE.Color(0x78350f),
    mudBank: new THREE.Color(0x3f2a1d),
    sand: new THREE.Color(0xd9a043),
    seaFloor: new THREE.Color(0x1e293b),
  }

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const y = getTerrainHeight(x, z)
    pos.setY(i, y)

    const r = Math.hypot(x, z + 1)
    const angle = Math.atan2(z + 1, x)
    const scarpE = Math.hypot((x - 5.2) / 1.7, (z - 1.35) / 1.3)
    const isScarp = scarpE < 0.98 && y > 0.55
    const isMound = Math.hypot(x - 5.4, z - 3.0) < 0.85 && y > 0.3
    const laharDist = x < -3.2 && z > 1.6 ? distanceToPolyline(x, z, LAHAR_SAMPLES) : 99
    const col = new THREE.Color()

    if (r < 0.95) {
      col.copy(c.scorched)
    } else if (y > 6.2) {
      col.copy(c.upperRock).lerp(c.craterRim, Math.min(1, (y - 6.2) / 1.2))
    } else if (y > 3.0) {
      col.copy(c.forestDark).lerp(c.upperRock, smoothstep(3.0, 5.0, y))
    } else if (isScarp) {
      col.copy(c.wetSoil).lerp(c.wetSoilDark, hash2D(x, z))
    } else if (isMound) {
      col.copy(c.debris)
    } else if (laharDist < 0.75) {
      col.copy(c.mudBank)
    } else if (x > 6.2 && y <= 0.5 && y >= -0.35) {
      col.copy(c.sand)
    } else if (y < -0.35) {
      col.copy(c.seaFloor)
    } else {
      col.copy(c.forestBright).lerp(c.forestDark, Math.min(1, Math.max(0, (y - 0.15) / 2.6)))
    }

    // Pertegas bayangan jurang radial pada lereng gunung
    if (r > 1.3 && r < 6.8 && Math.sin(angle * 14 + r * 1.8) < -0.55) {
      col.multiplyScalar(0.8)
    }
    col.multiplyScalar(0.93 + hash2D(x, z) * 0.12)
    colors.push(col.r, col.g, col.b)
  }

  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      bumpMap: textures.rockNoise,
      bumpScale: 1.2,
    }),
  )
  return withShadows(mesh)
}

function buildStrataWalls(textures) {
  const group = new THREE.Group()
  const bottomY = -4.5

  const strataMat = (color) =>
    new THREE.MeshStandardMaterial({
      color,
      map: textures.strata,
      bumpMap: textures.strata,
      bumpScale: 2,
      roughness: 0.92,
      side: THREE.DoubleSide,
    })
  const materials = [strataMat(0x5c260a), strataMat(0x71330c), strataMat(0x111827)]

  const layerRange = (topY, layer) => {
    const soilBottom = Math.min(topY - 0.25, -0.65)
    if (layer === 0) return [topY, soilBottom]
    if (layer === 1) return [soilBottom, -2.3]
    return [-2.3, bottomY]
  }

  function buildStrip(samples, getPoint, length, layer) {
    const positions = []
    const uvs = []
    const indices = []

    for (let s = 0; s <= samples; s++) {
      const t = s / samples
      const { x, z } = getPoint(t)
      const [top, bottom] = layerRange(getTerrainHeight(x, z), layer)
      const u = (t * length) / 3.2
      positions.push(x, top, z, x, bottom, z)
      uvs.push(u, top / 3.2, u, bottom / 3.2)
    }
    for (let s = 0; s < samples; s++) {
      const a = s * 2
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return withShadows(new THREE.Mesh(geometry, materials[layer]), false, true)
  }

  const sides = [
    { samples: 160, length: 24, getPoint: (t) => ({ x: -12 + t * 24, z: 8 }) },
    { samples: 160, length: 24, getPoint: (t) => ({ x: 12 - t * 24, z: -8 }) },
    { samples: 112, length: 16, getPoint: (t) => ({ x: -12, z: -8 + t * 16 }) },
    { samples: 112, length: 16, getPoint: (t) => ({ x: 12, z: 8 - t * 16 }) },
  ]
  sides.forEach((side) => {
    for (let layer = 0; layer < 3; layer++) {
      group.add(buildStrip(side.samples, side.getPoint, side.length, layer))
    }
  })

  const bottomCap = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), stylizedMat(0x0f172a))
  bottomCap.rotation.x = Math.PI / 2
  bottomCap.position.y = bottomY
  group.add(bottomCap)

  return group
}

// =====================================================================
// 2. Gunung api: kubah lava retak, urat lava, bebatuan vulkanik
// =====================================================================

function buildVolcano(textures, rand) {
  const group = new THREE.Group()
  const instanced = []

  const lavaMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.lavaCrack,
    emissive: 0xffffff,
    emissiveMap: textures.lavaCrack,
    emissiveIntensity: 1.8,
    roughness: 0.6,
    metalness: 0.04,
  })

  const lavaDome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 3), lavaMaterial)
  lavaDome.position.set(0, 6.7, -1)
  lavaDome.scale.set(1.08, 0.72, 1.08)
  group.add(markBloom(lavaDome))

  // Serpihan kerak basal gelap di atas kubah
  const crustMaterial = stylizedMat(0x1c1917, { roughness: 0.95 })
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand() * 0.4
    const shard = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.2 + rand() * 0.08, 0),
      crustMaterial,
    )
    shard.position.set(Math.cos(a) * 0.55, 7.25 + rand() * 0.05, -1 + Math.sin(a) * 0.55)
    shard.scale.set(1.2, 0.4, 0.9)
    shard.rotation.y = rand() * Math.PI
    group.add(withShadows(shard))
  }

  // Urat aliran lava tipis di bibir kawah
  const veinMaterial = new THREE.MeshStandardMaterial({
    color: 0x7c2d12,
    emissive: 0xff5a00,
    emissiveIntensity: 2.4,
    roughness: 0.4,
  })
  const lavaVeins = []
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.25 + rand() * 0.2
    const points = []
    for (let k = 0; k <= 7; k++) {
      const rr = 1.02 + k * 0.24
      const wiggle = Math.sin(k * 1.7 + i) * 0.08
      const px = Math.cos(a) * rr - Math.sin(a) * wiggle
      const pz = -1 + Math.sin(a) * rr + Math.cos(a) * wiggle
      points.push(new THREE.Vector3(px, getTerrainHeight(px, pz) + 0.05, pz))
    }
    const vein = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 28, 0.038, 5, false),
      veinMaterial,
    )
    lavaVeins.push(vein)
    group.add(markBloom(vein))
  }

  // Bebatuan vulkanik besar tersebar di lereng atas (InstancedMesh)
  const boulderCount = 28
  const boulders = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    stylizedMat(0xffffff, { roughness: 0.95 }),
    boulderCount,
  )
  const dummy = new THREE.Object3D()
  const tones = [0x292524, 0x3b3532, 0x1c1917].map((hex) => new THREE.Color(hex))
  for (let i = 0; i < boulderCount; i++) {
    const rr = 1.75 + rand() * 2.2
    const a = rand() * Math.PI * 2
    const x = Math.cos(a) * rr
    const z = -1 + Math.sin(a) * rr
    const s = 0.1 + rand() * 0.24
    dummy.position.set(x, getTerrainHeight(x, z) + s * 0.35, z)
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI)
    dummy.scale.set(s * 1.2, s * 0.8, s)
    dummy.updateMatrix()
    boulders.setMatrixAt(i, dummy.matrix)
    boulders.setColorAt(i, tones[i % tones.length])
  }
  boulders.computeBoundingSphere()
  group.add(withShadows(boulders))
  instanced.push(boulders)

  return { group, lavaMaterial, veinMaterial, lavaDome, lavaVeins, instanced }
}

// =====================================================================
// 3. Kantong magma, pipa kepundan & urat dike di penampang depan (z = 8)
// =====================================================================

function buildMagmaCutaway(lavaMaterial) {
  const group = new THREE.Group()

  // Bayangan rongga gelap di sekeliling kantong magma
  const cavity = new THREE.Mesh(
    new THREE.CircleGeometry(2.7, 48),
    stylizedMat(0x1c1917, { roughness: 1 }),
  )
  cavity.scale.set(1, 0.66, 1)
  cavity.position.set(0, -2.5, 8.012)
  group.add(cavity)

  // Kantong magma setengah bola menonjol dengan kerak retak berpendar
  const chamber = new THREE.Mesh(new THREE.SphereGeometry(1.95, 40, 24, 0, Math.PI), lavaMaterial)
  chamber.scale.set(1.28, 0.8, 0.3)
  chamber.position.set(0, -2.5, 8.02)
  group.add(markBloom(chamber))

  const conduitMaterial = new THREE.MeshStandardMaterial({
    color: 0x9a3412,
    emissive: 0xff6a00,
    emissiveIntensity: 2.0,
    roughness: 0.45,
  })

  const conduitCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.0, 8.05),
    new THREE.Vector3(0.18, -0.55, 8.05),
    new THREE.Vector3(-0.12, -0.1, 8.05),
    new THREE.Vector3(0.06, getTerrainHeight(0.06, 8) - 0.08, 8.05),
  ])
  group.add(
    markBloom(new THREE.Mesh(new THREE.TubeGeometry(conduitCurve, 24, 0.13, 8), conduitMaterial)),
  )

  const dikes = [
    [
      [-1.9, -2.1],
      [-2.5, -1.6],
      [-3.1, -1.2],
    ],
    [
      [2.0, -2.75],
      [2.7, -2.6],
      [3.5, -2.68],
    ],
  ]
  dikes.forEach((path, index) => {
    const curve = new THREE.CatmullRomCurve3(path.map(([x, y]) => new THREE.Vector3(x, y, 8.04)))
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 16, index === 0 ? 0.06 : 0.055, 6),
      conduitMaterial,
    )
    group.add(markBloom(tube))
  })

  return { group, conduitMaterial }
}

// =====================================================================
// 4. Atlas Tekstur 64x64 + Efek Partikel GPU-Shader (1 Draw Call / Efek)
//    - Asap kawah lembut & transparan (tanpa gumpalan bulat keras)
//    - Awan panas guguran kelabu-cokelat terang menempel lembah lereng
//    - Hujan abu & bara pijar (seluruh gerak di vertex shader)
// =====================================================================

/**
 * Satu atlas tekstur prosedural 64x64 (grid 2x2):
 * (0,0) puff asap kawah sangat lembut, (1,0) gumpalan bergelombang awan panas,
 * (0,1) bara pijar lembut, (1,1) butir abu vulkanik.
 */
function createParticleAtlasTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, 64, 64)

  const drawSoftRadial = (cx, cy, r, stops) => {
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    stops.forEach(([pos, col]) => grad.addColorStop(pos, col))
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Kuadran (0,0): Puff asap kawah ekstra lembut (Gaussian-like falloff)
  drawSoftRadial(16, 16, 15, [
    [0.0, 'rgba(255,255,255,0.92)'],
    [0.35, 'rgba(255,255,255,0.58)'],
    [0.7, 'rgba(255,255,255,0.18)'],
    [1.0, 'rgba(255,255,255,0.0)'],
  ])

  // Kuadran (1,0): Puff awan panas bergelombang (multi-lobe halus)
  drawSoftRadial(48, 16, 14, [
    [0.0, 'rgba(255,255,255,0.85)'],
    [0.45, 'rgba(255,255,255,0.48)'],
    [0.82, 'rgba(255,255,255,0.12)'],
    [1.0, 'rgba(255,255,255,0.0)'],
  ])
  drawSoftRadial(43, 13, 8, [
    [0.0, 'rgba(255,255,255,0.45)'],
    [1.0, 'rgba(255,255,255,0.0)'],
  ])
  drawSoftRadial(53, 19, 8, [
    [0.0, 'rgba(255,255,255,0.38)'],
    [1.0, 'rgba(255,255,255,0.0)'],
  ])

  // Kuadran (0,1): Bara pijar (inti terang, pinggir lembut)
  drawSoftRadial(16, 48, 12, [
    [0.0, 'rgba(255,255,255,1.0)'],
    [0.32, 'rgba(255,220,140,0.82)'],
    [0.72, 'rgba(255,120,30,0.22)'],
    [1.0, 'rgba(255,80,10,0.0)'],
  ])

  // Kuadran (1,1): Butir abu vulkanik lembut
  drawSoftRadial(48, 48, 10, [
    [0.0, 'rgba(255,255,255,0.95)'],
    [0.5, 'rgba(255,255,255,0.45)'],
    [1.0, 'rgba(255,255,255,0.0)'],
  ])

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
}

function buildPyroclasticFlow(rand, atlasTexture, isMobile = false) {
  const maxCount = isMobile ? 38 : 80
  const sampleCount = 16
  const curveSamples = Array.from({ length: sampleCount }, (_, i) => {
    const t = i / (sampleCount - 1)
    const pt = pyroCurve.getPointAt(t)
    return new THREE.Vector3(pt.x, getTerrainHeight(pt.x, pt.z) + 0.35, pt.z)
  })
  const tangentSamples = Array.from({ length: sampleCount }, (_, i) => {
    const t = i / (sampleCount - 1)
    const tg = pyroCurve.getTangentAt(t)
    const len = Math.hypot(tg.x, tg.z) || 1
    return new THREE.Vector3(-tg.z / len, 0, tg.x / len)
  })

  const positions = new Float32Array(maxCount * 3)
  const phases = new Float32Array(maxCount)
  const laterals = new Float32Array(maxCount)
  const scales = new Float32Array(maxCount)

  for (let i = 0; i < maxCount; i++) {
    positions[i * 3] = curveSamples[0].x
    positions[i * 3 + 1] = curveSamples[0].y
    positions[i * 3 + 2] = curveSamples[0].z
    phases[i] = i / maxCount + rand() * 0.03
    laterals[i] = (rand() - 0.5) * 1.4
    scales[i] = 0.78 + rand() * 0.45
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
  geometry.setAttribute('aLateral', new THREE.BufferAttribute(laterals, 1))
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1))

  const uniforms = {
    uTime: { value: 0 },
    uSpeed: { value: 0.095 },
    uAtlas: { value: atlasTexture },
    uPointScale: { value: isMobile ? 250 : 320 },
    uOpacity: { value: 0.54 },
    uCurve: { value: curveSamples },
    uSide: { value: tangentSamples },
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uPointScale;
      uniform vec3 uCurve[16];
      uniform vec3 uSide[16];
      attribute float aPhase;
      attribute float aLateral;
      attribute float aScale;
      varying float vProgress;
      varying float vAlpha;

      void main() {
        float p = fract(aPhase + uTime * uSpeed);
        float fIdx = p * 15.0;
        int i0 = int(floor(fIdx));
        int i1 = min(i0 + 1, 15);
        float frac = fract(fIdx);

        vec3 basePos = mix(uCurve[i0], uCurve[i1], frac);
        vec3 sideVec = mix(uSide[i0], uSide[i1], frac);

        float billow = sin(uTime * 2.4 + aPhase * 28.0) * 0.14;
        float spread = aLateral * (0.32 + p * 0.92);
        vec3 worldPos = basePos + sideVec * spread + vec3(0.0, 0.25 + p * 0.85 + billow * (0.3 + p), 0.0);

        float fadeIn = smoothstep(0.0, 0.09, p);
        float fadeOut = 1.0 - smoothstep(0.76, 1.0, p);
        vProgress = p;
        vAlpha = fadeIn * fadeOut;

        vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
        float size = (0.9 + p * 2.15) * aScale;
        gl_PointSize = clamp(size * uPointScale / max(-mvPosition.z, 1.0), 8.0, 128.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uOpacity;
      varying float vProgress;
      varying float vAlpha;

      void main() {
        // Kuadran (1,0): gumpalan bergelombang halus (x: 0.5..1.0, y: 0.5..1.0)
        vec2 uv = vec2(0.5 + gl_PointCoord.x * 0.5, 0.5 + (1.0 - gl_PointCoord.y) * 0.5);
        vec4 tex = texture2D(uAtlas, uv);
        if (tex.a < 0.02) discard;

        // Kelabu-cokelat terang yang memudar lembut sepanjang lembah lereng
        vec3 nearVent = vec3(0.84, 0.78, 0.71);
        vec3 midSlope = vec3(0.73, 0.68, 0.63);
        vec3 toeCloud = vec3(0.58, 0.55, 0.52);
        vec3 col = vProgress < 0.35
          ? mix(nearVent, midSlope, vProgress / 0.35)
          : mix(midSlope, toeCloud, (vProgress - 0.35) / 0.65);

        gl_FragColor = vec4(col, tex.a * vAlpha * uOpacity);
      }
    `,
  })

  const mesh = new THREE.Points(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.userData.skipBloomPass = true

  function setQualityScale(ratio = 1) {
    const active = Math.max(12, Math.round(maxCount * ratio))
    geometry.setDrawRange(0, active)
  }

  function update(elapsed, speedMult = 1) {
    uniforms.uTime.value = elapsed
    uniforms.uSpeed.value = 0.082 * speedMult
  }

  return { mesh, update, setQualityScale }
}

function buildAshColumn(rand, atlasTexture, isMobile = false) {
  const maxCount = isMobile ? 105 : 240
  const positions = new Float32Array(maxCount * 3)
  const phases = new Float32Array(maxCount)
  const jitters = new Float32Array(maxCount * 3)
  const scales = new Float32Array(maxCount)
  const rotations = new Float32Array(maxCount * 2) // [initAngle, rotSpeed]

  for (let i = 0; i < maxCount; i++) {
    positions[i * 3] = 0
    positions[i * 3 + 1] = 7.25
    positions[i * 3 + 2] = -1.0
    phases[i] = i / maxCount + rand() * 0.018
    jitters[i * 3] = (rand() - 0.5) * 1.25
    jitters[i * 3 + 1] = (rand() - 0.5) * 0.52
    jitters[i * 3 + 2] = (rand() - 0.5) * 1.25
    scales[i] = 0.78 + rand() * 0.62
    rotations[i * 2] = rand() * Math.PI * 2
    rotations[i * 2 + 1] = (rand() - 0.5) * 0.75
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
  geometry.setAttribute('aJitter', new THREE.BufferAttribute(jitters, 3))
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1))
  geometry.setAttribute('aRotation', new THREE.BufferAttribute(rotations, 2))

  const uniforms = {
    uTime: { value: 0 },
    uHeight: { value: 0.6 },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uOpacity: { value: 0.5 },
    uColor: { value: new THREE.Color(0xcbd5e1) },
    uAtlas: { value: atlasTexture },
    uPointScale: { value: isMobile ? 275 : 355 },
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeight;
      uniform vec2 uWindDir;
      uniform float uOpacity;
      uniform float uPointScale;
      attribute float aPhase;
      attribute vec3 aJitter;
      attribute float aScale;
      attribute vec2 aRotation;
      varying float vAlpha;
      varying float vHeightRatio;
      varying float vAngle;

      void main() {
        float speed = 0.044 + uOpacity * 0.034;
        float p = fract(aPhase + uTime * speed);

        // Kurva kolom asap natural: naik tegak dari kawah lalu melengkung halus mengikuti arah angin API
        vec3 p0 = vec3(0.0, 7.1, -1.0);
        vec3 p1 = vec3(
          uWindDir.x * (0.4 + uHeight * 0.45),
          7.1 + 2.6 * uHeight,
          -1.0 + uWindDir.y * (0.4 + uHeight * 0.45)
        );
        vec3 p2 = vec3(
          uWindDir.x * (2.1 + 2.6 * uHeight),
          7.1 + 4.1 * uHeight,
          -1.0 + uWindDir.y * (2.1 + 2.6 * uHeight)
        );

        float inv = 1.0 - p;
        vec3 bezierPos = inv * inv * p0 + 2.0 * inv * p * p1 + p * p * p2;

        // Turbulensi multi-frekuensi agar kepulan asap bergulung organik
        float swirlX = sin(uTime * 1.1 + aPhase * 24.0) * 0.22 * p + cos(uTime * 0.65 + aPhase * 11.0) * 0.14 * p;
        float swirlZ = cos(uTime * 0.95 + aPhase * 19.0) * 0.22 * p - sin(uTime * 0.55 + aPhase * 13.0) * 0.14 * p;
        float radiusSpread = 0.18 + pow(p, 0.85) * (1.05 + uOpacity * 0.35);
        vec3 spread = vec3(
          aJitter.x * radiusSpread + swirlX,
          aJitter.y * (0.25 + p * 0.9),
          aJitter.z * radiusSpread + swirlZ
        );
        vec3 worldPos = bezierPos + spread;

        // Muncul pekat dari kawah dan memudar halus saat terbawa angin
        float fadeIn = smoothstep(0.0, 0.08, p);
        float fadeOut = 1.0 - smoothstep(0.58, 1.0, p);
        vAlpha = fadeIn * fadeOut;
        vHeightRatio = p;
        vAngle = aRotation.x + uTime * aRotation.y + p * 1.4;

        vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
        float thicknessScale = 0.92 + uOpacity * 0.72;
        float size = (1.15 + pow(p, 0.78) * 2.85) * aScale * thicknessScale;
        gl_PointSize = clamp(size * uPointScale / max(-mvPosition.z, 1.0), 10.0, 165.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vHeightRatio;
      varying float vAngle;

      void main() {
        // Putar setiap partikel asap agar tidak tampak seragam
        vec2 centered = gl_PointCoord - vec2(0.5);
        float c = cos(vAngle);
        float s = sin(vAngle);
        vec2 rotCoord = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + vec2(0.5);
        if (rotCoord.x < 0.0 || rotCoord.x > 1.0 || rotCoord.y < 0.0 || rotCoord.y > 1.0) discard;

        // Kuadran (0,0): puff asap lembut (x: 0.0..0.5, y: 0.5..1.0)
        vec2 uv = vec2(rotCoord.x * 0.5, 0.5 + (1.0 - rotCoord.y) * 0.5);
        vec4 tex = texture2D(uAtlas, uv);
        if (tex.a < 0.015) discard;

        // Pencahayaan volumetrik: sisi bawah kepulan lebih teduh/berisi agar kontras jelas di langit terang
        float lightGrad = clamp(dot(normalize(centered + vec2(0.0001)), normalize(vec2(0.32, -0.82))) * 0.5 + 0.5, 0.0, 1.0);
        vec3 shadowCol = uColor * vec3(0.64, 0.67, 0.73);
        vec3 litCol = min(vec3(0.99), uColor * vec3(1.02, 1.01, 1.0) + vec3(0.04));
        vec3 puffColor = mix(shadowCol, litCol, smoothstep(0.15, 0.85, lightGrad));

        // Inti dekat kawah sedikit lebih pekat & berdimensi, puncak membaur lembut ke langit
        vec3 finalColor = mix(puffColor * 0.92, puffColor, smoothstep(0.0, 0.65, vHeightRatio));
        float densityFactor = clamp(0.52 + uOpacity * 0.55, 0.48, 0.92);
        float layeredAlpha = pow(tex.a, 0.82) * vAlpha * densityFactor;
        gl_FragColor = vec4(finalColor, layeredAlpha);
      }
    `,
  })

  const mesh = new THREE.Points(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  mesh.userData.skipBloomPass = true

  function setQualityScale(ratio = 1) {
    const active = Math.max(48, Math.round(maxCount * ratio))
    geometry.setDrawRange(0, active)
  }

  function update(elapsed, simState = null) {
    uniforms.uTime.value = elapsed
    const hScale = simState ? Math.max(0.48, simState.ashColumnHeight ?? 0.75) : 0.82
    const density = simState ? Math.max(0.35, Math.min(0.95, simState.ashDensity ?? 0.58)) : 0.62
    const angle = simState ? (simState.windDirectionAngle ?? -0.05) : -0.05

    uniforms.uHeight.value = hScale
    uniforms.uOpacity.value = density
    uniforms.uWindDir.value.set(Math.cos(angle), Math.sin(angle))
    uniforms.uColor.value.setHex(simState?.ashColorHex ?? simState?.plumeColorHex ?? 0xcbd5e1)
  }

  return { mesh, update, setQualityScale }
}

function buildAshParticles(atlasTexture, isMobile = false) {
  const maxCount = isMobile ? 24 : 90
  const positions = new Float32Array(maxCount * 3)
  const phases = new Float32Array(maxCount)
  const spreads = new Float32Array(maxCount * 3)

  for (let i = 0; i < maxCount; i++) {
    positions[i * 3] = 0
    positions[i * 3 + 1] = 8.5
    positions[i * 3 + 2] = -1.0
    phases[i] = i / maxCount + Math.random() * 0.05
    spreads[i * 3] = (Math.random() - 0.5) * 3.0
    spreads[i * 3 + 1] = Math.random() * 2.0
    spreads[i * 3 + 2] = (Math.random() - 0.5) * 3.0
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
  geometry.setAttribute('aSpread', new THREE.BufferAttribute(spreads, 3))

  const uniforms = {
    uTime: { value: 0 },
    uHeight: { value: 0.8 },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uOpacity: { value: 0.45 },
    uColor: { value: new THREE.Color(0x94a3b8) },
    uAtlas: { value: atlasTexture },
    uPointScale: { value: isMobile ? 65 : 85 },
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeight;
      uniform vec2 uWindDir;
      uniform float uPointScale;
      attribute float aPhase;
      attribute vec3 aSpread;
      varying float vAlpha;

      void main() {
        float p = fract(aPhase + uTime * 0.075);
        float drift = 0.9 + p * (4.2 + uHeight * 2.2);
        vec3 worldPos = vec3(
          uWindDir.x * drift + aSpread.x * (0.4 + p * 0.8),
          7.6 + uHeight * 2.6 + aSpread.y - p * (5.2 + uHeight * 1.4),
          -1.0 + uWindDir.y * drift + aSpread.z * (0.4 + p * 0.8)
        );
        vAlpha = smoothstep(0.0, 0.12, p) * (1.0 - smoothstep(0.78, 1.0, p));
        vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
        gl_PointSize = clamp(0.18 * uPointScale / max(-mvPosition.z, 1.0), 2.0, 7.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;

      void main() {
        // Kuadran (1,1): butir abu lembut (x: 0.5..1.0, y: 0.0..0.5)
        vec2 uv = vec2(0.5 + gl_PointCoord.x * 0.5, (1.0 - gl_PointCoord.y) * 0.5);
        vec4 tex = texture2D(uAtlas, uv);
        if (tex.a < 0.05) discard;
        gl_FragColor = vec4(uColor, tex.a * vAlpha * uOpacity);
      }
    `,
  })

  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  points.userData.skipBloomPass = true

  function setQualityScale(ratio = 1) {
    const active = Math.max(8, Math.round(maxCount * ratio))
    geometry.setDrawRange(0, active)
  }

  function update(elapsed, simState = null) {
    uniforms.uTime.value = elapsed
    const angle = simState ? (simState.windDirectionAngle ?? 0) : 0
    uniforms.uWindDir.value.set(Math.cos(angle), Math.sin(angle))
    uniforms.uHeight.value = simState ? Math.max(0.45, simState.ashColumnHeight ?? 0.72) : 0.82
    uniforms.uColor.value.setHex(simState?.ashColorHex ?? simState?.plumeColorHex ?? 0x94a3b8)
    uniforms.uOpacity.value = simState
      ? Math.max(0.42, Math.min(0.72, (simState.ashDensity ?? 0.5) * 0.95))
      : 0.55
  }

  return { points, update, setQualityScale }
}

function buildEmbers(atlasTexture, isMobile = false) {
  const maxCount = isMobile ? 16 : 50
  const positions = new Float32Array(maxCount * 3)
  const phases = new Float32Array(maxCount)
  const dirs = new Float32Array(maxCount * 3)

  for (let i = 0; i < maxCount; i++) {
    positions[i * 3] = 0
    positions[i * 3 + 1] = 7.1
    positions[i * 3 + 2] = -1.0
    phases[i] = i / maxCount + Math.random() * 0.04
    dirs[i * 3] = (Math.random() - 0.5) * 1.4
    dirs[i * 3 + 1] = 1.4 + Math.random() * 1.8
    dirs[i * 3 + 2] = (Math.random() - 0.5) * 1.4
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
  geometry.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3))

  const uniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1.0 },
    uAtlas: { value: atlasTexture },
    uPointScale: { value: isMobile ? 95 : 120 },
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uPointScale;
      attribute float aPhase;
      attribute vec3 aDir;
      varying float vAlpha;

      void main() {
        float p = fract(aPhase + uTime * (0.28 + uIntensity * 0.14));
        vec3 worldPos = vec3(
          aDir.x * p * (0.8 + uIntensity * 0.3),
          7.05 + aDir.y * p * (0.7 + uIntensity * 0.55) - p * p * 0.65,
          -1.0 + aDir.z * p * (0.8 + uIntensity * 0.3)
        );
        vAlpha = smoothstep(0.0, 0.12, p) * (1.0 - smoothstep(0.65, 1.0, p));
        vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
        gl_PointSize = clamp(0.28 * uPointScale / max(-mvPosition.z, 1.0), 3.0, 12.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying float vAlpha;

      void main() {
        // Kuadran (0,1): bara pijar (x: 0.0..0.5, y: 0.0..0.5)
        vec2 uv = vec2(gl_PointCoord.x * 0.5, (1.0 - gl_PointCoord.y) * 0.5);
        vec4 tex = texture2D(uAtlas, uv);
        if (tex.a < 0.05) discard;
        gl_FragColor = vec4(vec3(1.0, 0.52, 0.14) * 1.8, tex.a * vAlpha);
      }
    `,
  })

  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  markBloom(points)

  function setQualityScale(ratio = 1) {
    const active = Math.max(6, Math.round(maxCount * ratio))
    geometry.setDrawRange(0, active)
  }

  function update(elapsed, intensity = 1) {
    uniforms.uTime.value = elapsed
    uniforms.uIntensity.value = intensity
  }

  return { points, update, setQualityScale }
}

// =====================================================================
// 5. Lahar hujan berkilau + bongkahan batu & kayu hanyut
// =====================================================================

function buildLahar(textures, rand) {
  const group = new THREE.Group()

  const bank = new THREE.Mesh(
    buildRibbonGeometry(laharCurve, 110, 1.35, 0.035, 0.6),
    new THREE.MeshStandardMaterial({
      color: 0x422d1e,
      roughness: 0.7,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  group.add(withShadows(bank, false, true))

  const mud = new THREE.Mesh(
    buildRibbonGeometry(laharCurve, 110, 0.85, 0.075, 0.45),
    new THREE.MeshStandardMaterial({
      color: 0x2b1b11,
      roughness: 0.25,
      metalness: 0.12,
      bumpMap: textures.laharRipple,
      bumpScale: 1.4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  )
  group.add(withShadows(mud, false, true))

  const boulderGeometry = new THREE.DodecahedronGeometry(1, 0)
  const boulderMaterial = stylizedMat(0x292524, { roughness: 0.9 })
  const logGeometry = new THREE.CylinderGeometry(0.05, 0.06, 0.75, 7)
  const logMaterial = stylizedMat(0x78350f)

  const debris = Array.from({ length: 7 }, (_, i) => {
    const isLog = i >= 4
    const mesh = new THREE.Mesh(
      isLog ? logGeometry : boulderGeometry,
      isLog ? logMaterial : boulderMaterial,
    )
    group.add(withShadows(mesh))
    return { mesh, isLog, phase: i / 7 + rand() * 0.04, size: isLog ? 1 : 0.14 + rand() * 0.1 }
  })

  function update(elapsed, dt) {
    textures.laharRipple.offset.y -= dt * 0.35

    debris.forEach((d) => {
      const p = (d.phase + elapsed * 0.028) % 1
      const point = laharCurve.getPointAt(p)
      const tangent = laharCurve.getTangentAt(p)
      const fade = smoothstep(0, 0.06, p) * (1 - smoothstep(0.92, 1, p))
      d.mesh.position.set(point.x, getTerrainHeight(point.x, point.z) + 0.12, point.z)
      d.mesh.scale.setScalar(Math.max(0.001, d.size * fade))

      if (d.isLog) {
        d.mesh.rotation.set(
          Math.sin(elapsed + d.phase * 9) * 0.15,
          Math.atan2(tangent.x, tangent.z),
          Math.PI / 2,
        )
      } else {
        d.mesh.rotation.set(elapsed * 1.4 + d.phase * 6, d.phase * 3, elapsed * 0.9)
      }
    })
  }

  return { group, update }
}

// =====================================================================
// 6. Pemukiman Indonesia detail, jalan desa, tiang listrik & pos PVMBG
// =====================================================================

function createHouseKit() {
  return {
    geo: {
      foundation: new THREE.BoxGeometry(1.02, 0.08, 1.3),
      wall: new THREE.BoxGeometry(0.92, 0.6, 0.84),
      roof: new THREE.ConeGeometry(0.82, 0.52, 4),
      vent: new THREE.BoxGeometry(0.11, 0.2, 0.11),
      porchRoof: new THREE.BoxGeometry(1.02, 0.04, 0.46),
      post: new THREE.CylinderGeometry(0.025, 0.025, 0.56, 6),
      doorFrame: new THREE.BoxGeometry(0.27, 0.4, 0.02),
      door: new THREE.BoxGeometry(0.2, 0.34, 0.02),
      windowFrame: new THREE.BoxGeometry(0.28, 0.22, 0.02),
      glass: new THREE.BoxGeometry(0.21, 0.15, 0.02),
    },
    mat: {
      foundation: stylizedMat(0x64748b),
      wall: stylizedMat(0xd6cfc2, { roughness: 0.8 }),
      vent: stylizedMat(0x44403c),
      post: stylizedMat(0x5c260a),
      frame: stylizedMat(0x3b1503),
      door: stylizedMat(0x92400e),
      glass: stylizedMat(0x0284c7, {
        emissive: 0x0369a1,
        emissiveIntensity: 0.28,
        roughness: 0.15,
        metalness: 0.3,
      }),
    },
    roofs: [0xb91c1c, 0x9a3412, 0x7c2d12, 0x334155, 0x0f766e].map((hex) =>
      stylizedMat(hex, { roughness: 0.65 }),
    ),
  }
}

/**
 * Rumah warga bergaya Indonesia: pondasi, dinding, atap limas, ventilasi atap, teras bertiang,
 * serta pintu & jendela dengan kusen kontras.
 *
 * @param {ReturnType<typeof createHouseKit>} kit - Geometri & material bersama.
 * @param {THREE.Material} roofMaterial - Material atap (terakota / seng).
 * @param {number} [scale=1]
 * @returns {THREE.Group}
 */
export function createIndonesianHouse(kit, roofMaterial, scale = 1) {
  const house = new THREE.Group()
  const add = (geometry, material, x, y, z, ry = 0, rx = 0) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, 0)
    house.add(withShadows(mesh))
  }

  add(kit.geo.foundation, kit.mat.foundation, 0, 0.04, 0.12)
  add(kit.geo.wall, kit.mat.wall, 0, 0.38, 0)
  add(kit.geo.roof, roofMaterial, 0, 0.93, 0, Math.PI / 4)
  add(kit.geo.vent, kit.mat.vent, 0.2, 1.06, -0.12)

  // Teras depan
  add(kit.geo.porchRoof, roofMaterial, 0, 0.64, 0.62, 0, 0.22)
  add(kit.geo.post, kit.mat.post, -0.4, 0.36, 0.74)
  add(kit.geo.post, kit.mat.post, 0.4, 0.36, 0.74)

  // Pintu & jendela dengan kusen kontras
  add(kit.geo.doorFrame, kit.mat.frame, 0.14, 0.27, 0.426)
  add(kit.geo.door, kit.mat.door, 0.14, 0.255, 0.438)
  add(kit.geo.windowFrame, kit.mat.frame, -0.24, 0.44, 0.426)
  add(kit.geo.glass, kit.mat.glass, -0.24, 0.44, 0.438)
  add(kit.geo.windowFrame, kit.mat.frame, 0.466, 0.44, 0, Math.PI / 2)
  add(kit.geo.glass, kit.mat.glass, 0.478, 0.44, 0, Math.PI / 2)

  house.scale.setScalar(scale)
  return house
}

const STABLE_HOUSES = [
  { x: -11.0, z: -1.6, rotY: 0, roof: 0, scale: 1 },
  { x: -10.1, z: 1.1, rotY: Math.PI, roof: 3, scale: 0.95 },
  { x: -8.5, z: -1.8, rotY: 0.08, roof: 1, scale: 1 },
  { x: -7.1, z: 0.55, rotY: Math.PI - 0.25, roof: 2, scale: 0.92 },
  { x: -5.7, z: -2.85, rotY: 0.35, roof: 4, scale: 0.9 },
]
const TILTED_HOUSES = [
  { x: -9.35, z: 3.05, rotY: 0.15, roof: 2, tiltX: 0.04 },
  { x: -8.25, z: 3.95, rotY: -0.2, roof: 0, tiltX: -0.08 },
  { x: -7.55, z: 2.65, rotY: 0.32, roof: 1, tiltX: 0.06 },
]
const PVMBG_POST = { x: 2.7, z: 4.5 }

function buildVillage(kit, textures) {
  const group = new THREE.Group()

  // Jalan desa beraspal menuju kaki gunung
  const road = new THREE.Mesh(
    buildRibbonGeometry(roadCurve, 90, 0.72, 0.05, 1 / 2.4),
    new THREE.MeshStandardMaterial({
      map: textures.road,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  )
  group.add(withShadows(road, false, true))

  STABLE_HOUSES.forEach((spec) => {
    const house = createIndonesianHouse(kit, kit.roofs[spec.roof], spec.scale)
    house.position.set(spec.x, getTerrainHeight(spec.x, spec.z) - 0.02, spec.z)
    house.rotation.y = spec.rotY
    group.add(house)
  })

  // Pos Pengamatan Gunung Api (PVMBG) + antena & lampu suar
  const post = createIndonesianHouse(kit, stylizedMat(0xdc2626, { roughness: 0.6 }), 0.95)
  post.position.set(PVMBG_POST.x, getTerrainHeight(PVMBG_POST.x, PVMBG_POST.z) - 0.02, PVMBG_POST.z)
  post.rotation.y = -0.5
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.3, 6), stylizedMat(0x334155))
  mast.position.set(0.32, 1.3, -0.2)
  post.add(withShadows(mast))
  const beaconMaterial = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
  })
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), beaconMaterial)
  beacon.position.set(0.32, 1.98, -0.2)
  post.add(markBloom(beacon))
  group.add(post)

  // Tiang listrik kecil dengan kabel melengkung di sepanjang jalan
  const poleMaterial = stylizedMat(0x475569)
  const cableMaterial = stylizedMat(0x1e293b, { roughness: 0.6 })
  const poleGeometry = new THREE.CylinderGeometry(0.03, 0.035, 1.35, 6)
  const armGeometry = new THREE.BoxGeometry(0.42, 0.035, 0.035)
  const anchors = []

  ;[0.06, 0.27, 0.48, 0.69, 0.9].forEach((u) => {
    const point = roadCurve.getPointAt(u)
    const tangent = roadCurve.getTangentAt(u)
    const len = Math.hypot(tangent.x, tangent.z) || 1
    const nx = -tangent.z / len
    const nz = tangent.x / len
    const px = point.x + nx * 0.55
    const pz = point.z + nz * 0.55
    const baseY = getTerrainHeight(px, pz) - 0.02

    const pole = new THREE.Group()
    pole.position.set(px, baseY, pz)
    pole.rotation.y = Math.atan2(tangent.x, tangent.z)
    const shaft = new THREE.Mesh(poleGeometry, poleMaterial)
    shaft.position.y = 0.675
    pole.add(withShadows(shaft))
    const arm = new THREE.Mesh(armGeometry, poleMaterial)
    arm.position.y = 1.28
    pole.add(withShadows(arm))
    group.add(pole)

    anchors.push([
      new THREE.Vector3(px + nx * 0.19, baseY + 1.3, pz + nz * 0.19),
      new THREE.Vector3(px - nx * 0.19, baseY + 1.3, pz - nz * 0.19),
    ])
  })

  for (let i = 0; i < anchors.length - 1; i++) {
    for (let side = 0; side < 2; side++) {
      const a = anchors[i][side]
      const b = anchors[i + 1][side]
      const mid = a.clone().lerp(b, 0.5)
      mid.y -= 0.22
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 14, 0.008, 4),
        cableMaterial,
      )
      group.add(cable)
    }
  }

  return { group, beaconMaterial }
}

// =====================================================================
// 7. Zona likuefaksi: tanah berlumpur, retakan, sand boils & rumah miring
// =====================================================================

function buildLiquefaction(kit, textures, rand) {
  const group = new THREE.Group()
  const shakeGroup = new THREE.Group()
  group.add(shakeGroup)

  const cx = -8.5
  const cz = 3.5
  const patchTop = getTerrainHeight(cx, cz) + 0.05

  const patch = new THREE.Mesh(
    new THREE.CylinderGeometry(2.55, 2.65, 0.08, 32),
    new THREE.MeshStandardMaterial({
      color: 0x6b6258,
      roughness: 0.92,
      bumpMap: textures.rockNoise,
      bumpScale: 1,
    }),
  )
  patch.position.set(cx, patchTop - 0.04, cz)
  shakeGroup.add(withShadows(patch, false, true))

  // Retakan tanah gelap
  const crackMaterial = stylizedMat(0x1c1917, { roughness: 1 })
  for (let i = 0; i < 10; i++) {
    const length = 0.4 + rand() * 0.6
    const radius = 0.3 + rand() * 1.8
    const a = rand() * Math.PI * 2
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, length), crackMaterial)
    crack.position.set(cx + Math.cos(a) * radius, patchTop + 0.012, cz + Math.sin(a) * radius)
    crack.rotation.y = rand() * Math.PI
    shakeGroup.add(crack)
  }

  // Gundukan semburan pasir (sand boils)
  const wetMaterial = stylizedMat(0x3b3532, { roughness: 0.4 })
  const sandMaterial = stylizedMat(0xa8a29e)
  ;[
    [-8.7, 2.6],
    [-7.4, 3.75],
    [-9.4, 4.1],
    [-8.0, 3.2],
  ].forEach(([x, z]) => {
    const ring = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), wetMaterial)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(x, patchTop + 0.008, z)
    shakeGroup.add(ring)

    const boil = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.14, 14), sandMaterial)
    boil.position.set(x, patchTop + 0.07, z)
    shakeGroup.add(withShadows(boil))
  })

  // 3 rumah miring (rotation.z = 0.14) yang amblas ke tanah jenuh air
  const tiltedHouses = TILTED_HOUSES.map((spec) => {
    const house = createIndonesianHouse(kit, kit.roofs[spec.roof], 0.96)
    const baseY = patchTop - 0.1
    house.position.set(spec.x, baseY, spec.z)
    house.rotation.set(spec.tiltX, spec.rotY, 0.14)
    house.userData = { baseY, baseRotZ: 0.14 }
    shakeGroup.add(house)
    return house
  })

  // Lapisan pasir jenuh air terlihat di potongan depan
  const saturatedLayer = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.0, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.3,
      roughness: 0.3,
      bumpMap: textures.oceanRipple,
      bumpScale: 1,
    }),
  )
  saturatedLayer.position.set(cx, -0.85, 8.03)
  group.add(saturatedLayer)

  function update(elapsed, isActive) {
    if (isActive) {
      shakeGroup.position.set(
        Math.sin(elapsed * 31) * 0.035,
        Math.abs(Math.sin(elapsed * 23)) * 0.012,
        Math.cos(elapsed * 27) * 0.03,
      )
      tiltedHouses.forEach((house, i) => {
        house.rotation.z = house.userData.baseRotZ + Math.sin(elapsed * 19 + i) * 0.035
        house.position.y = house.userData.baseY - (Math.sin(elapsed * 7 + i) * 0.5 + 0.5) * 0.03
      })
    } else {
      shakeGroup.position.multiplyScalar(0.8)
      tiltedHouses.forEach((house) => {
        house.rotation.z = lerp(house.rotation.z, house.userData.baseRotZ, 0.2)
        house.position.y = lerp(house.position.y, house.userData.baseY, 0.2)
      })
    }
  }

  return { group, update }
}

// =====================================================================
// 8. Mahkota longsoran: retakan tapal kuda & gundukan material runtuhan
// =====================================================================

function buildLandslide(rand) {
  const group = new THREE.Group()

  // Retakan mahkota (crown crack) mengikuti tepi atas tebing bertingkat
  const crackPoints = []
  for (let k = 0; k <= 10; k++) {
    const a = Math.PI * (0.1 + (k / 10) * 0.8)
    const x = 5.2 + 1.66 * Math.cos(a)
    const z = 1.35 - 1.27 * Math.sin(a)
    crackPoints.push(new THREE.Vector3(x, getTerrainHeight(x, z) + 0.05, z))
  }
  group.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(crackPoints), 40, 0.05, 5),
      stylizedMat(0xbe123c, { roughness: 0.8 }),
    ),
  )

  // 12 bongkahan tanah & batu runtuh di kaki lereng
  const count = 12
  const chunks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    stylizedMat(0xffffff),
    count,
  )
  const dummy = new THREE.Object3D()
  const tones = [0x713f12, 0x44403c, 0x5c260a].map((hex) => new THREE.Color(hex))
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2
    const rr = rand() * 0.95
    const x = 5.4 + Math.cos(a) * rr
    const z = 3.0 + Math.sin(a) * rr * 0.8 - (i < 3 ? 1.0 : 0)
    const s = 0.16 + rand() * 0.18
    dummy.position.set(x, getTerrainHeight(x, z) + s * 0.45, z)
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI)
    dummy.scale.set(s * 1.15, s * 0.85, s)
    dummy.updateMatrix()
    chunks.setMatrixAt(i, dummy.matrix)
    chunks.setColorAt(i, tones[i % tones.length])
  }
  chunks.computeBoundingSphere()
  group.add(withShadows(chunks))

  return { group, instanced: [chunks] }
}

// =====================================================================
// 9. Vegetasi berlapis (2 varian pohon) dengan InstancedMesh
// =====================================================================

function coloredPart(geometry, hex, offset) {
  geometry.translate(offset[0], offset[1], offset[2])
  let part = geometry
  if (geometry.index) {
    part = geometry.toNonIndexed()
    geometry.dispose()
  }
  const color = new THREE.Color(hex)
  const colors = new Float32Array(part.attributes.position.count * 3)
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = color.r
    colors[i + 1] = color.g
    colors[i + 2] = color.b
  }
  part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return part
}

function createTreeGeometries() {
  const tropical = mergeGeometries([
    coloredPart(new THREE.CylinderGeometry(0.07, 0.11, 0.7, 7), 0x5c260a, [0, 0.35, 0]),
    coloredPart(new THREE.IcosahedronGeometry(0.42, 1), 0x0f4c29, [0, 0.95, 0]),
    coloredPart(new THREE.IcosahedronGeometry(0.34, 1), 0x14532d, [0.16, 1.25, 0.06]),
    coloredPart(new THREE.IcosahedronGeometry(0.27, 1), 0x15803d, [-0.08, 1.5, -0.05]),
  ])
  const pine = mergeGeometries([
    coloredPart(new THREE.CylinderGeometry(0.06, 0.09, 0.5, 6), 0x5c260a, [0, 0.25, 0]),
    coloredPart(new THREE.ConeGeometry(0.46, 0.8, 7), 0x0b3b20, [0, 0.78, 0]),
    coloredPart(new THREE.ConeGeometry(0.36, 0.66, 7), 0x14532d, [0, 1.12, 0]),
    coloredPart(new THREE.ConeGeometry(0.24, 0.5, 7), 0x166534, [0, 1.42, 0]),
  ])
  return { tropical, pine }
}

function collectTreeSpots(rand) {
  const blockers = [
    ...STABLE_HOUSES.map((h) => ({ x: h.x, z: h.z, r: 1.05 })),
    ...TILTED_HOUSES.map((h) => ({ x: h.x, z: h.z, r: 1.05 })),
    { x: PVMBG_POST.x, z: PVMBG_POST.z, r: 1.15 },
    { x: -8.5, z: 3.5, r: 2.65 },
    { x: 5.2, z: 1.35, r: 2.0 },
    { x: 5.4, z: 3.0, r: 1.0 },
  ]

  const spots = []
  let attempts = 0
  while (spots.length < 54 && attempts < 2400) {
    attempts++
    const x = -11.6 + rand() * 17.9
    const z = -7.6 + rand() * 15.2
    const y = getTerrainHeight(x, z)
    if (y < 0.12 || y > 3.7) continue
    if (blockers.some((b) => Math.hypot(x - b.x, z - b.z) < b.r)) continue
    if (distanceToPolyline(x, z, ROAD_SAMPLES) < 0.75) continue
    if (distanceToPolyline(x, z, LAHAR_SAMPLES) < 0.9) continue
    if (distanceToPolyline(x, z, PYRO_SAMPLES) < 1.0) continue
    if (spots.some((s) => Math.hypot(x - s.x, z - s.z) < 0.62)) continue

    spots.push({
      x,
      y: y - 0.04,
      z,
      variant: y > 1.7 || (y > 1.0 && rand() > 0.5) ? 'pine' : 'tropical',
      scale: 0.78 + rand() * 0.45,
      rot: [0, rand() * Math.PI * 2, 0],
    })
  }

  // Pohon di puncak bukit longsor + pohon miring / rebah di atas tumpukan longsoran
  const manual = [
    { x: 4.6, z: -0.6, variant: 'pine', scale: 0.85, rot: [0, 0.4, 0] },
    { x: 5.5, z: -0.75, variant: 'tropical', scale: 0.85, rot: [0, 1.2, 0] },
    { x: 6.1, z: -0.1, variant: 'pine', scale: 0.8, rot: [0, 2.1, 0] },
    { x: 4.6, z: 1.9, variant: 'pine', scale: 0.82, rot: [0.45, 0.2, -0.3] },
    { x: 5.0, z: 2.85, variant: 'tropical', scale: 0.8, rot: [1.25, 0.4, 0.2] },
    { x: 5.8, z: 3.2, variant: 'pine', scale: 0.78, rot: [1.0, -0.8, -0.3] },
  ].map((spot) => ({ ...spot, y: getTerrainHeight(spot.x, spot.z) - 0.05 }))

  return [...spots, ...manual]
}

function buildForest(rand) {
  const group = new THREE.Group()
  const spots = collectTreeSpots(rand)
  const geometries = createTreeGeometries()
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.85,
  })
  const instanced = []
  const dummy = new THREE.Object3D()
  const tint = new THREE.Color()

  ;['tropical', 'pine'].forEach((variant) => {
    const list = spots.filter((s) => s.variant === variant)
    if (!list.length) {
      geometries[variant].dispose()
      return
    }
    const mesh = new THREE.InstancedMesh(geometries[variant], material, list.length)
    list.forEach((spot, i) => {
      dummy.position.set(spot.x, spot.y, spot.z)
      dummy.rotation.set(spot.rot[0], spot.rot[1], spot.rot[2])
      dummy.scale.setScalar(spot.scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      const shade = 0.85 + rand() * 0.27
      tint.setRGB(shade, shade * (0.96 + rand() * 0.08), shade * 0.95)
      mesh.setColorAt(i, tint)
    })
    mesh.computeBoundingSphere()
    group.add(withShadows(mesh))
    instanced.push(mesh)
  })

  return { group, instanced, treeCount: spots.length }
}

// =====================================================================
// 10. Zona subduksi: lempeng melengkung, panah tektonik, hiposenter & gelombang seismik
// =====================================================================

function createArrow(color) {
  const arrow = new THREE.Group()
  const material = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.7,
    roughness: 0.4,
  })
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 10), material)
  shaft.position.y = 0.45
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 14), material)
  head.position.y = 1.06
  arrow.add(shaft, head)
  return markBloom(arrow)
}

function buildSubductionZone(textures) {
  const group = new THREE.Group()
  const extrude = { depth: 1.9, bevelEnabled: false, curveSegments: 24 }

  const continental = new THREE.Shape()
  continental.moveTo(4.6, -1.35)
  continental.lineTo(9.25, -1.62)
  continental.quadraticCurveTo(8.25, -1.95, 7.35, -3.1)
  continental.lineTo(6.55, -4.45)
  continental.lineTo(4.6, -4.45)
  continental.closePath()

  const oceanic = new THREE.Shape()
  oceanic.moveTo(11.98, -1.42)
  oceanic.lineTo(9.6, -1.6)
  oceanic.quadraticCurveTo(8.35, -1.85, 7.4, -3.05)
  oceanic.lineTo(6.6, -4.45)
  oceanic.lineTo(7.45, -4.45)
  oceanic.quadraticCurveTo(8.75, -2.75, 11.98, -2.3)
  oceanic.closePath()

  const plateMaterial = (color) =>
    new THREE.MeshStandardMaterial({
      color,
      map: textures.strata,
      bumpMap: textures.strata,
      bumpScale: 1.5,
      roughness: 0.85,
    })

  const continentalMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(continental, extrude),
    plateMaterial(0x78716c),
  )
  continentalMesh.position.z = 6.15
  group.add(continentalMesh)

  const oceanicMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(oceanic, extrude),
    plateMaterial(0x1e293b),
  )
  oceanicMesh.position.z = 6.15
  group.add(oceanicMesh)

  // Bidang sesar megathrust bercahaya
  const faultMaterial = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
    roughness: 0.4,
  })
  const faultCurve = new THREE.CatmullRomCurve3(
    [
      [11.9, -1.43],
      [10.2, -1.55],
      [9.0, -1.72],
      [8.1, -2.25],
      [7.4, -3.05],
      [6.65, -4.4],
    ].map(([x, y]) => new THREE.Vector3(x, y, 8.07)),
  )
  group.add(
    markBloom(new THREE.Mesh(new THREE.TubeGeometry(faultCurve, 48, 0.05, 6), faultMaterial)),
  )

  // Panah arah pergerakan lempeng (rotasi z: atan2(-dx, dy))
  const placeArrow = (color, x, y, dx, dy) => {
    const arrow = createArrow(color)
    arrow.position.set(x, y, 8.14)
    arrow.rotation.z = Math.atan2(-dx, dy)
    group.add(arrow)
  }
  placeArrow(0x22d3ee, 11.1, -1.95, -1, -0.12)
  placeArrow(0x22d3ee, 8.0, -3.0, -0.6, -0.8)
  placeArrow(0xf59e0b, 4.9, -2.3, 1, 0)

  // Hiposenter berdenyut & 3 cincin gelombang seismik konsentris
  const hypocenterMaterial = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 2.0,
  })
  const hypocenter = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), hypocenterMaterial)
  hypocenter.position.set(8.2, -2.45, 8.12)
  group.add(markBloom(hypocenter))

  const rings = [0xfef08a, 0xf97316, 0xef4444].map((color, index) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.56, 40),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    )
    ring.position.set(8.2, -2.45, 8.16 + index * 0.01)
    ring.userData.phase = index / 3
    group.add(markBloom(ring))
    return ring
  })

  function update(elapsed, eqState = null) {
    const freq = eqState ? eqState.waveFrequency || 1.8 : 1.0
    const inten = eqState ? eqState.seismicIntensity || 1.0 : 1.0
    // Kedalaman hiposenter aktual (dangkal/menengah/dalam) menentukan posisi vertikal titik pada penampang
    const hypoY = eqState?.hypocenterY ?? -2.45
    hypocenter.position.y = hypoY
    for (let i = 0; i < rings.length; i++) rings[i].position.y = hypoY
    const pulse = 1 + Math.sin(elapsed * 5.2 * freq) * (0.18 * inten)
    hypocenter.scale.setScalar(pulse)
    hypocenterMaterial.emissiveIntensity = 1.6 + inten * 0.9 + Math.sin(elapsed * 5.2 * freq) * 0.65
    faultMaterial.emissiveIntensity = 1.8 + inten * 0.6 + Math.sin(elapsed * 2.2 * freq) * 0.45

    rings.forEach((ring) => {
      const speed = eqState ? 0.48 + freq * 0.22 : 0.65
      const cycle = (elapsed * speed + ring.userData.phase) % 1
      const maxReach = eqState ? 2.6 + inten * 1.4 : 2.8
      ring.scale.setScalar(0.8 + cycle * maxReach)
      ring.material.opacity = Math.max(0, (1 - cycle) * (eqState ? 0.95 : 0.85))
    })
  }

  return { group, update }
}

// =====================================================================
// 11. Laut & dinding gelombang tsunami berlapis dengan buih
// =====================================================================

function createWaveGeometry() {
  const shape = new THREE.Shape()
  shape.moveTo(1.5, 0)
  shape.lineTo(1.5, 0.1)
  shape.quadraticCurveTo(0.9, 0.42, 0.35, 1.45)
  shape.quadraticCurveTo(0.0, 1.92, -0.55, 1.78)
  shape.quadraticCurveTo(-0.88, 1.58, -0.64, 1.26)
  shape.quadraticCurveTo(-0.26, 1.14, -0.32, 0.72)
  shape.quadraticCurveTo(-0.46, 0.24, -1.45, 0)
  shape.closePath()

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 14,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 18,
  })
  geometry.translate(0, 0, -7)

  // Gradasi biru laut dalam -> toska -> puncak terang
  const deep = new THREE.Color(0x0c4a6e)
  const mid = new THREE.Color(0x0369a1)
  const crest = new THREE.Color(0x0ea5e9)
  const pos = geometry.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const col = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getY(i) / 1.9))
    if (t < 0.6) col.copy(deep).lerp(mid, t / 0.6)
    else col.copy(mid).lerp(crest, (t - 0.6) / 0.4)
    colors[i * 3] = col.r
    colors[i * 3 + 1] = col.g
    colors[i * 3 + 2] = col.b
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

function buildOceanAndTsunami(textures, rand) {
  const group = new THREE.Group()
  const instanced = []

  const water = new THREE.Mesh(
    new THREE.BoxGeometry(5.36, 1.22, 15.96),
    new THREE.MeshStandardMaterial({
      color: 0x0369a1,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.9,
      bumpMap: textures.oceanRipple,
      bumpScale: 0.6,
    }),
  )
  water.position.set(9.32, -0.59, 0)
  group.add(withShadows(water, false, true))

  const waveGeometry = createWaveGeometry()
  const waveMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.15,
    metalness: 0.05,
    transparent: true,
    opacity: 0.94,
  })
  const foamGeometry = new THREE.IcosahedronGeometry(1, 0)
  const foamMaterial = stylizedMat(0xf8fafc, { roughness: 0.6 })

  function createWave(foamCount) {
    const wave = new THREE.Group()
    wave.add(withShadows(new THREE.Mesh(waveGeometry, waveMaterial)))

    // Buih putih di bibir ombak (foamy crest) + whitewater di kaki gelombang
    const foam = new THREE.InstancedMesh(foamGeometry, foamMaterial, foamCount)
    const dummy = new THREE.Object3D()
    for (let i = 0; i < foamCount; i++) {
      const isCrest = i < foamCount * 0.78
      const x = isCrest ? lerp(-0.78, -0.02, rand()) : -1.5 + rand() * 0.8
      const y = isCrest ? 1.5 + rand() * 0.45 : 0.02 + rand() * 0.16
      const s = isCrest ? 0.06 + rand() * 0.13 : 0.08 + rand() * 0.12
      dummy.position.set(x, y, -6.9 + rand() * 13.8)
      dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, 0)
      dummy.scale.set(s, s * 0.7, s)
      dummy.updateMatrix()
      foam.setMatrixAt(i, dummy.matrix)
    }
    foam.computeBoundingSphere()
    wave.add(foam)
    instanced.push(foam)
    return wave
  }

  const mainWave = createWave(120)
  const secondaryWave = createWave(60)
  group.add(mainWave, secondaryWave)

  function update(elapsed, dt, eqState = null, forceCalm = false) {
    textures.oceanRipple.offset.x += dt * 0.02
    textures.oceanRipple.offset.y += dt * 0.04

    const isCalm = forceCalm || (eqState && !eqState.isTsunami)
    if (isCalm) {
      mainWave.visible = false
      secondaryWave.visible = false
      return
    }

    mainWave.visible = true
    secondaryWave.visible = true

    const waveAmp = eqState?.isTsunami ? eqState.tsunamiWaveHeight || 1.35 : 1.0
    const waveSpeed = eqState?.isTsunami ? 0.16 : 0.11

    // Gelombang utama: muncul kecil di laut lepas, menjulang, lalu pecah di dekat pantai
    const c1 = (elapsed * waveSpeed) % 1
    const h1 = (0.03 + 0.97 * Math.pow(Math.sin(c1 * Math.PI), 0.7)) * waveAmp
    mainWave.position.set(10.35 - c1 * 2.2, -0.06, 0.5)
    mainWave.scale.set(1, h1, 1)

    // Gelombang susulan di belakangnya
    const c2 = (c1 + 0.48) % 1
    const h2 = 0.62 * (0.03 + 0.97 * Math.pow(Math.sin(c2 * Math.PI), 0.7)) * waveAmp
    secondaryWave.position.set(10.9 - c2 * 2.0, -0.06, 0.5)
    secondaryWave.scale.set(0.7, h2, 0.92)
  }

  return { group, update, instanced }
}

// =====================================================================
// 12. Cincin & cahaya sorot fenomena aktif
// =====================================================================

const RADAR_STATUS_HEX = {
  1: 0x10b981, // Normal
  2: 0xeab308, // Waspada
  3: 0xf97316, // Siaga
  4: 0xef4444, // Awas
}

/**
 * Meja pemantauan topografi (`PlaneGeometry(70, 70)` di `y = -4.85`) dengan kompas geospasial
 * serta cincin radar tipis yang berdenyut pelan mengikuti warna status gunung aktif.
 */
function createTopographicRadarFloor(topoTexture) {
  const group = new THREE.Group()

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 70),
    new THREE.MeshBasicMaterial({
      map: topoTexture,
      transparent: true,
      depthWrite: false,
    }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -4.85
  floor.renderOrder = -2
  group.add(floor)

  const pulseMat = new THREE.MeshBasicMaterial({
    color: RADAR_STATUS_HEX[1],
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(15.2, 15.5, 96), pulseMat)
  pulseRing.rotation.x = -Math.PI / 2
  pulseRing.position.y = -4.83
  pulseRing.renderOrder = -1
  group.add(pulseRing)

  function setStatusColor(level = 1) {
    pulseMat.color.setHex(RADAR_STATUS_HEX[level] || RADAR_STATUS_HEX[1])
  }

  function update(elapsedTime) {
    const cycle = (elapsedTime * 0.24) % 1
    const scale = 0.96 + cycle * 0.34
    pulseRing.scale.setScalar(scale)
    pulseMat.opacity = (1 - cycle) * 0.42
  }

  return { group, setStatusColor, update }
}

/**
 * 5 garis aliran angin 3D lengkap dengan kepala panah (`TubeGeometry` + `ConeGeometry`)
 * di sekitar ketinggian puncak yang mengalir searah dengan `windAngleRad` laporan klimatologi gunung aktif.
 */
function buildWindStreamlines() {
  const pivot = new THREE.Group()
  pivot.position.set(0, 0, -1)

  const configs = [
    { y: 7.5, zOff: -1.8, phase: 0.0, color: 0x0284c7, baseOpacity: 0.85 },
    { y: 8.3, zOff: 0.8, phase: 0.22, color: 0x0ea5e9, baseOpacity: 0.82 },
    { y: 9.1, zOff: -0.6, phase: 0.45, color: 0x0f766e, baseOpacity: 0.85 },
    { y: 8.0, zOff: 2.0, phase: 0.67, color: 0x0284c7, baseOpacity: 0.8 },
    { y: 8.8, zOff: -2.4, phase: 0.84, color: 0x0ea5e9, baseOpacity: 0.78 },
  ]

  const arrowGeo = new THREE.ConeGeometry(0.14, 0.38, 8)
  const streams = configs.map((cfg) => {
    const endPt = new THREE.Vector3(3.8, cfg.y + 0.18, cfg.zOff + 0.12)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.8, cfg.y - 0.12, cfg.zOff),
      new THREE.Vector3(-1.2, cfg.y + 0.28, cfg.zOff + 0.28),
      new THREE.Vector3(1.3, cfg.y - 0.1, cfg.zOff - 0.2),
      endPt,
    ])
    const geo = new THREE.TubeGeometry(curve, 28, 0.052, 7, false)
    const mat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: cfg.baseOpacity,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.userData.skipBloomPass = true

    const arrow = new THREE.Mesh(arrowGeo, mat)
    arrow.position.copy(endPt)
    arrow.rotation.z = -Math.PI / 2
    arrow.userData.skipBloomPass = true
    mesh.add(arrow)

    pivot.add(mesh)
    return { mesh, mat, ...cfg }
  })

  function update(elapsedTime, simState = null) {
    const targetAngle = simState ? (simState.windDirectionAngle ?? 0) : 0
    // Rotasi grup mengelilingi sumbu Y agar sumbu +X streamline mengarah tepat ke (cos(a), sin(a))
    pivot.rotation.y = -targetAngle

    for (let i = 0; i < streams.length; i++) {
      const s = streams[i]
      const cycle = (elapsedTime * 0.3 + s.phase) % 1
      s.mesh.position.x = -3.4 + cycle * 7.8
      s.mesh.position.y = Math.sin(elapsedTime * 1.4 + s.phase * 6.28) * 0.14
      // Fade in & fade out mulus di awal dan akhir lintasan
      const envelope = Math.sin(cycle * Math.PI)
      s.mat.opacity = s.baseOpacity * (0.25 + 0.75 * envelope)
    }
  }

  return { group: pivot, update }
}

function buildAmbientDustMotes(rand) {
  const count = 45
  const basePositions = new Float32Array(count * 3)
  const positions = new Float32Array(count * 3)
  const phases = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2
    const radius = 5.5 + rand() * 14.5
    const x = Math.cos(angle) * radius
    const y = 0.6 + rand() * 9.8
    const z = Math.sin(angle) * radius * 0.8
    basePositions[i * 3] = x
    basePositions[i * 3 + 1] = y
    basePositions[i * 3 + 2] = z
    positions[i * 3] = x
    positions[i * 3 + 1] = y
    positions[i * 3 + 2] = z
    phases[i] = rand() * Math.PI * 2
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: 0xe0f2fe,
      size: 0.07,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  )

  function update(elapsedTime) {
    const attr = geometry.attributes.position
    for (let i = 0; i < count; i++) {
      const p = phases[i]
      attr.setY(i, basePositions[i * 3 + 1] + Math.sin(elapsedTime * 0.75 + p) * 0.35)
      attr.setX(i, basePositions[i * 3] + Math.cos(elapsedTime * 0.42 + p) * 0.2)
    }
    attr.needsUpdate = true
  }

  return { points, update }
}

function buildFumarole() {
  const group = new THREE.Group()
  const fx = 1.9
  const fz = -0.2
  const fy = getTerrainHeight(fx, fz)

  // Celah lubang fumarola berkerak belerang kekuningan di lereng atas kanan
  const ventRim = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.16, 7),
    stylizedMat(0xca8a04, { roughness: 0.9 }),
  )
  ventRim.position.set(fx, fy + 0.04, fz)
  group.add(ventRim)

  // Kepulan uap air natural di celah fumarola (fade halus per partikel agar tidak seperti bola bertumpuk)
  const puffGeo = new THREE.IcosahedronGeometry(0.13, 2)
  const puffs = Array.from({ length: 8 }, (_, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 1.0,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(puffGeo, mat)
    group.add(mesh)
    return { mesh, mat, phase: idx / 8 }
  })

  let steamVisible = true
  function setSteamVisible(visible) {
    steamVisible = Boolean(visible)
    puffs.forEach(({ mesh }) => {
      mesh.visible = steamVisible
    })
  }

  function update(elapsedTime) {
    if (!steamVisible) return
    puffs.forEach(({ mesh, mat, phase }) => {
      const t = (elapsedTime * 0.34 + phase) % 1
      mesh.position.set(
        fx + Math.sin(elapsedTime * 1.2 + phase * 6.5) * (0.06 + t * 0.16) + t * 0.42,
        fy + 0.12 + t * 1.45,
        fz + Math.cos(elapsedTime * 0.95 + phase * 5.2) * (0.05 + t * 0.14),
      )
      mesh.rotation.set(elapsedTime * 0.4 + phase * 3, elapsedTime * 0.3, 0)
      const s = 0.5 + Math.pow(t, 0.75) * 1.85
      mesh.scale.set(s * 1.15, s * 0.9, s * 1.15)
      const fadeIn = Math.min(1, t / 0.16)
      const fadeOut = Math.max(0, 1 - Math.max(0, (t - 0.45) / 0.55))
      mat.opacity = 0.52 * fadeIn * fadeOut
    })
  }

  return { group, update, setSteamVisible }
}

/**
 * Efek khusus mode simulasi Gerakan Tanah pada tebing kanan diorama:
 * partikel hujan pemicu, blok massa tanah meluncur di bidang longsor, dan zona kerentanan di kaki lereng.
 */
function buildLandslideSimEffects(rand) {
  const group = new THREE.Group()
  group.visible = false

  // 1. Partikel hujan di atas tebing kanan (x: 2.5..8.0, z: -2.0..4.8)
  const rainCount = 240
  const rainPos = new Float32Array(rainCount * 3)
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = 2.6 + rand() * 5.6
    rainPos[i * 3 + 1] = 1.5 + rand() * 8.5
    rainPos[i * 3 + 2] = -2.2 + rand() * 7.0
  }
  const rainGeo = new THREE.BufferGeometry()
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
  const rainMat = new THREE.PointsMaterial({
    color: 0x38bdf8,
    size: 0.09,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  })
  const rainPoints = new THREE.Points(rainGeo, rainMat)
  rainPoints.frustumCulled = false
  group.add(rainPoints)

  // 2. Partikel/blok tanah & batuan longsoran meluncur menuruni tebing kanan
  const landslideDebrisParticles = new THREE.Group()
  const slideGeo = new THREE.DodecahedronGeometry(0.26, 0)
  const slideMat = stylizedMat(0x78350f, { roughness: 0.92, transparent: true, opacity: 1 })
  const blocks = Array.from({ length: 7 }, (_, i) => {
    const mesh = new THREE.Mesh(slideGeo, slideMat)
    landslideDebrisParticles.add(withShadows(mesh))
    return {
      mesh,
      phase: i / 7,
      xOff: (rand() - 0.5) * 0.85,
      zOff: (rand() - 0.5) * 0.7,
      baseScale: 0.7 + rand() * 0.65,
    }
  })
  group.add(landslideDebrisParticles)

  // 3. Retakan permukaan ringan (hanya untuk kerentanan Menengah / slopeMotion = 'cracks')
  const crackGroup = new THREE.Group()
  const crackMat = new THREE.MeshBasicMaterial({
    color: 0x1c1917,
    transparent: true,
    opacity: 0.85,
  })
  const crackDefs = [
    { x: 4.85, z: 0.35, len: 1.1, rot: 0.35 },
    { x: 5.35, z: 1.05, len: 1.35, rot: -0.2 },
    { x: 5.9, z: 1.75, len: 0.95, rot: 0.5 },
  ]
  crackDefs.forEach((c) => {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(c.len, 0.035, 0.05), crackMat)
    crack.position.set(c.x, getTerrainHeight(c.x, c.z) + 0.07, c.z)
    crack.rotation.y = c.rot
    crackGroup.add(crack)
  })
  crackGroup.visible = false
  group.add(crackGroup)

  // 4. Zona kerentanan berwarna di kaki lereng longsor
  const zoneMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const zoneRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.55, 48), zoneMat)
  zoneRing.rotation.x = -Math.PI / 2
  zoneRing.position.set(5.75, getTerrainHeight(5.75, 2.2) + 0.16, 2.2)
  zoneRing.renderOrder = 14
  group.add(zoneRing)

  function update(elapsed, dt, state) {
    if (!group.visible || !state) return

    const motion =
      state.slopeMotion ||
      (state.isActiveSlide !== false && state.vulnerabilityLevel !== 'LOW' ? 'moving' : 'stable')
    const isMoving = motion === 'moving'
    const hasCracks = motion === 'cracks' || motion === 'moving'
    // Hujan 3D hanya bila laporan resmi menyebut hujan (isRainTriggered), bukan karena level kerentanan
    const rain = state.isRainTriggered ? (state.rainIntensity ?? 0.5) : 0
    rainPoints.visible = rain > 0.15
    rainMat.opacity = Math.min(0.85, 0.22 + rain * 0.6)
    crackGroup.visible = hasCracks

    if (rainPoints.visible) {
      const pos = rainGeo.attributes.position
      const fallSpeed = 4.5 + rain * 5.2
      for (let i = 0; i < rainCount; i++) {
        let y = pos.getY(i) - fallSpeed * dt
        if (y < 0.8) y = 9.5 + (i % 5) * 0.35
        pos.setY(i, y)
      }
      pos.needsUpdate = true
    }

    // Lereng tenang (kajian lahan / kerentanan rendah) & retakan ringan: tanpa batu jatuh / longsoran
    if (!isMoving) {
      landslideDebrisParticles.visible = false
    } else {
      landslideDebrisParticles.visible = true
      const speed = state.slideSpeed ?? 0.8
      const vol = state.slideVolume ?? 0.8
      slideMat.opacity = state.debrisOpacity ?? 1.0

      blocks.forEach((b) => {
        b.mesh.visible = true
        const t = (elapsed * 0.22 * Math.max(0.15, speed) + b.phase) % 1
        const x = lerp(4.75, 6.2, t) + b.xOff * 0.45
        const z = lerp(0.1, 2.75, t) + b.zOff * 0.45
        const y = getTerrainHeight(x, z) + 0.14
        const fade = smoothstep(0, 0.12, t) * (1 - smoothstep(0.85, 1, t))
        b.mesh.position.set(x, y, z)
        b.mesh.scale.setScalar(Math.max(0.001, b.baseScale * vol * fade))
        b.mesh.rotation.set(elapsed * speed * 1.4 + b.phase * 6, b.phase * 4, elapsed * speed)
      })
    }

    zoneMat.color.setHex(state.zoneColorHex ?? (isMoving ? 0xef4444 : 0x10b981))
    const sat = state.groundSaturation ?? 0.5
    zoneMat.opacity = (isMoving ? 0.3 + sat * 0.32 : 0.35) + Math.sin(elapsed * 2.8) * 0.1
    zoneRing.scale.setScalar(0.95 + Math.sin(elapsed * 2.2) * 0.06)
  }

  return { group, update }
}

function buildDangerRadiusRing() {
  const segments = 96
  const positions = new Float32Array((segments + 1) * 2 * 3)
  const indices = []
  for (let i = 0; i < segments; i++) {
    const a = i * 2
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(indices)

  const material = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const ring = new THREE.Mesh(geometry, material)
  ring.renderOrder = 15
  ring.visible = false

  let currentRadius = 0

  function rebuildGeometry(radiusUnits) {
    const inner = Math.max(0.8, radiusUnits - 0.2)
    const outer = radiusUnits + 0.2
    const pos = geometry.attributes.position

    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2
      const cos = Math.cos(a)
      const sin = Math.sin(a)

      const ix = Math.max(-11.7, Math.min(11.7, cos * inner))
      const iz = Math.max(-7.7, Math.min(7.7, -1 + sin * inner))
      const ox = Math.max(-11.7, Math.min(11.7, cos * outer))
      const oz = Math.max(-7.7, Math.min(7.7, -1 + sin * outer))

      pos.setXYZ(i * 2, ix, getTerrainHeight(ix, iz) + 0.26, iz)
      pos.setXYZ(i * 2 + 1, ox, getTerrainHeight(ox, oz) + 0.26, oz)
    }
    pos.needsUpdate = true
    geometry.computeBoundingSphere()
  }

  function setState(simState) {
    if (!simState) {
      ring.visible = false
      return
    }
    const km = Math.max(0.5, Math.min(20, simState.dangerRadiusKm || 1))
    const radiusUnits = 1.6 + ((km - 0.5) / 19.5) * 4.9
    if (Math.abs(radiusUnits - currentRadius) > 0.02) {
      currentRadius = radiusUnits
      rebuildGeometry(radiusUnits)
    }
    material.color.setHex(simState.themeHex ?? 0xf97316)
    ring.visible = true
  }

  function update(elapsed) {
    if (!ring.visible) return
    material.opacity = 0.68 + Math.sin(elapsed * 3.0) * 0.18
  }

  return { mesh: ring, setState, update }
}

function buildHighlight(anchors, zoneTargets = {}) {
  const group = new THREE.Group()
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1.0, 64),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.35, 1.85, 2.8),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    }),
  )
  ring.renderOrder = 20
  ring.visible = false
  group.add(markBloom(ring))

  // Cincin target kedua yang berdenyut membesar di titik pin aktif
  const pulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.02, 64),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.55, 2.0, 3.0),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    }),
  )
  pulseRing.renderOrder = 20
  pulseRing.visible = false
  group.add(markBloom(pulseRing))

  const light = new THREE.PointLight(0xbae6fd, 0, 8, 1.5)
  group.add(light)

  const pulseTint = new THREE.Color(0x0284c7)
  let activeAnchor = null
  let activeMaterials = [] // Array<{ mat, baseEmissive: THREE.Color, baseIntensity: number }>

  function restoreActiveMaterials() {
    for (let i = 0; i < activeMaterials.length; i++) {
      const entry = activeMaterials[i]
      entry.mat.emissive.copy(entry.baseEmissive)
      entry.mat.emissiveIntensity = entry.baseIntensity
    }
    activeMaterials = []
  }

  function collectZoneMaterials(targetObj) {
    const seen = new Set()
    const list = []
    if (!targetObj) return list
    const inspect = (obj) => {
      if (!obj.isMesh || !obj.material) return
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const mat of mats) {
        if (mat && mat.isMeshStandardMaterial && !seen.has(mat)) {
          seen.add(mat)
          list.push({
            mat,
            baseEmissive: mat.emissive.clone(),
            baseIntensity: mat.emissiveIntensity ?? 0,
          })
        }
      }
    }
    if (typeof targetObj.traverse === 'function') targetObj.traverse(inspect)
    else inspect(targetObj)
    return list
  }

  function setHighlight(termId, customPinPos = null) {
    restoreActiveMaterials()
    activeAnchor = termId ? anchors[termId] || null : null
    if (!activeAnchor) return

    const pos = customPinPos
      ? new THREE.Vector3(customPinPos.x, customPinPos.y, customPinPos.z)
      : activeAnchor.position
    const { vertical } = activeAnchor

    ring.position.copy(pos)
    ring.rotation.set(vertical ? 0 : -Math.PI / 2, 0, 0)
    ring.visible = true

    pulseRing.position.copy(pos)
    pulseRing.rotation.set(vertical ? 0 : -Math.PI / 2, 0, 0)
    pulseRing.visible = true

    light.position
      .copy(pos)
      .add(vertical ? new THREE.Vector3(0, 0.6, 1.6) : new THREE.Vector3(0, 1.8, 0.6))
    activeMaterials = collectZoneMaterials(zoneTargets[termId])
  }

  function update(elapsed, dt) {
    const k = Math.min(1, dt * 5)
    const targetOpacity = activeAnchor ? 0.88 : 0
    ring.material.opacity = lerp(ring.material.opacity, targetOpacity, k)
    light.intensity = lerp(light.intensity, activeAnchor ? 14 : 0, k)

    if (activeAnchor) {
      const baseR = activeAnchor.radius * 0.72
      ring.scale.setScalar(baseR * (1 + Math.sin(elapsed * 2.2) * 0.03))

      const wave = (elapsed * 0.5) % 1
      pulseRing.scale.setScalar(baseR * (0.95 + wave * 0.65))
      pulseRing.material.opacity = (1 - wave) * 0.45

      // Denyut cahaya emissive lembut pada grup mesh zona aktif
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4)
      for (let i = 0; i < activeMaterials.length; i++) {
        const entry = activeMaterials[i]
        if (entry.baseIntensity < 0.4) {
          entry.mat.emissive.copy(entry.baseEmissive).lerp(pulseTint, 0.25 * pulse)
          entry.mat.emissiveIntensity = entry.baseIntensity + 0.22 * pulse
        } else {
          entry.mat.emissiveIntensity = entry.baseIntensity * (1 + 0.22 * pulse)
        }
      }
    } else if (ring.material.opacity < 0.01) {
      ring.visible = false
      pulseRing.visible = false
      pulseRing.material.opacity = 0
    }
  }

  return { group, setHighlight, update }
}

// =====================================================================
// Builder master
// =====================================================================

/**
 * Membangun maket geologi 3D studio berkualitas tinggi secara prosedural (`24 x 16` unit).
 *
 * @returns {{
 *   group: THREE.Group,
 *   markers: Record<string, THREE.Vector3>,
 *   treeCount: number,
 *   update: (elapsedTime: number, activeTermId?: string | null) => void,
 *   setHighlight: (termId: string | null) => void,
 *   dispose: () => void
 * }}
 */
export function buildGeologyDiorama(options = {}) {
  const isMobile = Boolean(options?.isMobile)
  const rand = createSeededRandom(20261211)
  const textures = {
    strata: createStrataTexture(7),
    lavaCrack: createLavaCrackTexture(11),
    laharRipple: createWaterRippleTexture(),
    oceanRipple: createWaterRippleTexture(),
    road: createRoadTexture(5),
    rockNoise: createRockNoiseTexture(3),
    topoGrid: createTopographicGridTexture(),
    particleAtlas: createParticleAtlasTexture(),
  }
  textures.rockNoise.repeat.set(10, 7)
  textures.oceanRipple.repeat.set(3, 9)
  textures.lavaCrack.repeat.set(2, 1)

  const group = new THREE.Group()
  const kit = createHouseKit()

  const terrain = buildTerrain(textures)
  const strata = buildStrataWalls(textures)
  const volcano = buildVolcano(textures, rand)
  const magma = buildMagmaCutaway(volcano.lavaMaterial)
  const pyro = buildPyroclasticFlow(rand, textures.particleAtlas, isMobile)
  const ashColumn = buildAshColumn(rand, textures.particleAtlas, isMobile)
  const ashParticles = buildAshParticles(textures.particleAtlas, isMobile)
  const embers = buildEmbers(textures.particleAtlas, isMobile)
  const lahar = buildLahar(textures, rand)
  const village = buildVillage(kit, textures)
  const liquefaction = buildLiquefaction(kit, textures, rand)
  const landslide = buildLandslide(rand)
  const forest = buildForest(rand)
  const subduction = buildSubductionZone(textures)
  const ocean = buildOceanAndTsunami(textures, rand)
  const fumarole = buildFumarole()
  const radarFloor = createTopographicRadarFloor(textures.topoGrid)
  const windStreamlines = buildWindStreamlines()
  const dustMotes = buildAmbientDustMotes(rand)
  const landslideSim = buildLandslideSimEffects(rand)
  const dangerRing = buildDangerRadiusRing()

  group.add(
    radarFloor.group,
    windStreamlines.group,
    dustMotes.points,
    terrain,
    strata,
    volcano.group,
    magma.group,
    fumarole.group,
    pyro.mesh,
    ashColumn.mesh,
    ashParticles.points,
    embers.points,
    lahar.group,
    village.group,
    liquefaction.group,
    landslide.group,
    landslideSim.group,
    forest.group,
    subduction.group,
    ocean.group,
    dangerRing.mesh,
  )

  const pyroFocus = pyroCurve.getPointAt(0.55)
  const laharFocus = laharCurve.getPointAt(0.62)
  const groundY = (x, z) => getTerrainHeight(x, z)

  // Posisi pin default 1:1 sesuai 12 `zoneId` objek fisik di `glossaryTerms.json`
  const markers = {
    'kubah-lava': new THREE.Vector3(0, 7.55, -1),
    conduit: new THREE.Vector3(0, 2.4, 6.2),
    dike: new THREE.Vector3(-1.8, -0.8, 7.9),
    fumarola: new THREE.Vector3(1.9, groundY(1.9, -0.2) + 0.85, -0.2),
    'hujan-abu': new THREE.Vector3(3.0, 9.1, -1.0),
    'awan-panas': new THREE.Vector3(
      pyroFocus.x,
      groundY(pyroFocus.x, pyroFocus.z) + 1.4,
      pyroFocus.z,
    ),
    lahar: new THREE.Vector3(laharFocus.x, groundY(laharFocus.x, laharFocus.z) + 0.7, laharFocus.z),
    'area-sumber': new THREE.Vector3(5.1, groundY(5.1, 0.3) + 0.5, 0.3),
    'bidang-longsor': new THREE.Vector3(5.4, groundY(5.4, 1.2) + 0.4, 1.2),
    'ujung-kaki-longsor': new THREE.Vector3(5.8, groundY(5.8, 2.4) + 0.4, 2.4),
    likuefaksi: new THREE.Vector3(-8.5, groundY(-8.5, 3.5) + 1.2, 3.5),
    tsunami: new THREE.Vector3(9.4, 2.1, 1.8),
  }

  // Titik pusat sorotan (cincin target berdenyut + emissive pulse mesh) 1:1 untuk setiap objek fisik 3D
  const highlight = buildHighlight(
    {
      'kubah-lava': { position: new THREE.Vector3(0, 7.15, -1), radius: 1.45, vertical: false },
      conduit: { position: new THREE.Vector3(0, 2.0, 5.8), radius: 1.15, vertical: true },
      dike: { position: new THREE.Vector3(-1.7, -0.9, 8.1), radius: 1.1, vertical: true },
      fumarola: {
        position: new THREE.Vector3(1.9, groundY(1.9, -0.2) + 0.15, -0.2),
        radius: 0.75,
        vertical: false,
      },
      'hujan-abu': { position: new THREE.Vector3(2.8, 8.8, -1.0), radius: 1.7, vertical: false },
      'awan-panas': {
        position: new THREE.Vector3(
          pyroFocus.x,
          groundY(pyroFocus.x, pyroFocus.z) + 0.18,
          pyroFocus.z,
        ),
        radius: 1.75,
        vertical: false,
      },
      lahar: {
        position: new THREE.Vector3(
          laharFocus.x,
          groundY(laharFocus.x, laharFocus.z) + 0.14,
          laharFocus.z,
        ),
        radius: 1.35,
        vertical: false,
      },
      'area-sumber': {
        position: new THREE.Vector3(5.1, groundY(5.1, 0.4) + 0.15, 0.4),
        radius: 1.15,
        vertical: false,
      },
      'bidang-longsor': {
        position: new THREE.Vector3(5.3, groundY(5.3, 1.2) + 0.15, 1.2),
        radius: 1.25,
        vertical: false,
      },
      'ujung-kaki-longsor': {
        position: new THREE.Vector3(5.7, groundY(5.7, 2.3) + 0.15, 2.3),
        radius: 1.2,
        vertical: false,
      },
      likuefaksi: {
        position: new THREE.Vector3(-8.5, groundY(-8.5, 3.5) + 0.1, 3.5),
        radius: 2.75,
        vertical: false,
      },
      tsunami: { position: new THREE.Vector3(9.4, 0.12, 1.8), radius: 2.3, vertical: false },
    },
    {
      'kubah-lava': volcano.group,
      conduit: magma.group,
      dike: magma.group,
      fumarola: fumarole.group,
      'hujan-abu': ashColumn.mesh,
      'awan-panas': pyro.mesh,
      lahar: lahar.group,
      'area-sumber': landslide.group,
      'bidang-longsor': landslide.group,
      'ujung-kaki-longsor': landslide.group,
      likuefaksi: liquefaction.group,
      tsunami: ocean.group,
    },
  )
  group.add(highlight.group)

  let lastElapsed = 0
  let currentHazardMode = 'glossary' // 'glossary' | 'volcano' | 'landslide' | 'earthquake'
  let currentSimState = null
  let currentQualityTier = isMobile ? 'sedang' : 'tinggi'

  function setQualityTier(tier = 'tinggi') {
    currentQualityTier = tier
    const ratio = tier === 'hemat' ? 0.38 : tier === 'sedang' ? 0.65 : 1.0
    pyro.setQualityScale(ratio)
    ashColumn.setQualityScale(ratio)
    ashParticles.setQualityScale(ratio)
    embers.setQualityScale(ratio)
    dustMotes.points.visible = tier === 'tinggi'
    if (currentHazardMode === 'volcano') {
      windStreamlines.group.visible = currentSimState?.hasWindData !== false
    } else if (currentHazardMode === 'glossary') {
      windStreamlines.group.visible = true
    }
  }
  setQualityTier(currentQualityTier)

  /**
   * Mengatur mode bahaya aktif pada maket 3D (`volcano` | `landslide` | `earthquake` | `glossary`)
   * dan meredupkan efek bencana lain yang tidak sedang dipilih.
   *
   * @param {'glossary' | 'volcano' | 'landslide' | 'earthquake'} mode
   */
  function setHazardMode(mode = 'glossary') {
    currentHazardMode = mode || 'glossary'
    if (currentHazardMode === 'glossary') {
      currentSimState = null
      pyro.mesh.visible = true
      lahar.group.visible = true
      embers.points.visible = true
      ashParticles.points.visible = true
      ashColumn.mesh.visible = true
      fumarole.setSteamVisible(true)
      windStreamlines.group.visible = true
      landslide.group.visible = true
      landslideSim.group.visible = true
      dangerRing.setState(null)
      radarFloor.setStatusColor(1)
      group.position.set(0, 0, 0)
    }
  }

  /**
   * Menerapkan parameter simulasi untuk salah satu dari 3 domain bahaya geologi secara reaktif.
   *
   * @param {'volcano' | 'landslide' | 'earthquake'} mode
   * @param {object | null} state
   */
  function applyHazardState(mode, state) {
    currentHazardMode = mode || 'volcano'
    currentSimState = state || null

    if (!currentSimState) {
      setHazardMode('glossary')
      return
    }

    radarFloor.setStatusColor(currentSimState.statusLevel || 1)

    if (currentHazardMode === 'volcano') {
      const hasPlume =
        currentSimState.hasPlume !== false && (currentSimState.ashDensity ?? 0) > 0.01
      const hasLavaGlow = Boolean(currentSimState.activeHazards?.hasLavaGlow)
      if (volcano.lavaDome) volcano.lavaDome.visible = hasLavaGlow
      if (Array.isArray(volcano.lavaVeins)) {
        volcano.lavaVeins.forEach((v) => {
          v.visible = hasLavaGlow
        })
      }
      pyro.mesh.visible = Boolean(currentSimState.activeHazards?.hasPyroclasticFlow)
      lahar.group.visible = Boolean(currentSimState.activeHazards?.hasLaharRisk)
      embers.points.visible = hasLavaGlow
      ashColumn.mesh.visible = hasPlume
      ashParticles.points.visible = hasPlume
      fumarole.setSteamVisible(hasPlume)
      windStreamlines.group.visible = currentSimState.hasWindData !== false
      landslide.group.visible = true
      landslideSim.group.visible = false
      // Cincin radius 3D hanya bila angka radius benar-benar ada di teks rekomendasi PVMBG
      dangerRing.setState(currentSimState.hasExplicitRadius ? currentSimState : null)
      return
    }

    if (currentHazardMode === 'landslide') {
      pyro.mesh.visible = false
      lahar.group.visible = false
      embers.points.visible = false
      ashParticles.points.visible = false
      ashColumn.mesh.visible = false
      fumarole.setSteamVisible(false)
      windStreamlines.group.visible = false
      dangerRing.setState(null)
      // Tebing runtuhan cokelat hanya tampil bila lereng benar-benar bergerak (kejadian aktif / kerentanan Tinggi)
      landslide.group.visible = (currentSimState.slopeMotion || 'stable') === 'moving'
      landslideSim.group.visible = true
      group.position.set(0, 0, 0)
      return
    }

    if (currentHazardMode === 'earthquake') {
      pyro.mesh.visible = false
      lahar.group.visible = false
      embers.points.visible = false
      ashParticles.points.visible = false
      ashColumn.mesh.visible = false
      fumarole.setSteamVisible(false)
      windStreamlines.group.visible = false
      dangerRing.setState(null)
      landslide.group.visible = true
      landslideSim.group.visible = false
    }
  }

  /**
   * Alias kompatibel untuk pemanggil mode Gunung Api.
   *
   * @param {object | null} simState
   */
  function applySimulationState(simState) {
    if (!simState) {
      setHazardMode('glossary')
      return
    }
    applyHazardState('volcano', simState)
  }

  /**
   * Memperbarui seluruh animasi prosedural setiap frame.
   *
   * @param {number} elapsedTime - Total waktu animasi (detik).
   * @param {string | null} [activeZoneId=null] - `zoneId` aktif (memicu getaran zona likuefaksi).
   */
  function update(elapsedTime, activeZoneId = null) {
    const dt = Math.min(Math.max(elapsedTime - lastElapsed, 0), 0.05)
    lastElapsed = elapsedTime

    const glow = Math.sin(elapsedTime * 2.6)
    const isVolcano = currentHazardMode === 'volcano'
    const isLandslide = currentHazardMode === 'landslide'
    const isEarthquake = currentHazardMode === 'earthquake'

    const magmaScale =
      isVolcano && currentSimState
        ? currentSimState.magmaGlowIntensity
        : isLandslide || isEarthquake
          ? 0.45
          : 1.8
    volcano.lavaMaterial.emissiveIntensity = magmaScale + glow * (0.22 * magmaScale)
    volcano.veinMaterial.emissiveIntensity = magmaScale * 1.3 + glow * (0.28 * magmaScale)
    magma.conduitMaterial.emissiveIntensity = magmaScale * 1.1 + glow * (0.24 * magmaScale)
    village.beaconMaterial.emissiveIntensity = Math.sin(elapsedTime * 4) > 0 ? 2.6 : 0.4

    // Getaran seismik mikro (dibatasi agar nyaman, hanya aktif bila data gempa/tremor tercatat)
    if (isVolcano && currentSimState?.activeHazards?.hasSeismicTremor) {
      const amp = Math.min(0.045, currentSimState.statusLevel >= 4 ? 0.04 : 0.02)
      group.position.x = Math.sin(elapsedTime * 36) * amp
      group.position.z = Math.cos(elapsedTime * 29) * amp * 0.75
    } else if (isEarthquake && currentSimState) {
      const amp = Math.min(0.055, currentSimState.shakeAmplitude || 0.025)
      const freq = Math.min(44, 24 + (currentSimState.waveFrequency || 1.5) * 5)
      group.position.x = Math.sin(elapsedTime * freq) * amp
      group.position.z = Math.cos(elapsedTime * (freq * 0.82)) * amp * 0.8
    } else if (group.position.x !== 0 || group.position.z !== 0) {
      group.position.x = 0
      group.position.z = 0
    }

    const level = isVolcano && currentSimState ? currentSimState.statusLevel || 1 : 3
    const pyroSpeed = isVolcano && currentSimState ? (level >= 4 ? 1.35 : 1.05) : 1
    const emberIntensity = isVolcano && currentSimState ? Math.max(0.5, (level - 1) * 0.65) : 1

    fumarole.update(elapsedTime)
    radarFloor.update(elapsedTime)
    if (windStreamlines.group.visible)
      windStreamlines.update(elapsedTime, isVolcano ? currentSimState : null)
    if (dustMotes.points.visible) dustMotes.update(elapsedTime)
    if (pyro.mesh.visible) pyro.update(elapsedTime, pyroSpeed)
    if (ashColumn.mesh.visible) ashColumn.update(elapsedTime, isVolcano ? currentSimState : null)
    if (ashParticles.points.visible)
      ashParticles.update(elapsedTime, isVolcano ? currentSimState : null)
    if (embers.points.visible) embers.update(elapsedTime, emberIntensity)
    if (lahar.group.visible) lahar.update(elapsedTime, dt)
    if (landslideSim.group.visible) {
      const glossarySlideState = {
        slopeMotion: 'moving',
        isRainTriggered: false,
        slideSpeed: 0.55,
        slideVolume: 0.72,
        groundSaturation: 0.45,
        zoneColorHex: 0xd97706,
      }
      landslideSim.update(elapsedTime, dt, isLandslide ? currentSimState : glossarySlideState)
    }

    const liquefactionActive =
      activeZoneId === 'likuefaksi' || (isEarthquake && Boolean(currentSimState?.hasLiquefaction))
    liquefaction.update(elapsedTime, liquefactionActive)

    subduction.update(elapsedTime, isEarthquake ? currentSimState : null)
    ocean.update(elapsedTime, dt, isEarthquake ? currentSimState : null, isVolcano || isLandslide)
    dangerRing.update(elapsedTime)
    highlight.update(elapsedTime, dt)
  }

  /**
   * Membersihkan tekstur prosedural & InstancedMesh milik diorama.
   * (Geometri & material dibersihkan oleh `createSceneManager().dispose()`.)
   */
  function dispose() {
    Object.values(textures).forEach((texture) => texture.dispose())
    ;[
      ...volcano.instanced,
      ...landslide.instanced,
      ...forest.instanced,
      ...ocean.instanced,
    ].forEach((mesh) => mesh?.dispose?.())
  }

  return {
    group,
    terrainMesh: terrain,
    markers,
    treeCount: forest.treeCount,
    setHazardMode,
    applyHazardState,
    applySimulationState,
    setQualityTier,
    update,
    setHighlight: highlight.setHighlight,
    dispose,
  }
}
