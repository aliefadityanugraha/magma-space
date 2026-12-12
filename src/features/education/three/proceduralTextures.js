import * as THREE from 'three'

/**
 * Generator angka acak deterministik (mulberry32) agar diorama selalu identik di setiap render.
 *
 * @param {number} [seed=1] - Nilai seed awal.
 * @returns {() => number} Fungsi yang mengembalikan angka 0..1.
 */
export function createSeededRandom(seed = 1) {
  let state = seed >>> 0
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function createCanvas(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/**
 * Membungkus canvas menjadi `THREE.CanvasTexture` yang siap dipakai sebagai map/bumpMap.
 *
 * @param {HTMLCanvasElement} canvas - Canvas sumber.
 * @param {{ color?: boolean, repeat?: boolean }} [options] - `color: true` untuk map warna (sRGB),
 *   `false` untuk data (bump/roughness). `repeat: false` untuk tekstur non-tiling.
 * @returns {THREE.CanvasTexture}
 */
function toTexture(canvas, { color = true, repeat = true } = {}) {
  const texture = new THREE.CanvasTexture(canvas)
  const wrap = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  texture.wrapS = wrap
  texture.wrapT = wrap
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/**
 * Tekstur batuan & strata tanah: garis sedimen berlapis horizontal + bintik mineral kasar.
 * Warnanya terang (mendekati putih) supaya dikalikan dengan warna material strata.
 *
 * @param {number} [seed=7]
 * @returns {THREE.CanvasTexture}
 */
export function createStrataTexture(seed = 7) {
  const size = 512
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  const rand = createSeededRandom(seed)

  let y = 0
  while (y < size) {
    const bandHeight = 6 + Math.floor(rand() * 26)
    const shade = Math.floor(155 + rand() * 72)
    ctx.fillStyle = `rgb(${shade}, ${shade - 6}, ${shade - 14})`
    ctx.fillRect(0, y, size, bandHeight)

    // Garis batas antar lapisan sedimen (frekuensi bulat agar tetap seamless horizontal)
    const phase = rand() * Math.PI * 2
    ctx.strokeStyle = `rgba(30, 14, 6, ${0.35 + rand() * 0.35})`
    ctx.lineWidth = 1 + rand() * 1.6
    ctx.beginPath()
    for (let x = 0; x <= size; x += 16) {
      const lineY = y + Math.sin((x / size) * Math.PI * 4 + phase) * 1.6
      if (x === 0) ctx.moveTo(x, lineY)
      else ctx.lineTo(x, lineY)
    }
    ctx.stroke()
    y += bandHeight
  }

  // Bintik mineral kasar (terang & gelap)
  for (let i = 0; i < 2600; i++) {
    const isLight = rand() > 0.5
    ctx.fillStyle = isLight
      ? `rgba(255, 250, 235, ${0.3 + rand() * 0.4})`
      : `rgba(30, 18, 10, ${0.28 + rand() * 0.4})`
    ctx.beginPath()
    ctx.arc(rand() * size, rand() * size, 0.6 + rand() * 1.8, 0, Math.PI * 2)
    ctx.fill()
  }

  return toTexture(canvas)
}

/**
 * Tekstur retakan lava pijar (Voronoi): kerak gelap dengan celah oranye-kuning menyala.
 * Dipakai sebagai `map` sekaligus `emissiveMap` sehingga hanya celah retakan yang berpendar.
 *
 * @param {number} [seed=11]
 * @returns {THREE.CanvasTexture}
 */
export function createLavaCrackTexture(seed = 11) {
  const size = 256
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  const rand = createSeededRandom(seed)
  const seeds = Array.from({ length: 28 }, () => [rand() * size, rand() * size])

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let d1 = Infinity
      let d2 = Infinity

      // Jarak toroidal agar tekstur tetap seamless saat diulang
      for (const [sx, sy] of seeds) {
        let dx = Math.abs(px - sx)
        let dy = Math.abs(py - sy)
        dx = Math.min(dx, size - dx)
        dy = Math.min(dy, size - dy)
        const d = dx * dx + dy * dy
        if (d < d1) {
          d2 = d1
          d1 = d
        } else if (d < d2) {
          d2 = d
        }
      }

      const edge = Math.sqrt(d2) - Math.sqrt(d1)
      const i = (py * size + px) * 4

      if (edge < 5) {
        // Celah retakan: oranye di tepi, kuning terang di tengah
        const t = 1 - edge / 5
        image.data[i] = 255
        image.data[i + 1] = Math.round(110 + t * 130)
        image.data[i + 2] = Math.round(10 + t * 90)
      } else {
        // Kerak basal gelap dengan sedikit rona merah di dekat retakan
        const noise = rand() * 14
        const rim = Math.max(0, 1 - (edge - 5) / 10)
        image.data[i] = Math.round(36 + noise + rim * 60)
        image.data[i + 1] = Math.round(15 + noise * 0.5 + rim * 10)
        image.data[i + 2] = Math.round(10 + noise * 0.3)
      }
      image.data[i + 3] = 255
    }
  }

  ctx.putImageData(image, 0, 0)
  return toTexture(canvas)
}

/**
 * Tekstur riak air (height map grayscale) dari gabungan gelombang sinus berfrekuensi bulat.
 * Dipakai sebagai `bumpMap` untuk laut, tsunami, dan aliran lahar yang berkilau.
 *
 * @returns {THREE.CanvasTexture}
 */
export function createWaterRippleTexture() {
  const size = 256
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  const TAU = Math.PI * 2

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = px / size
      const v = py / size
      const h =
        0.5 +
        0.22 * Math.sin(TAU * (3 * u + v)) +
        0.16 * Math.sin(TAU * (-2 * u + 5 * v)) +
        0.1 * Math.sin(TAU * (7 * u + 4 * v)) +
        0.06 * Math.sin(TAU * (11 * u - 9 * v))
      const value = Math.max(0, Math.min(255, Math.round(h * 255)))
      const i = (py * size + px) * 4
      image.data[i] = value
      image.data[i + 1] = value
      image.data[i + 2] = value
      image.data[i + 3] = 255
    }
  }

  ctx.putImageData(image, 0, 0)
  return toTexture(canvas, { color: false })
}

/**
 * Tekstur noise batuan halus (grayscale) untuk bumpMap permukaan terrain.
 *
 * @param {number} [seed=3]
 * @returns {THREE.CanvasTexture}
 */
export function createRockNoiseTexture(seed = 3) {
  const size = 256
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  const rand = createSeededRandom(seed)

  ctx.fillStyle = 'rgb(128, 128, 128)'
  ctx.fillRect(0, 0, size, size)

  for (let i = 0; i < 1800; i++) {
    const shade = Math.floor(70 + rand() * 120)
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, ${0.35 + rand() * 0.4})`
    ctx.beginPath()
    ctx.arc(rand() * size, rand() * size, 0.8 + rand() * 3.4, 0, Math.PI * 2)
    ctx.fill()
  }

  return toTexture(canvas, { color: false })
}

/**
 * Tekstur jalan desa beraspal dengan marka tengah putus-putus dan garis tepi.
 *
 * @param {number} [seed=5]
 * @returns {THREE.CanvasTexture}
 */
export function createRoadTexture(seed = 5) {
  const width = 64
  const height = 256
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  const rand = createSeededRandom(seed)

  ctx.fillStyle = '#475569'
  ctx.fillRect(0, 0, width, height)

  for (let i = 0; i < 700; i++) {
    const shade = Math.floor(60 + rand() * 60)
    ctx.fillStyle = `rgba(${shade}, ${shade + 6}, ${shade + 14}, 0.55)`
    ctx.fillRect(rand() * width, rand() * height, 1.5, 1.5)
  }

  // Garis tepi jalan
  ctx.fillStyle = 'rgba(226, 232, 240, 0.75)'
  ctx.fillRect(3, 0, 2, height)
  ctx.fillRect(width - 5, 0, 2, height)

  // Marka tengah putus-putus kuning
  ctx.fillStyle = '#facc15'
  for (let y = 0; y < height; y += 64) {
    ctx.fillRect(width / 2 - 2, y + 8, 4, 32)
  }

  return toTexture(canvas)
}

/**
 * Gradasi langit Light Mode vertikal untuk `scene.background`.
 * Luminansi dijaga di bawah threshold bloom (0.85) agar langit tidak ikut berpendar.
 *
 * @returns {THREE.CanvasTexture}
 */
export function createSkyGradientTexture() {
  const canvas = createCanvas(4, 512)
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, 0, 512)
  gradient.addColorStop(0, '#bae6fd')
  gradient.addColorStop(0.55, '#f0f9ff')
  gradient.addColorStop(1, '#f8fafc')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 4, 512)
  return toTexture(canvas, { repeat: false })
}

/**
 * Bayangan kontak radial lembut untuk alas maket (studio plinth).
 *
 * @returns {THREE.CanvasTexture}
 */
export function createContactShadowTexture() {
  const size = 256
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, 'rgba(15, 23, 42, 0.55)')
  gradient.addColorStop(0.6, 'rgba(15, 23, 42, 0.2)')
  gradient.addColorStop(1, 'rgba(15, 23, 42, 0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  return toTexture(canvas, { repeat: false })
}

/**
 * Tekstur meja pemantauan topografi kartografis + Cincin Kompas Geospasial (`U/T/S/B` & derajat)
 * dengan radial alpha fade (pusat opacity 0.55 -> tepi luar transparan 0) untuk lantai di `y = -4.85`.
 *
 * @returns {THREE.CanvasTexture}
 */
export function createTopographicGridTexture() {
  const size = 1024
  const cx = size / 2
  const cy = size / 2
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')

  ctx.clearRect(0, 0, size, size)

  // 1. Kisi koordinat kartografis tipis (#94a3b8)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)'
  ctx.lineWidth = 1.1
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, size)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(size, i)
    ctx.stroke()
  }

  // 2. Garis kontur ketinggian topografi melengkung menyebar di sekitar maket
  const centers = [
    { x: cx, y: cy, baseR: 130, rings: 8, phase: 0.3 },
    { x: cx - 240, y: cy - 170, baseR: 48, rings: 5, phase: 1.4 },
    { x: cx + 245, y: cy + 175, baseR: 52, rings: 5, phase: 2.2 },
  ]

  centers.forEach(({ x, y, baseR, rings, phase }) => {
    for (let rIdx = 0; rIdx < rings; rIdx++) {
      const r = baseR + rIdx * 38
      ctx.strokeStyle = rIdx % 2 === 0 ? 'rgba(100, 116, 139, 0.85)' : 'rgba(148, 163, 184, 0.55)'
      ctx.lineWidth = rIdx % 2 === 0 ? 1.8 : 1.1
      ctx.beginPath()
      const steps = 80
      for (let s = 0; s <= steps; s++) {
        const a = (s / steps) * Math.PI * 2
        const wobble =
          Math.sin(a * 3 + phase + rIdx * 0.35) * 14 +
          Math.cos(a * 5 - phase) * 7
        const px = x + Math.cos(a) * (r + wobble)
        const py = y + Math.sin(a) * (r * 0.84 + wobble)
        if (s === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.stroke()
    }
  })

  // 3. Cincin Kompas Geospasial mengelilingi alas maket (radius 270..315 px)
  const compassOuterR = 316
  const compassInnerR = 286

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.85)'
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.arc(cx, cy, compassOuterR, 0, Math.PI * 2)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.6)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.arc(cx, cy, compassInnerR, 0, Math.PI * 2)
  ctx.stroke()

  // Garis tick derajat tiap 15° dan tick utama tiap 45°
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = ((deg - 90) * Math.PI) / 180
    const isMajor = deg % 90 === 0
    const isMid = deg % 45 === 0
    const r0 = isMajor ? compassInnerR - 10 : isMid ? compassInnerR - 4 : compassInnerR + 6
    const r1 = compassOuterR
    ctx.strokeStyle = isMajor ? 'rgba(30, 41, 59, 0.95)' : 'rgba(100, 116, 139, 0.7)'
    ctx.lineWidth = isMajor ? 2.6 : isMid ? 1.8 : 1.1
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0)
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1)
    ctx.stroke()
  }

  // Label huruf mata angin (U, T, S, B) dan skala derajat (0°, 90°, 180°, 270°)
  const cardinals = [
    { label: 'U', degText: '0°', deg: 0, highlight: true },
    { label: 'T', degText: '90°', deg: 90, highlight: false },
    { label: 'S', degText: '180°', deg: 180, highlight: false },
    { label: 'B', degText: '270°', deg: 270, highlight: false },
  ]

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  cardinals.forEach(({ label, degText, deg, highlight }) => {
    const rad = ((deg - 90) * Math.PI) / 180
    const lx = cx + Math.cos(rad) * (compassOuterR + 30)
    const ly = cy + Math.sin(rad) * (compassOuterR + 30)
    const dx = cx + Math.cos(rad) * (compassInnerR - 26)
    const dy = cy + Math.sin(rad) * (compassInnerR - 26)

    // Badge huruf mata angin
    ctx.font = '700 28px ui-sans-serif, system-ui, -apple-system, sans-serif'
    ctx.fillStyle = highlight ? 'rgba(2, 132, 199, 0.98)' : 'rgba(30, 41, 59, 0.92)'
    ctx.fillText(label, lx, ly)

    // Skala derajat tipis
    ctx.font = '600 15px ui-monospace, SFMono-Regular, monospace'
    ctx.fillStyle = 'rgba(71, 85, 105, 0.85)'
    ctx.fillText(degText, dx, dy)
  })

  // 4. Masker Radial Alpha Fade: pusat opacity 0.55 -> tepi luar memudar mulus ke opacity 0
  ctx.globalCompositeOperation = 'destination-in'
  const mask = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.49)
  mask.addColorStop(0, 'rgba(0, 0, 0, 0.55)')
  mask.addColorStop(0.62, 'rgba(0, 0, 0, 0.46)')
  mask.addColorStop(0.84, 'rgba(0, 0, 0, 0.18)')
  mask.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, size, size)
  ctx.globalCompositeOperation = 'source-over'

  return toTexture(canvas, { color: true, repeat: false })
}
