import * as THREE from 'three'

function createCanvas(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/**
 * Tekstur kain Cordura / Ballistic Nylon (pola anyaman ripstop mikro)
 * untuk bumpMap & kekasaran permukaan bodi tas Deep Navy & alas Slate.
 */
export function createFabricTexture() {
  const size = 256
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)

  // Anyaman benang mikro horizontal & vertikal
  const step = 4
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const checker = ((x / step) + (y / step)) % 2 === 0
      ctx.fillStyle = checker ? '#969696' : '#6c6c6c'
      ctx.fillRect(x, y, step - 1, step - 1)
    }
  }

  // Garis grid penguat ripstop setiap 32px
  ctx.strokeStyle = 'rgba(220, 220, 220, 0.45)'
  ctx.lineWidth = 1
  for (let i = 0; i < size; i += 32) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, size)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(size, i)
    ctx.stroke()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(5, 5)
  texture.colorSpace = THREE.NoColorSpace
  texture.anisotropy = 4
  return texture
}

/**
 * Tekstur pola gigi ritsleting metalik berseling untuk jalur lintasan ritsleting.
 */
export function createZipperTexture() {
  const canvas = createCanvas(256, 32)
  const ctx = canvas.getContext('2d')

  // Pita kain hitam matte dasar
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, 256, 32)

  // Gigi ritsleting metalik perak gelap berseling atas-bawah
  for (let x = 2; x < 256; x += 8) {
    ctx.fillStyle = '#94a3b8'
    ctx.fillRect(x, 7, 4, 8)
    ctx.fillStyle = '#cbd5e1'
    ctx.fillRect(x + 4, 17, 4, 8)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(14, 1)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/**
 * Tekstur jaring elastis (mesh grid) untuk kantong botol samping & saku jaring dalam.
 */
export function createMeshGridTexture() {
  const size = 128
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')

  ctx.clearRect(0, 0, size, size)
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.85)'
  ctx.lineWidth = 3

  for (let i = -size; i < size * 2; i += 14) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i + size, size)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(i + size, 0)
    ctx.lineTo(i, size)
    ctx.stroke()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(3, 3)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/**
 * Tekstur lembar dokumen putih dengan garis teks tipis & stempel merah resmi.
 */
export function createDocumentSheetTexture() {
  const canvas = createCanvas(256, 320)
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#fefce8'
  ctx.fillRect(0, 0, 256, 320)

  // Header dokumen
  ctx.fillStyle = '#1e3a5f'
  ctx.fillRect(26, 26, 120, 12)
  ctx.fillStyle = '#94a3b8'
  ctx.fillRect(26, 46, 84, 6)

  // Baris teks tipis
  ctx.fillStyle = '#cbd5e1'
  for (let y = 76; y < 228; y += 16) {
    const w = y % 32 === 0 ? 180 : 200
    ctx.fillRect(26, y, w, 5)
  }

  // Stempel merah bundar
  ctx.strokeStyle = '#dc2626'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(182, 256, 26, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(220, 38, 38, 0.2)'
  ctx.fill()

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/**
 * Tekstur layar smartphone menyala lembut dengan indikator baterai & sinyal darurat.
 */
export function createPhoneScreenTexture() {
  const canvas = createCanvas(128, 256)
  const ctx = canvas.getContext('2d')

  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#0f172a')
  grad.addColorStop(1, '#1e3a5f')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 256)

  // Bar sinyal (kiri atas)
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(14, 24, 5, 6)
  ctx.fillRect(22, 20, 5, 10)
  ctx.fillRect(30, 16, 5, 14)
  ctx.fillRect(38, 12, 5, 18)

  // Ikon baterai hijau (kanan atas)
  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 2
  ctx.strokeRect(86, 14, 26, 14)
  ctx.fillStyle = '#22c55e'
  ctx.fillRect(89, 17, 19, 8)
  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(113, 18, 3, 6)

  // Jam digital besar & kartu peringatan darurat
  ctx.fillStyle = '#f8fafc'
  ctx.font = 'bold 26px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('08:45', 64, 96)

  ctx.fillStyle = 'rgba(249, 115, 22, 0.9)'
  ctx.fillRect(16, 130, 96, 42)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 11px sans-serif'
  ctx.fillText('SIAGA DARURAT', 64, 155)

  // Indikator baterai pengisian
  ctx.fillStyle = '#34d399'
  ctx.font = 'bold 12px sans-serif'
  ctx.fillText('⚡ 100%', 64, 215)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/**
 * Bayangan kontak radial lembut di bawah pedestal studio.
 */
export function createSoftShadowTexture() {
  const size = 256
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 122)
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)')
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.09)')
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/**
 * Tekstur piringan pedestal putih bersih dengan cincin skala sudut 360° tipis
 * di sekeliling tepinya (tanpa teks atau logo instansi).
 */
export function createPedestalDegreeRingTexture() {
  const size = 512
  const cx = size / 2
  const cy = size / 2
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)

  // Lingkaran pembatas luar & dalam tipis
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, 238, 0, Math.PI * 2)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.7)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(cx, cy, 214, 0, Math.PI * 2)
  ctx.stroke()

  // Garis skala derajat 360° (setiap 5° garis tipis, setiap 30° garis utama)
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180
    const isMajor = deg % 30 === 0
    const rOuter = 236
    const rInner = isMajor ? 218 : 227

    ctx.strokeStyle = isMajor ? 'rgba(71, 85, 105, 0.75)' : 'rgba(148, 163, 184, 0.5)'
    ctx.lineWidth = isMajor ? 2.2 : 1.2
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner)
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter)
    ctx.stroke()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/**
 * Tekstur lantai studio topografi lembut (`PlaneGeometry`) dengan radial alpha fade
 * serta cincin koordinat konsentris tipis berwarna `#cbd5e1` di bawah pedestal tas.
 */
export function createStudioTopoFloorTexture() {
  const size = 1024
  const cx = size / 2
  const cy = size / 2
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')

  ctx.clearRect(0, 0, size, size)

  // Kisi koordinat studio halus (#cbd5e1)
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.7)'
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

  // Cincin koordinat konsentris tipis mengelilingi pedestal
  const ringRadii = [110, 175, 240, 315, 395, 465]
  ringRadii.forEach((r, idx) => {
    ctx.strokeStyle = idx % 2 === 0 ? 'rgba(148, 163, 184, 0.72)' : 'rgba(203, 213, 225, 0.85)'
    ctx.lineWidth = idx % 2 === 0 ? 1.8 : 1.2
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
  })

  // Garis sumbu silang halus
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(cx, 36)
  ctx.lineTo(cx, size - 36)
  ctx.moveTo(36, cy)
  ctx.lineTo(size - 36, cy)
  ctx.stroke()

  // Masker Radial Alpha Fade agar menyatu mulus ke lantai studio tanpa garis tepi kaku
  ctx.globalCompositeOperation = 'destination-in'
  const mask = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.48)
  mask.addColorStop(0, 'rgba(0, 0, 0, 0.65)')
  mask.addColorStop(0.58, 'rgba(0, 0, 0, 0.42)')
  mask.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, size, size)
  ctx.globalCompositeOperation = 'source-over'

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
