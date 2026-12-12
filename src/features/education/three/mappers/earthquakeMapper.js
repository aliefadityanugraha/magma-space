import { splitCleanRecommendations, stripHtmlSafe } from './volcanoVarMapper'

function detectSecondaryHazards(text = '') {
  const lower = String(text || '').toLowerCase()
  // Hormati kalimat negasi resmi PVMBG ("tidak diikuti oleh bahaya ikutan seperti ...")
  const negated = /tidak\s+(?:diikuti|memicu|berpotensi)[^.]{0,90}(?:bahaya\s+ikutan|likuefaksi|retakan\s+tanah|penurunan\s+lahan)/.test(
    lower,
  )
  if (negated) {
    return {
      hasLiquefaction: false,
      hasGroundCracks: false,
      hasLandslideSecondary: false,
    }
  }
  return {
    hasLiquefaction: /likuefaksi|zona\s+ambles|penurunan\s+lahan/.test(lower),
    hasGroundCracks: /retakan\s+tanah|sesar\s+permukaan/.test(lower),
    hasLandslideSecondary: /longsoran|gerakan\s+tanah/.test(lower),
  }
}

function getEarthquakeLevelMeta(magnitude, isTsunami) {
  if (isTsunami || magnitude >= 7.0) {
    return {
      statusLevel: 4,
      statusLabel: isTsunami ? 'Potensi Tsunami' : 'Gempa Kuat',
      themeHex: 0xef4444,
      badgeClass: 'bg-red-50 text-red-700 border-red-300',
      dotClass: 'bg-red-600',
    }
  }
  if (magnitude >= 6.0) {
    return {
      statusLevel: 3,
      statusLabel: 'Gempa Merusak',
      themeHex: 0xf97316,
      badgeClass: 'bg-orange-50 text-orange-800 border-orange-300',
      dotClass: 'bg-orange-500',
    }
  }
  if (magnitude >= 5.0) {
    return {
      statusLevel: 2,
      statusLabel: 'Gempa Sedang',
      themeHex: 0xeab308,
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
      dotClass: 'bg-amber-500',
    }
  }
  return {
    statusLevel: 1,
    statusLabel: 'Gempa Ringan',
    themeHex: 0x10b981,
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  }
}

/**
 * Memetakan item laporan Gempa Bumi & Tsunami (`GET /api/v2/earthquake-tsunami`)
 * menjadi parameter simulasi 3D gelombang seismik, tsunami pesisir, & zona ambles/likuefaksi.
 *
 * @param {object | null | undefined} item
 */
export function mapEarthquakeTo3DState(item) {
  const raw = item || {}
  const magnitude = Number(raw.magnitude) || 5.0
  const depthKm = Number(raw.kedalaman) || 10.0
  const isTsunami = Boolean(raw.berpotensi_tsunami)

  const judul = stripHtmlSafe(raw.judul || 'Analisis Kejadian Gempa Bumi')
  const deskripsi = stripHtmlSafe(raw.deskripsi || '')
  const recommendationsList = splitCleanRecommendations(raw.rekomendasi || '')
  const secondary = detectSecondaryHazards(`${deskripsi} ${recommendationsList.join(' ')}`)

  const meta = getEarthquakeLevelMeta(magnitude, isTsunami)

  // Kedalaman dangkal (<= 70 km) memperkuat amplifikasi guncangan di permukaan
  const shallowFactor = depthKm <= 30 ? 1.25 : depthKm <= 70 ? 1.0 : 0.65
  const magNorm = Math.min(1, Math.max(0, (magnitude - 4.0) / 4.0))
  const seismicIntensity = Number((0.35 + magNorm * 1.05 * shallowFactor).toFixed(2))
  const waveFrequency = Number((1.4 + magNorm * 2.2).toFixed(2))
  const shakeAmplitude = Number((0.014 + magNorm * 0.065 * shallowFactor).toFixed(3))

  const tsunamiWaveHeight = isTsunami ? (magnitude >= 7.0 ? 1.45 : 1.15) : 0.14
  const depthCategory = depthKm <= 70 ? 'Dangkal' : depthKm <= 300 ? 'Menengah' : 'Dalam'

  return {
    id: String(raw.id || 'eq-sim'),
    hazardType: 'earthquake',
    title: judul,
    location: String(raw.lokasi || raw.kota_terdekat || 'Indonesia'),
    nearestCity: String(raw.kota_terdekat || raw.lokasi || '-'),
    datetimeLabel: `${raw.local_datetime || '-'} ${raw.time_zone || ''}`.trim(),
    latitude: Number(raw.latitude) || 0,
    longitude: Number(raw.longitude) || 0,
    magnitude: Number(magnitude.toFixed(1)),
    depthKm: Number(depthKm.toFixed(1)),
    depthCategory,
    intensityLabel: String(raw.intensitas || '-'),
    isTsunami,
    tsunamiStatusLabel: isTsunami ? 'Berpotensi Tsunami' : 'Tidak Berpotensi Tsunami',

    // Status & styling
    statusLevel: meta.statusLevel,
    statusLabel: meta.statusLabel,
    themeHex: meta.themeHex,
    badgeClass: meta.badgeClass,
    dotClass: meta.dotClass,

    // Parameter visual 3D (hiposenter, gelombang P/S, tsunami kanan, likuefaksi kiri)
    seismicIntensity,
    waveFrequency,
    shakeAmplitude,
    tsunamiWaveHeight,
    hasLiquefaction: secondary.hasLiquefaction || secondary.hasGroundCracks,
    secondaryHazards: secondary,
    weatherType: isTsunami ? 'rainy' : 'clear',

    // Konten bersih (bebas tag HTML)
    deskripsi,
    recommendationsList,
    thumbnailUrl: String(raw.thumbnail || '').trim(),
  }
}
