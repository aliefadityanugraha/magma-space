import { splitCleanRecommendations, stripHtmlSafe } from './volcanoVarMapper'

const VULNERABILITY_META = {
  HIGH: {
    level: 4,
    vulnerabilityLevel: 'HIGH',
    label: 'Kerentanan Tinggi',
    shortLabel: 'Tinggi',
    themeHex: 0xef4444,
    badgeClass: 'bg-red-50 text-red-700 border-red-300',
    dotClass: 'bg-red-600',
    isActiveSlide: true,
    rainIntensity: 1.0,
    slideSpeed: 1.45,
    slideVolume: 1.25,
    debrisOpacity: 1.0,
    groundSaturation: 0.92,
  },
  MEDIUM: {
    level: 3,
    vulnerabilityLevel: 'MEDIUM',
    label: 'Kerentanan Menengah',
    shortLabel: 'Menengah',
    themeHex: 0xf59e0b,
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-300',
    dotClass: 'bg-orange-500',
    isActiveSlide: true,
    rainIntensity: 0.45,
    slideSpeed: 0.45,
    slideVolume: 0.55,
    debrisOpacity: 0.5,
    groundSaturation: 0.55,
  },
  LOW: {
    level: 1,
    vulnerabilityLevel: 'LOW',
    label: 'Kerentanan Rendah',
    shortLabel: 'Rendah',
    themeHex: 0x10b981,
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    isActiveSlide: false,
    rainIntensity: 0,
    slideSpeed: 0,
    slideVolume: 0,
    debrisOpacity: 0,
    groundSaturation: 0.1,
  },
}

const RELOCATION_TITLE_REGEX =
  /calon\s+lahan\s+relokasi|lahan\s+relokasi|pemeriksaan\s+lahan|hunian\s+tetap|\bhuntap\b/i

const INCIDENT_TITLE_REGEX =
  /kejadian\s+gerakan\s+tanah|tanggapan\s+kejadian|bencana\s+tanah\s+longsor|longsoran|aliran\s+bahan\s+rombakan|gerakan\s+tanah/i

const STABLE_TEXT_REGEX =
  /kerentanan[^.\n]{0,40}sangat\s+rendah|tidak\s+ditemukan\s+(?:indikasi|tanda-tanda)/i

const HIGH_TEXT_REGEX =
  /kerentanan[^.\n]{0,40}tinggi|zona\s+tinggi|longsoran\s+bahan\s+rombakan|aliran\s+bahan\s+rombakan|tebing\s+curam/i

function detectVulnerabilityLevel(judul = '', deskripsi = '', kerentananText = '') {
  const titleLower = String(judul || '').toLowerCase()
  const vulnLower = String(kerentananText || '').toLowerCase()
  const descLower = String(deskripsi || '').toLowerCase()

  // Prioritas 1: Judul secara eksplisit merupakan Kajian Lahan Relokasi / Huntap
  if (RELOCATION_TITLE_REGEX.test(titleLower)) {
    return 'LOW'
  }

  // Prioritas 2: Judul merupakan laporan kejadian gerakan tanah / longsor -> selalu aktif (HIGH / MEDIUM)
  if (INCIDENT_TITLE_REGEX.test(titleLower)) {
    if (HIGH_TEXT_REGEX.test(vulnLower) || HIGH_TEXT_REGEX.test(descLower)) {
      return 'HIGH'
    }
    if (
      /menengah|\bnendatan\b|\bslump\b/.test(vulnLower) ||
      /menengah|\bnendatan\b|\bslump\b/.test(descLower)
    ) {
      return 'MEDIUM'
    }
    return 'HIGH'
  }

  // Prioritas 3: Laporan non-kejadian dengan keterangan kerentanan sangat rendah / stabil
  if (STABLE_TEXT_REGEX.test(vulnLower) || STABLE_TEXT_REGEX.test(descLower)) {
    return 'LOW'
  }
  if (HIGH_TEXT_REGEX.test(vulnLower) || HIGH_TEXT_REGEX.test(descLower)) {
    return 'HIGH'
  }
  if (/kerentanan[^.\n]{0,40}rendah/.test(vulnLower)) {
    return 'LOW'
  }
  return 'MEDIUM'
}

function extractSlopeLabel(text = '') {
  const angleMatch = text.match(
    /(\d+(?:[.,]\d+)?\s*°?\s*(?:-|–|s\.?d\.?|hingga)\s*\d+(?:[.,]\d+)?\s*°)/i,
  )
  if (angleMatch) return angleMatch[1].replace(/\s+/g, '')
  const singleMatch = text.match(/kemiringan[^.\n]{0,20}?(\d+(?:[.,]\d+)?\s*°)/i)
  if (singleMatch) return singleMatch[1].replace(/\s+/g, '')
  if (/sangat\s+curam|terjal/i.test(text)) return 'Terjal (>35°)'
  if (/curam/i.test(text)) return 'Curam (25°–35°)'
  if (/landai|dataran\s+rendah/i.test(text)) return 'Landai (<8°)'
  return 'Perbukitan (15°–25°)'
}

const SLOPE_MOTION_LABEL = {
  stable: 'Lereng tenang / stabil',
  cracks: 'Retakan permukaan ringan',
  moving: 'Bidang gelincir bergerak (ilustrasi)',
}

/** stable: kajian lahan / kerentanan rendah | cracks: kerentanan menengah | moving: kejadian aktif / kerentanan tinggi */
function resolveSlopeMotion(reportType, vulnerabilityLevel) {
  if (reportType === 'relocation' || vulnerabilityLevel === 'LOW') return 'stable'
  if (reportType === 'incident' || vulnerabilityLevel === 'HIGH') return 'moving'
  return 'cracks'
}

/**
 * Preset Eksplorasi Manual kondisi lereng (tidak mengubah teks laporan resmi).
 *
 * @param {object} baseState
 * @param {'stable' | 'cracks' | 'moving' | null} motion
 */
export function applyManualSlopePreset(baseState, motion) {
  if (!baseState || !motion || motion === baseState.slopeMotion) return baseState
  const lvl = motion === 'moving' ? 'HIGH' : motion === 'cracks' ? 'MEDIUM' : 'LOW'
  const meta = VULNERABILITY_META[lvl]
  return {
    ...baseState,
    isSimulatedScenario: true,
    slopeMotion: motion,
    slopeMotionLabel: SLOPE_MOTION_LABEL[motion],
    vulnerabilityLevel: meta.vulnerabilityLevel,
    isActiveSlide: meta.isActiveSlide,
    statusLevel: meta.level,
    statusLabel: meta.shortLabel,
    vulnerabilityLabel: meta.label,
    themeHex: meta.themeHex,
    zoneColorHex: meta.themeHex,
    badgeClass: meta.badgeClass,
    dotClass: meta.dotClass,
    slideSpeed: meta.slideSpeed,
    slideVolume: meta.slideVolume,
    debrisOpacity: meta.debrisOpacity,
    groundSaturation: meta.groundSaturation,
  }
}

function formatRegion(item = {}) {
  const seen = new Set()
  const parts = []
  const rawList = [
    item.kecamatan
      ? /^kec\.?\s/i.test(String(item.kecamatan).trim())
        ? String(item.kecamatan).trim()
        : `Kec. ${String(item.kecamatan).trim()}`
      : '',
    item.kabupaten_kota,
    item.provinsi,
  ]
  for (const raw of rawList) {
    const clean = String(raw || '').trim()
    if (!clean) continue
    const formatted = clean.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
    const key = formatted.replace(/^kec\.\s*/i, '').toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    parts.push(formatted)
  }
  return parts.length ? parts.join(', ') : 'Indonesia'
}

/**
 * Memetakan item laporan Gerakan Tanah (`GET /api/v2/ground-movement` + opsional detail by ID)
 * menjadi parameter simulasi 3D tebing longsor kanan & UI laporan PVMBG.
 *
 * @param {object | null | undefined} item
 * @param {object | null} [detailData=null]
 */
export function mapLandslideTo3DState(item, detailData = null) {
  const raw = item || {}
  const detailLaporan = detailData?.laporan || null

  const judul = stripHtmlSafe(detailLaporan?.judul || raw.judul || 'Laporan Gerakan Tanah')
  const deskripsi = stripHtmlSafe(detailLaporan?.deskripsi || raw.deskripsi || '')
  const kerentananText = stripHtmlSafe(raw.kerentanan || '')
  const rekomendasiSource =
    Array.isArray(detailData?.rekomendasi) && detailData.rekomendasi.length
      ? detailData.rekomendasi
      : raw.rekomendasi || ''
  const recommendationsList = splitCleanRecommendations(rekomendasiSource)

  const combined = `${judul} ${deskripsi} ${kerentananText}`
  const isRelocation = RELOCATION_TITLE_REGEX.test(judul)
  const reportType = isRelocation ? 'relocation' : 'incident'
  const reportTypeLabel = isRelocation ? 'Kajian Relokasi' : 'Kejadian Longsor'

  const vulnerabilityLevel = detectVulnerabilityLevel(judul, deskripsi, kerentananText)
  const meta = VULNERABILITY_META[vulnerabilityLevel] || VULNERABILITY_META.MEDIUM
  const slopeLabel = extractSlopeLabel(combined)
  const isRainTriggered = /hujan|curah\s+hujan|jenuh\s+air/i.test(combined)
  const slopeMotion = resolveSlopeMotion(reportType, vulnerabilityLevel)
  const firstSentence = (txt) =>
    String(txt || '')
      .replace(/\s+/g, ' ')
      .trim()
      .split(/[.!?]\s/)[0]
      .slice(0, 220)

  return {
    id: String(raw.id || 'gt-sim'),
    hazardType: 'landslide',
    title: judul,
    shortTitle: raw.kecamatan
      ? `Kec. ${String(raw.kecamatan)
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase())}`
      : judul.slice(0, 42),
    reporter: String(detailLaporan?.pelapor || raw.pelapor || 'PVMBG'),
    datetimeLabel: `${raw.local_datetime || '-'} ${raw.time_zone || ''}`.trim(),
    location: formatRegion(raw),
    latitude: Number(raw.latitude) || 0,
    longitude: Number(raw.longitude) || 0,
    reportType,
    reportTypeLabel,

    // Status & kalibrasi kerentanan
    vulnerabilityLevel: meta.vulnerabilityLevel,
    isActiveSlide: meta.isActiveSlide,
    statusLevel: meta.level,
    statusLabel: meta.shortLabel,
    vulnerabilityLabel: meta.label,
    themeHex: meta.themeHex,
    badgeClass: meta.badgeClass,
    dotClass: meta.dotClass,

    // Parameter visual 3D tebing kanan
    slopeLabel,
    slopeMotion,
    slopeMotionLabel: SLOPE_MOTION_LABEL[slopeMotion],
    reportQuote: judul,
    vulnerabilityQuote: firstSentence(kerentananText) || firstSentence(deskripsi),
    isSimulatedScenario: false,
    isRainTriggered,
    rainIntensity: isRainTriggered ? Math.max(0.35, meta.rainIntensity) : 0,
    groundSaturation: meta.groundSaturation,
    slideSpeed: meta.slideSpeed,
    slideVolume: meta.slideVolume,
    debrisOpacity: meta.debrisOpacity,
    zoneColorHex: meta.themeHex,
    weatherType: isRainTriggered ? 'rainy' : 'clear',

    // Konten laporan bersih (bebas tag HTML)
    deskripsi,
    kerentananText,
    recommendationsList,
    thumbnailUrl: String(raw.thumbnail || '').trim(),
  }
}
