import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  createDocumentSheetTexture,
  createFabricTexture,
  createMeshGridTexture,
  createPedestalDegreeRingTexture,
  createPhoneScreenTexture,
  createSoftShadowTexture,
  createStudioTopoFloorTexture,
  createZipperTexture,
} from './proceduralBagTextures'

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.6,
    metalness: 0.06,
    ...extra,
  })
}

// =====================================================================
// 11 SUB-BUILDER ITEM PERLENGKAPAN 3D BERDETAIL STUDIO
// =====================================================================

/** 1. Dokumen & Surat Berharga: Map ziplock transparan kebiruan + 3 lembar dokumen + stempel merah */
function createDocumentMesh(docSheetTex) {
  const g = new THREE.Group()

  const pouch = new THREE.Mesh(
    new RoundedBoxGeometry(0.76, 0.96, 0.11, 3, 0.025),
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.16,
      metalness: 0.04,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  )
  g.add(pouch)

  // Klip penyegel ziplock di bagian atas
  const sealBar = new THREE.Mesh(
    new RoundedBoxGeometry(0.78, 0.075, 0.13, 2, 0.02),
    mat(0x0284c7, { roughness: 0.35 }),
  )
  sealBar.position.y = 0.45
  g.add(sealBar)

  const slider = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.09, 0.15, 2, 0.02), mat(0xf8fafc))
  slider.position.set(0.24, 0.45, 0)
  g.add(slider)

  // 3 lembar dokumen putih dengan teks & stempel merah di dalamnya
  const sheetMat = new THREE.MeshStandardMaterial({ map: docSheetTex, roughness: 0.85 })
  ;[-0.024, 0, 0.024].forEach((zOff, idx) => {
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.012), sheetMat)
    sheet.position.set(idx * 0.014 - 0.014, -0.03, zOff)
    sheet.rotation.z = (idx - 1) * 0.035
    g.add(sheet)
  })

  return g
}

/** 2. Uang Tunai: Dompet kulit cokelat tua sedikit terbuka + uang kertas hijau/merah + kartu ID */
function createCashWalletMesh() {
  const g = new THREE.Group()
  const leather = mat(0x5c3a21, { roughness: 0.72 })
  const stitch = mat(0xd6bfa2, { roughness: 0.8 })

  // Dua lipatan dompet sedikit terbuka membentuk huruf V tipis
  const backLeaf = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.44, 0.07, 3, 0.02), leather)
  backLeaf.position.set(0, 0, -0.05)
  backLeaf.rotation.x = -0.1
  const frontLeaf = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.44, 0.07, 3, 0.02), leather)
  frontLeaf.position.set(0, 0, 0.06)
  frontLeaf.rotation.x = 0.14

  // Detail garis jahitan pinggir depan
  const stitchLine = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.016, 0.012), stitch)
  stitchLine.position.set(0, -0.16, 0.115)

  // Tumpukan uang kertas hijau & merah menyembul dari atas
  const greenBill1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.28, 0.015),
    mat(0x16a34a, { roughness: 0.8 }),
  )
  greenBill1.position.set(-0.05, 0.22, -0.01)
  greenBill1.rotation.z = -0.1
  const redBill = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.28, 0.015),
    mat(0xdc2626, { roughness: 0.8 }),
  )
  redBill.position.set(0.05, 0.25, 0.01)
  redBill.rotation.z = 0.08
  const greenBill2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.26, 0.015),
    mat(0x22c55e, { roughness: 0.8 }),
  )
  greenBill2.position.set(0.0, 0.2, 0.025)

  // 1 Kartu identitas biru di slot depan
  const idCard = new THREE.Mesh(
    new RoundedBoxGeometry(0.28, 0.18, 0.012, 2, 0.01),
    mat(0x0284c7, { roughness: 0.3 }),
  )
  idCard.position.set(0.14, 0.12, 0.04)
  idCard.rotation.z = 0.05

  g.add(backLeaf, frontLeaf, stitchLine, greenBill1, redBill, greenBill2, idCard)
  return g
}

/** 3. Perlengkapan Mandi: Pouch mini + sikat gigi + tube pasta gigi + sabun oval + handuk gulung */
function createToiletriesMesh() {
  const g = new THREE.Group()

  // Pouch transparan dasar
  const pouch = new THREE.Mesh(
    new RoundedBoxGeometry(0.76, 0.56, 0.42, 3, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.2,
      metalness: 0.02,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  )
  pouch.position.y = -0.04
  g.add(pouch)

  // 1) Handuk mikrofiber tergulung rapi
  const towel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.5, 16),
    mat(0x38bdf8, { roughness: 0.92 }),
  )
  towel.rotation.z = Math.PI / 2
  towel.position.set(-0.04, -0.14, -0.06)
  g.add(towel)

  // 2) Kotak sabun + sabun oval pastel
  const soapBox = new THREE.Mesh(
    new RoundedBoxGeometry(0.28, 0.12, 0.19, 2, 0.03),
    mat(0xf8fafc, { roughness: 0.4 }),
  )
  soapBox.position.set(-0.14, 0.05, 0.08)
  const soapBar = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 14, 10),
    mat(0xf472b6, { roughness: 0.35 }),
  )
  soapBar.scale.set(1.25, 0.48, 0.85)
  soapBar.position.set(-0.14, 0.12, 0.08)
  g.add(soapBox, soapBar)

  // 3) Tube pasta gigi putih-biru + tutup ulir
  const pasteBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.075, 0.36, 14),
    mat(0xffffff, { roughness: 0.35 }),
  )
  pasteBody.position.set(0.16, 0.06, 0.06)
  pasteBody.rotation.z = -0.18
  const pasteStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.07, 0.14, 14),
    mat(0x0284c7),
  )
  pasteStripe.position.set(0.16, 0.06, 0.06)
  pasteStripe.rotation.z = -0.18
  const pasteCap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.06, 12), mat(0x0369a1))
  pasteCap.position.set(0.2, 0.25, 0.06)
  pasteCap.rotation.z = -0.18
  g.add(pasteBody, pasteStripe, pasteCap)

  // 4) Sikat gigi (gagang melengkung + kepala bulu putih)
  const brushHandle = new THREE.Mesh(
    new RoundedBoxGeometry(0.045, 0.56, 0.035, 2, 0.012),
    mat(0x0ea5e9, { roughness: 0.3 }),
  )
  brushHandle.position.set(0.28, 0.14, -0.06)
  brushHandle.rotation.z = -0.12
  const bristles = new THREE.Mesh(
    new RoundedBoxGeometry(0.08, 0.12, 0.055, 2, 0.01),
    mat(0xffffff, { roughness: 0.85 }),
  )
  bristles.position.set(0.32, 0.38, -0.05)
  bristles.rotation.z = -0.12
  g.add(brushHandle, bristles)

  return g
}

/** 4. Air Mineral: Botol PET bening (`transmission: 0.85, ior: 1.45`) + cincin penguat + air + label + tutup ulir */
function createWaterBottleMesh() {
  const g = new THREE.Group()

  const petMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.1,
    metalness: 0.06,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  })

  // Badan botol + bahu meruncing + leher
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.72, 24), petMat)
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.22, 0.2, 24), petMat)
  shoulder.position.y = 0.46
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 20), petMat)
  neck.position.y = 0.59

  // Cincin penguat botol (ribs)
  ;[-0.22, -0.1, 0.24].forEach((ry) => {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 8, 24), petMat)
    rib.rotation.x = Math.PI / 2
    rib.position.y = ry
    g.add(rib)
  })

  // Volume air biru muda jernih di dalam
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(0.198, 0.198, 0.62, 20),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.08,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  )
  water.position.y = -0.03

  // Label sabuk biru melingkar di tengah botol
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.225, 0.225, 0.22, 24),
    mat(0x0284c7, { roughness: 0.35 }),
  )
  label.position.y = 0.05

  // Tutup ulir biru tua
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.102, 0.102, 0.11, 20),
    mat(0x1e3a8a, { roughness: 0.4 }),
  )
  cap.position.y = 0.65

  g.add(body, shoulder, neck, water, label, cap)
  return g
}

/** 5. P3K & Obat-obatan: Kotak merah membulat + pegangan + kunci putih + palang timbul + perban + antiseptik */
function createFirstAidKitMesh() {
  const g = new THREE.Group()

  const box = new THREE.Mesh(
    new RoundedBoxGeometry(0.68, 0.48, 0.28, 4, 0.05),
    mat(0xdc2626, { roughness: 0.42 }),
  )
  // Palang putih (+) timbul di tutup depan
  const crossH = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.085, 0.03, 2, 0.01), mat(0xffffff))
  crossH.position.z = 0.145
  const crossV = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.26, 0.03, 2, 0.01), mat(0xffffff))
  crossV.position.z = 0.145

  // Pegangan jinjing atas + 2 engsel kunci putih
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.026, 8, 18, Math.PI), mat(0xf8fafc))
  handle.position.y = 0.24
  ;[-0.2, 0.2].forEach((lx) => {
    const latch = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.06, 0.04, 2, 0.01), mat(0xf8fafc))
    latch.position.set(lx, 0.22, 0.13)
    g.add(latch)
  })

  // Gulungan perban putih & botol antiseptik kecil di samping
  const bandage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.16, 16),
    mat(0xf8fafc, { roughness: 0.85 }),
  )
  bandage.position.set(0.45, -0.15, 0.05)
  const bottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.22, 14),
    mat(0x92400e, { roughness: 0.3 }),
  )
  bottle.position.set(0.46, 0.04, -0.05)
  const bottleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12), mat(0xffffff))
  bottleCap.position.set(0.46, 0.18, -0.05)

  g.add(box, crossH, crossV, handle, bandage, bottle, bottleCap)
  return g
}

/** 6. Alat Penerangan (Senter LED): Aluminium gelap + grip bergerigi + tombol oranye + lensa LED menyala */
function createFlashlightMesh() {
  const g = new THREE.Group()
  const metal = mat(0x1e293b, { metalness: 0.7, roughness: 0.3 })
  const headMetal = mat(0x334155, { metalness: 0.72, roughness: 0.28 })

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.1, 0.56, 20), metal)
  // Cincin grip bergerigi di pegangan
  ;[-0.18, -0.11, -0.04, 0.03].forEach((gy) => {
    const gripRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.012, 8, 20),
      mat(0x0f172a, { roughness: 0.6 }),
    )
    gripRing.rotation.x = Math.PI / 2
    gripRing.position.y = gy
    g.add(gripRing)
  })

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.102, 0.2, 22), headMetal)
  head.position.y = 0.36
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.016, 10, 24), metal)
  bezel.rotation.x = Math.PI / 2
  bezel.position.y = 0.46

  // Lensa kaca + inti LED kuning-putih menyala lembut
  const ledCore = new THREE.Mesh(
    new THREE.CircleGeometry(0.155, 22),
    mat(0xfef08a, { emissive: 0xfef08a, emissiveIntensity: 1.1, roughness: 0.15 }),
  )
  ledCore.rotation.x = -Math.PI / 2
  ledCore.position.y = 0.458

  // Sakelar karet oranye di samping
  const switchBtn = new THREE.Mesh(
    new RoundedBoxGeometry(0.055, 0.09, 0.05, 2, 0.015),
    mat(0xf97316, { roughness: 0.5 }),
  )
  switchBtn.position.set(0, 0.15, 0.105)

  g.add(barrel, head, bezel, ledCore, switchBtn)
  g.rotation.z = -0.25
  return g
}

/** 7. Pakaian Ganti 3 Hari: 3 lapis pakaian terlipat padat (`RoundedBoxGeometry`) + tali pengikat (strap) */
function createClothesStackMesh() {
  const g = new THREE.Group()

  const layers = [
    { y: -0.18, color: 0x475569, w: 0.72, d: 0.5 }, // Celana abu-abu
    { y: 0.0, color: 0x1e3a5f, w: 0.7, d: 0.48 }, // Kaos biru navy
    { y: 0.17, color: 0xf5e6d3, w: 0.68, d: 0.46 }, // Pakaian hangat/handuk krem
  ]
  layers.forEach((l) => {
    const fold = new THREE.Mesh(
      new RoundedBoxGeometry(l.w, 0.16, l.d, 4, 0.045),
      mat(l.color, { roughness: 0.9 }),
    )
    fold.position.y = l.y
    g.add(fold)
  })

  // Tali pengikat (compression strap) + gesper hitam di tengah
  const strap = new THREE.Mesh(
    new RoundedBoxGeometry(0.11, 0.56, 0.52, 2, 0.015),
    mat(0x0f172a, { roughness: 0.7 }),
  )
  const buckle = new THREE.Mesh(
    new RoundedBoxGeometry(0.14, 0.06, 0.12, 2, 0.015),
    mat(0x334155, { metalness: 0.3 }),
  )
  buckle.position.set(0, 0.27, 0.05)

  g.add(strap, buckle)
  return g
}

/** 8. Peluit Darurat: Bentuk pea-less safety whistle oranye (`ExtrudeGeometry`) + cincin logam + tali lanyard */
function createWhistleMesh() {
  const g = new THREE.Group()
  const orangeMat = mat(0xf97316, { roughness: 0.34, metalness: 0.08 })

  // Profil siluet peluit khas (ruang resonansi bundar + corong tiup pipih)
  const shape = new THREE.Shape()
  shape.absarc(0, 0, 0.17, -Math.PI * 0.65, Math.PI * 0.65, false)
  shape.lineTo(-0.34, 0.14)
  shape.lineTo(-0.36, 0.03)
  shape.lineTo(-0.14, -0.02)
  shape.closePath()

  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
    }),
    orangeMat,
  )
  body.position.z = -0.08

  // Lubang resonansi gelap di bagian atas
  const notch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.14), mat(0x1e293b))
  notch.position.set(-0.12, 0.145, 0)

  // Cincin logam (split ring) + tali lanyard tipis
  const splitRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.016, 8, 20),
    mat(0xcbd5e1, { metalness: 0.85, roughness: 0.22 }),
  )
  splitRing.position.set(0.24, 0.02, 0)

  const lanyardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.32, 0.02, 0),
    new THREE.Vector3(0.48, -0.12, 0.05),
    new THREE.Vector3(0.4, -0.32, -0.03),
    new THREE.Vector3(0.24, -0.18, -0.04),
    new THREE.Vector3(0.32, 0.02, 0),
  ])
  const lanyard = new THREE.Mesh(
    new THREE.TubeGeometry(lanyardCurve, 24, 0.014, 6, true),
    mat(0x1e293b, { roughness: 0.8 }),
  )

  g.add(body, notch, splitRing, lanyard)
  return g
}

/** 9. Masker Pelindung: Masker melengkung 3D + 3 lipatan pleats biru muda + kawat hidung + 2 tali telinga */
function createMaskMesh() {
  const g = new THREE.Group()
  const maskMat = mat(0xbae6fd, { roughness: 0.82, side: THREE.DoubleSide })

  // Badan masker melengkung 3D dengan 3 gelombang lipatan (pleats)
  const geo = new THREE.PlaneGeometry(0.58, 0.36, 16, 12)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const curveZ = Math.cos((x / 0.29) * (Math.PI / 2)) * 0.09
    const pleatZ = Math.sin(y * 34) * 0.012
    pos.setZ(i, curveZ + pleatZ)
  }
  geo.computeVertexNormals()
  const body = new THREE.Mesh(geo, maskMat)

  // Kawat penjepit hidung tipis di tepi atas
  const noseWire = new THREE.Mesh(
    new RoundedBoxGeometry(0.22, 0.022, 0.025, 2, 0.008),
    mat(0xf8fafc, { metalness: 0.3 }),
  )
  noseWire.position.set(0, 0.165, 0.088)

  // Dua tali pengait telinga elastis melengkung di kiri & kanan
  const earMat = mat(0xf8fafc, { roughness: 0.75 })
  ;[-1, 1].forEach((side) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.28, 0.14, 0.01),
      new THREE.Vector3(side * 0.44, 0.09, -0.05),
      new THREE.Vector3(side * 0.46, -0.09, -0.05),
      new THREE.Vector3(side * 0.28, -0.14, 0.01),
    ])
    const strap = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.011, 6, false), earMat)
    g.add(strap)
  })

  g.add(body, noseWire)
  return g
}

/** 10. Makanan Ringan Tahan Lama: Kaleng metalik dengan tutup pull-tab + kemasan biskuit energi emas-cokelat */
function createEmergencyFoodMesh() {
  const g = new THREE.Group()

  // Kemasan biskuit energi bantal persegi panjang + ujung bergerigi (crimped seal)
  const pouch = new THREE.Mesh(
    new RoundedBoxGeometry(0.44, 0.52, 0.17, 4, 0.05),
    mat(0xd97706, { roughness: 0.55, metalness: 0.15 }),
  )
  pouch.position.set(-0.16, 0.02, -0.02)

  const band = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.14, 0.18),
    mat(0xfef3c7, { roughness: 0.7 }),
  )
  band.position.set(-0.16, 0.07, -0.02)

  ;[-0.27, 0.29].forEach((cy) => {
    const crimp = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.04, 0.03),
      mat(0xb45309, { roughness: 0.5 }),
    )
    crimp.position.set(-0.16, cy, -0.02)
    g.add(crimp)
  })

  // Kaleng makanan siap santap metalik + label merah + cincin tarik (pull-tab ring)
  const metalMat = mat(0xcbd5e1, { metalness: 0.75, roughness: 0.25 })
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 22), metalMat)
  can.position.set(0.24, -0.08, 0.06)
  const canLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.175, 0.21, 22),
    mat(0xdc2626, { roughness: 0.5 }),
  )
  canLabel.position.set(0.24, -0.08, 0.06)
  const canRim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.012, 8, 22), metalMat)
  canRim.rotation.x = Math.PI / 2
  canRim.position.set(0.24, 0.09, 0.06)
  const pullTab = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 6, 14), metalMat)
  pullTab.rotation.x = Math.PI / 2
  pullTab.position.set(0.29, 0.1, 0.06)

  g.add(pouch, band, can, canLabel, canRim, pullTab)
  return g
}

/** 11. Ponsel & Powerbank: Smartphone layar menyala + kabel USB melengkung + Powerbank 4 LED biru */
function createPhonePowerbankMesh(phoneScreenTex) {
  const g = new THREE.Group()

  // Smartphone tipis berbingkai hitam
  const phoneBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.32, 0.58, 0.045, 3, 0.018),
    mat(0x0f172a, { metalness: 0.5, roughness: 0.25 }),
  )
  phoneBody.position.set(-0.18, 0.05, 0.06)

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.27, 0.5),
    new THREE.MeshStandardMaterial({
      map: phoneScreenTex,
      emissiveMap: phoneScreenTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.1,
    }),
  )
  screen.position.set(-0.18, 0.05, 0.086)

  // Powerbank aluminium abu-abu gelap + 4 titik LED indikator biru menyala
  const pbBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.3, 0.48, 0.12, 3, 0.025),
    mat(0x334155, { metalness: 0.65, roughness: 0.32 }),
  )
  pbBody.position.set(0.22, -0.02, -0.02)

  const ledMat = mat(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 1.4, roughness: 0.1 })
  ;[-0.06, -0.02, 0.02, 0.06].forEach((lx) => {
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.013, 10), ledMat)
    dot.position.set(0.22 + lx, 0.14, 0.044)
    g.add(dot)
  })

  // Kabel USB melengkung (`TubeGeometry` + `CatmullRomCurve3`) menghubungkan keduanya
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, -0.24, 0.06),
    new THREE.Vector3(-0.12, -0.4, 0.14),
    new THREE.Vector3(0.14, -0.38, 0.1),
    new THREE.Vector3(0.22, -0.26, -0.01),
  ])
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(cableCurve, 22, 0.016, 8, false),
    mat(0xe2e8f0, { roughness: 0.45 }),
  )

  g.add(phoneBody, screen, pbBody, cable)
  return g
}

function buildItemById(itemId, textures) {
  let g
  switch (itemId) {
    case 'dokumen-berharga':
      g = createDocumentMesh(textures.docSheet)
      break
    case 'uang-tunai':
      g = createCashWalletMesh()
      break
    case 'perlengkapan-mandi':
      g = createToiletriesMesh()
      break
    case 'air-mineral':
      g = createWaterBottleMesh()
      break
    case 'p3k-obat':
      g = createFirstAidKitMesh()
      break
    case 'alat-penerangan':
      g = createFlashlightMesh()
      break
    case 'pakaian-ganti':
      g = createClothesStackMesh()
      break
    case 'peluit':
      g = createWhistleMesh()
      break
    case 'masker':
      g = createMaskMesh()
      break
    case 'makanan-tahan-lama':
      g = createEmergencyFoodMesh()
      break
    case 'ponsel-powerbank':
    default:
      g = createPhonePowerbankMesh(textures.phoneScreen)
      break
  }

  g.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true
      child.receiveShadow = true
      child.userData.itemId = itemId
    }
  })
  g.userData.itemId = itemId
  return g
}

// =====================================================================
// MASTER BUILDER TAS RANSEL UNIVERSAL POLOSAN BERDETAIL STUDIO
// =====================================================================

/**
 * Membangun Tas Ransel Outdoor/Emergency Universal Polosan (Deep Navy `#1e3a5f` & Slate Gelap `#0f172a`,
 * kain Cordura bertekstur bump, ritsleting bergigi metalik, strip reflektif perak tanpa logo,
 * kompartemen dalam bersekat, `frontFlapGroup` berengsel bawah) + 11 item detail studio + garis penghubung.
 *
 * @param {Array<object>} items - Daftar 11 item dari `emergencyBagItems.json`.
 */
export function buildUniversalBag3D(items = []) {
  const rootGroup = new THREE.Group()

  const textures = {
    fabric: createFabricTexture(),
    zipper: createZipperTexture(),
    meshGrid: createMeshGridTexture(),
    degreeRing: createPedestalDegreeRingTexture(),
    docSheet: createDocumentSheetTexture(),
    phoneScreen: createPhoneScreenTexture(),
    shadow: createSoftShadowTexture(),
    studioTopo: createStudioTopoFloorTexture(),
  }

  // Material utama tas (Deep Navy Cordura + Dark Slate Reinforced Base + Silver Reflective)
  const navyCordura = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.78,
    metalness: 0.04,
    bumpMap: textures.fabric,
    bumpScale: 0.015,
  })
  const slateBase = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.78,
    metalness: 0.06,
    bumpMap: textures.fabric,
    bumpScale: 0.015,
  })
  const slatePocket = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.74,
    metalness: 0.05,
    bumpMap: textures.fabric,
    bumpScale: 0.012,
  })
  const zipperTrackMat = new THREE.MeshStandardMaterial({
    map: textures.zipper,
    roughness: 0.42,
    metalness: 0.55,
  })
  const meshPocketMat = new THREE.MeshStandardMaterial({
    map: textures.meshGrid,
    color: 0x334155,
    transparent: true,
    opacity: 0.78,
    roughness: 0.8,
    side: THREE.DoubleSide,
  })
  const linerMat = mat(0xe2e8f0, { roughness: 0.9 })
  const reflectiveMat = mat(0xcbd5e1, { roughness: 0.22, metalness: 0.55 })
  const buckleMat = mat(0x1e293b, { roughness: 0.45, metalness: 0.2 })

  // ===== 1. Infinite Cyclorama Floor & Pedestal Putar Berindikator 360° =====
  const cycloramaFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.9,
      metalness: 0,
    }),
  )
  cycloramaFloor.rotation.x = -Math.PI / 2
  cycloramaFloor.position.y = -1.85
  cycloramaFloor.receiveShadow = true
  rootGroup.add(cycloramaFloor)

  // Lantai studio topografi lembut (radial alpha fade + cincin koordinat konsentris #cbd5e1)
  const studioTopoFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 46),
    new THREE.MeshBasicMaterial({
      map: textures.studioTopo,
      transparent: true,
      depthWrite: false,
    }),
  )
  studioTopoFloor.rotation.x = -Math.PI / 2
  studioTopoFloor.position.y = -1.842
  rootGroup.add(studioTopoFloor)

  const pedestalSideMat = mat(0xe2e8f0, { roughness: 0.42, metalness: 0.08 })
  const pedestalTopMat = new THREE.MeshStandardMaterial({
    map: textures.degreeRing,
    roughness: 0.45,
    metalness: 0.04,
  })
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.08, 64), [
    pedestalSideMat,
    pedestalTopMat,
    pedestalSideMat,
  ])
  pedestal.position.y = -1.82
  pedestal.receiveShadow = true
  rootGroup.add(pedestal)

  // Contact shadow lembut tepat di bawah alas tas di atas piringan pedestal
  const bagContactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.0, 4.0),
    new THREE.MeshBasicMaterial({ map: textures.shadow, transparent: true, depthWrite: false }),
  )
  bagContactShadow.rotation.x = -Math.PI / 2
  bagContactShadow.position.y = -1.775
  rootGroup.add(bagContactShadow)

  // ===== 2. Cangkang Tas Ransel Ergonomis (RoundedBoxGeometry + Dinding Berongga) =====
  const bagGroup = new THREE.Group()
  rootGroup.add(bagGroup)

  // Dinding belakang melengkung halus & lapisan interior abu-abu terang (#e2e8f0)
  const backWall = new THREE.Mesh(new RoundedBoxGeometry(2.18, 2.84, 0.18, 4, 0.06), navyCordura)
  backWall.position.set(0, -0.14, -0.68)
  backWall.castShadow = true
  backWall.receiveShadow = true
  bagGroup.add(backWall)

  const backLiner = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 2.56), linerMat)
  backLiner.position.set(0, -0.14, -0.58)
  bagGroup.add(backLiner)

  // Bantalan punggung ergonomis + sepasang tali bahu empuk melengkung + gesper plastik
  const backPad = new THREE.Mesh(new RoundedBoxGeometry(1.88, 2.46, 0.14, 4, 0.05), slateBase)
  backPad.position.set(0, -0.16, -0.82)
  bagGroup.add(backPad)

  ;[-0.62, 0.62].forEach((sx) => {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.92, 1.04, -0.82),
      new THREE.Vector3(sx * 1.24, 0.35, -1.2),
      new THREE.Vector3(sx * 1.22, -0.68, -1.16),
      new THREE.Vector3(sx * 1.06, -1.36, -0.8),
    ])
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 22, 0.1, 8, false), slateBase)
    strap.scale.set(1.25, 1, 0.62) // Pipihkan tali bahu agar tampak empuk ergonomis
    strap.castShadow = true
    bagGroup.add(strap)

    // Strip reflektif kecil & gesper plastik (buckle) pada setiap tali bahu
    const strapRef = new THREE.Mesh(
      new RoundedBoxGeometry(0.12, 0.28, 0.03, 2, 0.01),
      reflectiveMat,
    )
    strapRef.position.set(sx * 1.54, 0.18, -0.78)
    bagGroup.add(strapRef)

    const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.14, 0.07, 2, 0.02), buckleMat)
    buckle.position.set(sx * 1.48, -0.78, -0.74)
    bagGroup.add(buckle)
  })

  // Pegangan jinjing atas (top grab handle)
  const grabHandle = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 10, 24, Math.PI), slateBase)
  grabHandle.position.set(0, 1.28, -0.4)
  grabHandle.castShadow = true
  bagGroup.add(grabHandle)

  // Dinding samping kiri & kanan (sedikit meruncing ke atas) + kantong jaring dalam & saku botol luar
  ;[-1.02, 1.02].forEach((sx) => {
    const sideWall = new THREE.Mesh(new RoundedBoxGeometry(0.16, 2.74, 1.36, 4, 0.05), navyCordura)
    sideWall.position.set(sx, -0.15, -0.02)
    sideWall.rotation.z = sx < 0 ? -0.035 : 0.035
    sideWall.castShadow = true
    sideWall.receiveShadow = true
    bagGroup.add(sideWall)

    const sideLiner = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.5), linerMat)
    sideLiner.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2
    sideLiner.position.set(sx < 0 ? sx + 0.085 : sx - 0.085, -0.15, -0.02)
    bagGroup.add(sideLiner)

    // Kantong jaring transparan bermotif grid di dinding samping dalam
    const innerMeshPocket = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.72), meshPocketMat)
    innerMeshPocket.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2
    innerMeshPocket.position.set(sx < 0 ? sx + 0.11 : sx - 0.11, -0.68, 0.04)
    bagGroup.add(innerMeshPocket)

    // Saku botol elastis berjaring di sisi luar kiri & kanan
    const outerBottlePocket = new THREE.Mesh(
      new RoundedBoxGeometry(0.14, 0.92, 0.84, 3, 0.04),
      meshPocketMat,
    )
    outerBottlePocket.position.set(sx < 0 ? sx - 0.11 : sx + 0.11, -0.96, -0.04)
    bagGroup.add(outerBottlePocket)

    const elasticRim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.86), slateBase)
    elasticRim.position.set(sx < 0 ? sx - 0.11 : sx + 0.11, -0.5, -0.04)
    bagGroup.add(elasticRim)
  })

  // Alas bawah diperkuat (Dark Slate `#0f172a`) & bahu atas melengkung
  const bottomFloor = new THREE.Mesh(new RoundedBoxGeometry(2.22, 0.22, 1.44, 4, 0.06), slateBase)
  bottomFloor.position.set(0, -1.55, -0.02)
  bottomFloor.castShadow = true
  bottomFloor.receiveShadow = true
  bagGroup.add(bottomFloor)

  const bottomLiner = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 1.24), linerMat)
  bottomLiner.rotation.x = -Math.PI / 2
  bottomLiner.position.set(0, -1.43, -0.02)
  bagGroup.add(bottomLiner)

  const topCap = new THREE.Mesh(new RoundedBoxGeometry(2.04, 0.2, 0.96, 4, 0.07), navyCordura)
  topCap.position.set(0, 1.22, -0.22)
  topCap.castShadow = true
  bagGroup.add(topCap)

  // Jalur ritsleting bergigi metalik di sekeliling bukaan utama
  const zipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.02, -1.32, 0.65),
    new THREE.Vector3(-0.98, 1.12, 0.64),
    new THREE.Vector3(0, 1.26, 0.62),
    new THREE.Vector3(0.98, 1.12, 0.64),
    new THREE.Vector3(1.02, -1.32, 0.65),
  ])
  const mainZipper = new THREE.Mesh(
    new THREE.TubeGeometry(zipCurve, 40, 0.036, 8, false),
    zipperTrackMat,
  )
  bagGroup.add(mainZipper)

  // ===== 3. Sekat Kompartemen Dalam & Lampu Interior Hangat =====
  // Kantong dokumen/laptop belakang
  const rearSleeve = new THREE.Mesh(new RoundedBoxGeometry(1.92, 1.4, 0.04, 2, 0.015), slatePocket)
  rearSleeve.position.set(0, -0.68, -0.28)
  bagGroup.add(rearSleeve)

  // Kantong jaring depan bawah
  const frontMeshTray = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 0.03), meshPocketMat)
  frontMeshTray.position.set(0, -1.04, 0.56)
  bagGroup.add(frontMeshTray)

  const interiorLight = new THREE.PointLight(0xfffbeb, 0, 7, 1.35)
  interiorLight.position.set(0, 0.95, 0.65)
  bagGroup.add(interiorLight)

  // ===== 4. Panel Penutup Depan (`frontFlapGroup`) Berengsel di `y = -1.55` =====
  const frontFlapGroup = new THREE.Group()
  frontFlapGroup.position.set(0, -1.55, 0.68)
  bagGroup.add(frontFlapGroup)

  const frontDoor = new THREE.Mesh(new RoundedBoxGeometry(2.06, 2.74, 0.16, 4, 0.06), navyCordura)
  frontDoor.position.set(0, 1.37, 0)
  frontDoor.castShadow = true
  frontDoor.receiveShadow = true
  frontFlapGroup.add(frontDoor)

  const doorLiner = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 2.52), linerMat)
  doorLiner.rotation.y = Math.PI
  doorLiner.position.set(0, 1.37, -0.085)
  frontFlapGroup.add(doorLiner)

  // Saku ritsleting depan polosan + strip reflektif perak horizontal (tanpa logo/tulisan)
  const frontPocket = new THREE.Mesh(new RoundedBoxGeometry(1.68, 1.12, 0.26, 4, 0.06), slatePocket)
  frontPocket.position.set(0, 0.82, 0.16)
  frontPocket.castShadow = true
  frontFlapGroup.add(frontPocket)

  const pocketZipTrack = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.055, 0.04), zipperTrackMat)
  pocketZipTrack.position.set(0, 1.24, 0.295)
  frontFlapGroup.add(pocketZipTrack)

  const pocketPullTab = new THREE.Mesh(
    new RoundedBoxGeometry(0.06, 0.14, 0.04, 2, 0.015),
    buckleMat,
  )
  pocketPullTab.position.set(0.58, 1.19, 0.32)
  frontFlapGroup.add(pocketPullTab)

  const upperReflective = new THREE.Mesh(
    new RoundedBoxGeometry(1.56, 0.08, 0.025, 2, 0.01),
    reflectiveMat,
  )
  upperReflective.position.set(0, 2.02, 0.09)
  frontFlapGroup.add(upperReflective)

  const lowerReflective = new THREE.Mesh(
    new RoundedBoxGeometry(1.24, 0.065, 0.025, 2, 0.01),
    reflectiveMat,
  )
  lowerReflective.position.set(0, 0.56, 0.3)
  frontFlapGroup.add(lowerReflective)

  // ===== 5. 11 Item Detail Studio + Garis Penghubung Halus =====
  const itemEntries = []
  const clickableMeshes = []

  items.forEach((item, index) => {
    const meshGroup = buildItemById(item.id, textures)
    const insideVec = new THREE.Vector3(item.insidePos.x, item.insidePos.y, item.insidePos.z)
    const explodedVec = new THREE.Vector3(
      item.explodedPos.x,
      item.explodedPos.y,
      item.explodedPos.z,
    )

    meshGroup.position.copy(insideVec)
    bagGroup.add(meshGroup)

    meshGroup.traverse((child) => {
      if (child.isMesh) clickableMeshes.push(child)
    })

    // Soft frosted disc di belakang item (meningkatkan kontras objek putih spt Masker & Dokumen di mode Breakdown)
    const frostedDiscMat = new THREE.MeshBasicMaterial({
      color: index % 2 === 0 ? 0xe2e8f0 : 0xbae6fd,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const frostedDisc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 32), frostedDiscMat)
    frostedDisc.position.set(0, 0, -0.26)
    meshGroup.add(frostedDisc)

    // Cincin sorot hijau (saat item dicentang siap) / berdenyut (saat disorot filter prioritas bencana)
    const statusRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const statusRing = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.7, 36), statusRingMat)
    statusRing.position.set(0, 0, -0.23)
    meshGroup.add(statusRing)

    const dx = explodedVec.x
    const dy = explodedVec.y - 0.15
    const radialLen = Math.hypot(dx, dy) || 1
    const anchorVec = new THREE.Vector3(
      Math.max(-0.92, Math.min(0.92, (dx / radialLen) * 0.92)),
      Math.max(-0.85, Math.min(1.18, 0.15 + (dy / radialLen) * 1.05)),
      0.24,
    )

    const lineGeo = new THREE.BufferGeometry().setFromPoints([anchorVec.clone(), anchorVec.clone()])
    const lineMat = new THREE.LineDashedMaterial({
      color: 0x475569,
      dashSize: 0.14,
      gapSize: 0.1,
      transparent: true,
      opacity: 0,
    })
    const leaderLine = new THREE.Line(lineGeo, lineMat)
    leaderLine.computeLineDistances()
    bagGroup.add(leaderLine)

    itemEntries.push({
      id: item.id,
      item,
      index,
      group: meshGroup,
      insideVec,
      anchorVec,
      explodedVec,
      leaderLine,
      lineMat,
      frostedDisc,
      frostedDiscMat,
      statusRing,
      statusRingMat,
      bobPhase: index * 0.62,
    })
  })

  function syncLeaderLine(entry) {
    const pos = entry.leaderLine.geometry.attributes.position
    const ax = entry.anchorVec.x
    const ay = entry.anchorVec.y
    const az = entry.anchorVec.z
    const tx = entry.group.position.x
    const ty = entry.group.position.y
    const tz = entry.group.position.z
    const vx = tx - ax
    const vy = ty - ay
    const vz = tz - az
    const dist = Math.hypot(vx, vy, vz) || 1
    const trim = Math.min(0.64, dist * 0.35)
    const scale = Math.max(0, (dist - trim) / dist)
    pos.setXYZ(0, ax, ay, az)
    pos.setXYZ(1, ax + vx * scale, ay + vy * scale, az + vz * scale)
    pos.needsUpdate = true
    entry.leaderLine.computeLineDistances()
  }

  /**
   * Animasi mengambang pelan + cincin sorot hijau (siap) & denyut prioritas bencana setiap frame.
   */
  function update(
    elapsedTime,
    viewMode,
    selectedItemId = null,
    packedSet = null,
    prioritySet = null,
    priorityColorHex = 0xf97316,
  ) {
    const isExploded = viewMode === 'EXPLODED_VIEW'
    const hasPriority = Boolean(prioritySet && prioritySet.size > 0)

    itemEntries.forEach((entry) => {
      const isSelected = entry.id === selectedItemId
      const isPacked = Boolean(packedSet?.has(entry.id))
      const isPriority = hasPriority && prioritySet.has(entry.id)

      if (isExploded) {
        const amp = isSelected || isPriority ? 0.095 : 0.055
        entry.group.position.y =
          entry.explodedVec.y + Math.sin(elapsedTime * 1.9 + entry.index) * amp
        entry.group.rotation.y =
          Math.sin(elapsedTime * 0.8 + entry.bobPhase) * (isSelected || isPriority ? 0.52 : 0.22)
        syncLeaderLine(entry)
      }

      // Cincin sorot 3D: prioritas bencana berdenyut, atau cincin hijau lembut jika sudah dicentang siap
      if (isPriority && viewMode !== 'CLOSED') {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 4.2 + entry.bobPhase)
        entry.statusRingMat.color.setHex(priorityColorHex)
        entry.statusRingMat.opacity = 0.45 + pulse * 0.48
        entry.statusRing.scale.setScalar(1.0 + pulse * 0.16)
      } else if (isPacked && viewMode !== 'CLOSED') {
        entry.statusRingMat.color.setHex(0x10b981)
        entry.statusRingMat.opacity = isExploded ? 0.68 : 0.35
        entry.statusRing.scale.setScalar(1.0 + Math.sin(elapsedTime * 2.2 + entry.bobPhase) * 0.04)
      } else {
        entry.statusRingMat.opacity = 0
      }
    })
  }

  function dispose() {
    Object.values(textures).forEach((tex) => tex.dispose())
    const geometries = new Set()
    const materials = new Set()
    rootGroup.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry)
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m))
        else materials.add(obj.material)
      }
    })
    geometries.forEach((geo) => geo.dispose())
    materials.forEach((m) => m.dispose())
  }

  return {
    rootGroup,
    bagGroup,
    frontFlapGroup,
    interiorLight,
    itemEntries,
    clickableMeshes,
    syncLeaderLine,
    update,
    dispose,
  }
}
