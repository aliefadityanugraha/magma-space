import gsap from 'gsap'

/**
 * 3 preset kamera utama Simulasi 3D Tas Siaga Bencana:
 * - `CLOSED`: Tampilan luar 3/4 tas ransel universal.
 * - `INTERIOR_POV`: Kamera masuk tepat di depan bukaan tas `(0, 0.8, 3.6)`.
 * - `EXPLODED_VIEW`: Sudut lebar melingkar (`radius = 4.2`) di sekeliling tas.
 */
export const BAG_MODE_CAMERAS = {
  CLOSED: {
    camPos: { x: 2.4, y: 1.45, z: 5.8 },
    targetPos: { x: 0, y: 0.05, z: 0 },
  },
  INTERIOR_POV: {
    camPos: { x: 0.15, y: 0.8, z: 3.9 },
    targetPos: { x: 0.15, y: -0.05, z: -0.1 },
  },
  EXPLODED_VIEW: {
    // Jarak & target terpusat agar tas berada di tengah vertikal dan seluruh 11 item + badge terlihat utuh tanpa menabrak tombol atas/bawah
    camPos: { x: 0.15, y: 1.45, z: 18.8 },
    targetPos: { x: 0.15, y: 0.25, z: 0 },
  },
}

/**
 * Menghentikan seluruh tween GSAP agar transisi antar mode & klik cepat tidak bertabrakan.
 */
export function killAllBagTweens(bagRig, camera, controls) {
  if (camera?.position) gsap.killTweensOf(camera.position)
  if (controls?.target) gsap.killTweensOf(controls.target)
  if (bagRig?.frontFlapGroup?.rotation) gsap.killTweensOf(bagRig.frontFlapGroup.rotation)
  if (bagRig?.interiorLight) gsap.killTweensOf(bagRig.interiorLight)

  bagRig?.itemEntries?.forEach((entry) => {
    gsap.killTweensOf(entry.group.position)
    gsap.killTweensOf(entry.group.rotation)
    gsap.killTweensOf(entry.group.scale)
    gsap.killTweensOf(entry.lineMat)
    if (entry.frostedDiscMat) gsap.killTweensOf(entry.frostedDiscMat)
  })
}

function isCompactScreen() {
  if (typeof window === 'undefined') return false
  return window.innerWidth < 1024
}

/**
 * Mengompensasi framing kamera pada layar mobile & tablet portrait (< 1024px) agar
 * tas dan lingkaran 11 item Breakdown Isi pas di tengah serta terlihat utuh.
 */
function getResponsiveBagPreset(mode) {
  const base = BAG_MODE_CAMERAS[mode] || BAG_MODE_CAMERAS.CLOSED
  if (!isCompactScreen()) return base

  if (mode === 'EXPLODED_VIEW') {
    return {
      camPos: { x: 0, y: 1.1, z: 20.5 },
      targetPos: { x: 0, y: -0.15, z: 0 },
    }
  }
  if (mode === 'INTERIOR_POV') {
    return {
      camPos: { x: 0, y: 0.65, z: 5.4 },
      targetPos: { x: 0, y: -0.1, z: -0.1 },
    }
  }
  return {
    camPos: { x: 2.5, y: 1.35, z: 7.4 },
    targetPos: { x: 0, y: -0.1, z: 0 },
  }
}

/**
 * Menerbangkan kamera & target OrbitControls secara halus dengan GSAP.
 */
function flyCamera(camera, controls, camPos, targetPos, duration = 1.15) {
  if (!camera || !controls) return
  gsap.killTweensOf(camera.position)
  gsap.killTweensOf(controls.target)

  controls.enabled = false

  gsap.to(camera.position, {
    x: camPos.x,
    y: camPos.y,
    z: camPos.z,
    duration,
    ease: 'power3.inOut',
    onUpdate: () => controls.update(),
    onComplete: () => {
      controls.enabled = true
      controls.update()
    },
  })

  gsap.to(controls.target, {
    x: targetPos.x,
    y: targetPos.y,
    z: targetPos.z,
    duration,
    ease: 'power3.inOut',
  })
}

/**
 * Menjalankan transisi lengkap ke salah satu dari 3 mode:
 * `'CLOSED' | 'INTERIOR_POV' | 'EXPLODED_VIEW'`.
 */
export function transitionToMode(mode, bagRig, camera, controls) {
  if (!bagRig) return
  killAllBagTweens(bagRig, camera, controls)

  const isOpen = mode === 'INTERIOR_POV' || mode === 'EXPLODED_VIEW'
  const isExploded = mode === 'EXPLODED_VIEW'

  // 1. Panel depan berengsel (`Math.PI * 0.48` rebah rapi di atas pedestal, `0` saat tertutup)
  gsap.to(bagRig.frontFlapGroup.rotation, {
    x: isOpen ? Math.PI * 0.48 : 0,
    duration: 0.85,
    ease: 'power2.inOut',
  })

  // 2. Lampu interior hangat di dalam rongga tas
  gsap.to(bagRig.interiorLight, {
    intensity: isOpen ? 2.6 : 0,
    duration: 0.65,
  })

  // 3. Posisi 11 barang + garis penunjuk bertitik
  bagRig.itemEntries.forEach((entry, idx) => {
    const targetVec = isExploded ? entry.explodedVec : entry.insideVec
    const delay = isExploded ? 0.14 + idx * 0.04 : idx * 0.02

    gsap.to(entry.group.position, {
      x: targetVec.x,
      y: targetVec.y,
      z: targetVec.z,
      duration: isExploded ? 0.85 : 0.6,
      delay,
      ease: isExploded ? 'back.out(1.2)' : 'power2.inOut',
      onUpdate: () => bagRig.syncLeaderLine(entry),
    })

    gsap.to(entry.group.rotation, {
      y: 0,
      duration: 0.5,
      ease: 'power2.out',
    })

    gsap.to(entry.group.scale, {
      x: 1,
      y: 1,
      z: 1,
      duration: 0.45,
      ease: 'power2.out',
    })

    gsap.to(entry.lineMat, {
      opacity: isExploded ? 0.52 : 0,
      duration: isExploded ? 0.45 : 0.25,
      delay: isExploded ? delay + 0.18 : 0,
    })

    if (entry.frostedDiscMat) {
      gsap.to(entry.frostedDiscMat, {
        opacity: isExploded ? 0.72 : 0,
        duration: isExploded ? 0.45 : 0.25,
        delay: isExploded ? delay + 0.1 : 0,
      })
    }
  })

  // 4. Transisi kamera GSAP sesuai preset mode (adaptif mobile portrait)
  const preset = getResponsiveBagPreset(mode)
  flyCamera(camera, controls, preset.camPos, preset.targetPos, 1.15)
}

/**
 * Menganimasikan seluruh 11 barang terbang masuk secara berurutan ke dalam kompartemen
 * masing-masing di dalam tas (`INTERIOR_POV`).
 */
export function animateSequentialPack(bagRig, camera, controls, onComplete) {
  if (!bagRig) return
  killAllBagTweens(bagRig, camera, controls)

  // Pastikan panel depan tas terbuka & lampu interior menyala
  gsap.to(bagRig.frontFlapGroup.rotation, {
    x: Math.PI * 0.48,
    duration: 0.65,
    ease: 'power2.inOut',
  })
  gsap.to(bagRig.interiorLight, {
    intensity: 2.6,
    duration: 0.5,
  })

  // Pastikan semua barang mulai dari posisi melingkar sebelum terbang masuk satu per satu
  const total = bagRig.itemEntries.length
  bagRig.itemEntries.forEach((entry, idx) => {
    entry.group.position.set(entry.explodedVec.x, entry.explodedVec.y, entry.explodedVec.z)
    entry.group.scale.set(1, 1, 1)
    entry.lineMat.opacity = 0.52
    if (entry.frostedDiscMat) entry.frostedDiscMat.opacity = 0.72
    bagRig.syncLeaderLine(entry)

    const startDelay = 0.35 + idx * 0.14

    gsap.to(entry.group.position, {
      x: entry.insideVec.x,
      y: entry.insideVec.y,
      z: entry.insideVec.z,
      duration: 0.58,
      delay: startDelay,
      ease: 'power3.inOut',
      onUpdate: () => bagRig.syncLeaderLine(entry),
      onComplete: idx === total - 1 ? () => onComplete?.() : undefined,
    })

    gsap.to(entry.group.rotation, {
      y: 0,
      duration: 0.45,
      delay: startDelay,
      ease: 'power2.out',
    })

    gsap.to(entry.group.scale, {
      x: 1,
      y: 1,
      z: 1,
      duration: 0.4,
      delay: startDelay,
      ease: 'power2.out',
    })

    gsap.to(entry.lineMat, {
      opacity: 0,
      duration: 0.28,
      delay: startDelay + 0.2,
    })

    if (entry.frostedDiscMat) {
      gsap.to(entry.frostedDiscMat, {
        opacity: 0,
        duration: 0.25,
        delay: startDelay,
      })
    }
  })

  const preset = getResponsiveBagPreset('INTERIOR_POV')
  flyCamera(camera, controls, preset.camPos, preset.targetPos, 1.35)
}

/**
 * Zoom-in kamera GSAP ke barang yang diklik (mendukung mode `INTERIOR_POV` maupun `EXPLODED_VIEW`).
 */
export function focusItemInMode(item, mode, bagRig, camera, controls) {
  if (!item || !bagRig) return

  const isCompact = typeof window !== 'undefined' && window.innerWidth < 1024
  const fitItemFocus = (camPos, targetPos) => {
    if (!camPos || !targetPos) return { camPos, targetPos }
    const dx = camPos.x - targetPos.x
    const dy = camPos.y - targetPos.y
    const dz = camPos.z - targetPos.z
    // Beri ruang aman atas agar badge alat tidak pernah tertutup bilah tombol atas (desktop & mobile)
    const factor = isCompact ? 1.28 : 1.22
    const yLift = isCompact ? 0.22 : 0.18
    return {
      camPos: {
        x: targetPos.x + dx * factor,
        y: targetPos.y + dy * factor + yLift,
        z: targetPos.z + dz * factor,
      },
      targetPos: {
        x: targetPos.x,
        y: targetPos.y + yLift,
        z: targetPos.z,
      },
    }
  }

  if (mode === 'INTERIOR_POV') {
    bagRig.itemEntries.forEach((entry) => {
      gsap.killTweensOf(entry.group.position)
      gsap.killTweensOf(entry.group.scale)
      const isTarget = entry.id === item.id

      gsap.to(entry.group.position, {
        x: entry.insideVec.x,
        y: entry.insideVec.y + (isTarget ? 0.16 : 0),
        z: entry.insideVec.z + (isTarget ? 0.22 : 0),
        duration: 0.5,
        ease: 'power2.out',
      })
      gsap.to(entry.group.scale, {
        x: isTarget ? 1.12 : 1,
        y: isTarget ? 1.12 : 1,
        z: isTarget ? 1.12 : 1,
        duration: 0.45,
        ease: 'power2.out',
      })
    })

    const view = fitItemFocus(item.insideCamPos, item.insideTargetPos)
    flyCamera(camera, controls, view.camPos, view.targetPos, 0.95)
    return
  }

  // Mode EXPLODED_VIEW
  bagRig.itemEntries.forEach((entry) => {
    gsap.killTweensOf(entry.group.scale)
    const isTarget = entry.id === item.id
    gsap.to(entry.group.scale, {
      x: isTarget ? 1.18 : 1,
      y: isTarget ? 1.18 : 1,
      z: isTarget ? 1.18 : 1,
      duration: 0.4,
      ease: 'power2.out',
    })
  })

  const view = fitItemFocus(item.explodedCamPos, item.explodedTargetPos)
  flyCamera(camera, controls, view.camPos, view.targetPos, 0.95)
}

/**
 * Mengembalikan kamera dari zoom-in barang ke sudut pandang penuh mode aktif saat ini.
 */
export function resetModeCamera(mode, bagRig, camera, controls) {
  if (!bagRig) return

  if (mode === 'INTERIOR_POV') {
    bagRig.itemEntries.forEach((entry) => {
      gsap.killTweensOf(entry.group.position)
      gsap.killTweensOf(entry.group.scale)
      gsap.to(entry.group.position, {
        x: entry.insideVec.x,
        y: entry.insideVec.y,
        z: entry.insideVec.z,
        duration: 0.45,
        ease: 'power2.out',
      })
      gsap.to(entry.group.scale, { x: 1, y: 1, z: 1, duration: 0.4 })
    })
  } else if (mode === 'EXPLODED_VIEW') {
    bagRig.itemEntries.forEach((entry) => {
      gsap.killTweensOf(entry.group.scale)
      gsap.to(entry.group.scale, { x: 1, y: 1, z: 1, duration: 0.4 })
    })
  }

  const preset = getResponsiveBagPreset(mode)
  flyCamera(camera, controls, preset.camPos, preset.targetPos, 0.95)
}
