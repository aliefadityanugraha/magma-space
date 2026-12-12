/**
 * Mesin penerjemah laporan VAR (Volcano Activity Report) MAGMA OPEN API v2
 * menjadi parameter visualisasi 3D secara murni & deterministik.
 */

const STATUS_META = {
  1: {
    statusLevel: 1,
    statusLabel: 'Normal',
    themeColor: '#067647',
    themeHex: 0x067647,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
    magmaGlow: 0.4,
    defaultRadiusKm: 0.5,
  },
  2: {
    statusLevel: 2,
    statusLabel: 'Waspada',
    themeColor: '#A16207',
    themeHex: 0xa16207,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500',
    magmaGlow: 1.05,
    defaultRadiusKm: 2,
  },
  3: {
    statusLevel: 3,
    statusLabel: 'Siaga',
    themeColor: '#B54708',
    themeHex: 0xb54708,
    badgeClass: 'bg-orange-50 text-[#B54708] border-orange-300',
    dotClass: 'bg-[#B54708]',
    magmaGlow: 1.9,
    defaultRadiusKm: 5,
  },
  4: {
    statusLevel: 4,
    statusLabel: 'Awas',
    themeColor: '#B42318',
    themeHex: 0xb42318,
    badgeClass: 'bg-red-50 text-[#B42318] border-red-300',
    dotClass: 'bg-[#B42318]',
    magmaGlow: 2.6,
    defaultRadiusKm: 8,
  },
}

// Urutan penting: frasa 2 kata (barat laut, dll.) harus diperiksa sebelum 1 kata
const COMPASS_RULES = [
  { regex: /barat\s+laut/i, label: 'Barat Laut', angle: -Math.PI * 0.75 },
  { regex: /timur\s+laut/i, label: 'Timur Laut', angle: -Math.PI * 0.25 },
  { regex: /barat\s+daya/i, label: 'Barat Daya', angle: Math.PI * 0.75 },
  { regex: /tenggara/i, label: 'Tenggara', angle: Math.PI * 0.25 },
  { regex: /utara/i, label: 'Utara', angle: -Math.PI * 0.5 },
  { regex: /selatan/i, label: 'Selatan', angle: Math.PI * 0.5 },
  { regex: /timur/i, label: 'Timur', angle: 0 },
  { regex: /barat/i, label: 'Barat', angle: Math.PI },
]

/**
 * Daftar frasa kunci laporan PVMBG yang dipetakan 1:1 ke ID nyata di `glossaryTerms.json`.
 */
export const GLOSSARY_TERM_MATCHERS = [
  { regex: /awan\s+panas\s+guguran/gi, id: 'awan-panas-guguran' },
  { regex: /awan\s+panas/gi, id: 'awan-panas' },
  { regex: /gempa\s+vulkanik\s+dalam/gi, id: 'gempa-vulkanik-dalam' },
  { regex: /gempa\s+vulkanik\s+dangkal/gi, id: 'gempa-vulkanik-dangkal' },
  { regex: /gempa\s+letusan(?:\/erupsi)?/gi, id: 'gempa-letusan' },
  { regex: /tremor\s+(?:menerus|non-harmonik|harmonik)|gempa\s+tremor|tremor/gi, id: 'gempa-tremor' },
  { regex: /lahar\s+hujan|aliran\s+lahar|banjir\s+lahar|lahar/gi, id: 'lahar-hujan' },
  { regex: /hujan\s+abu/gi, id: 'hujan-abu' },
  { regex: /lontaran\s+batu(?:\s*\(?pijar\)?)?|batu\s+pijar/gi, id: 'lontaran-batu' },
  { regex: /danau\s+kawah/gi, id: 'danau-kawah' },
  { regex: /fumarola/gi, id: 'fumarola' },
  { regex: /krb\s+iii/gi, id: 'krb-gunung-api-iii' },
  { regex: /krb\s+ii/gi, id: 'krb-gunung-api-ii' },
  { regex: /krb\s+i\b/gi, id: 'krb-gunung-api-i' },
  { regex: /level\s+iv\s*\(awas\)/gi, id: 'tingkat-aktivitas-awas' },
  { regex: /level\s+iii\s*\(siaga\)/gi, id: 'tingkat-aktivitas-siaga' },
  { regex: /level\s+ii\s*\(waspada\)/gi, id: 'tingkat-aktivitas-waspada' },
  { regex: /level\s+i\s*\(normal\)/gi, id: 'tingkat-aktivitas-normal' },
]

function detectStatusLevel(statusVal) {
  if (typeof statusVal === 'number' && statusVal >= 1 && statusVal <= 4) {
    return Math.round(statusVal)
  }
  const num = Number(statusVal)
  if (Number.isFinite(num) && num >= 1 && num <= 4) return Math.round(num)

  const s = String(statusVal || '').toLowerCase()
  if (s.includes('level iv') || s.includes('awas')) return 4
  if (s.includes('level iii') || s.includes('siaga')) return 3
  if (s.includes('level ii') || s.includes('waspada')) return 2
  return 1
}

function extractLocationLabel(gunung = {}) {
  if (gunung.provinsi) return String(gunung.provinsi)
  const desc = String(gunung.deskripsi || '')
  const match = desc.match(/Terletak di\s+(?:Kab\/Kota\s+)?([^]+?)\s+dengan posisi/i)
  return match ? match[1].trim() : 'Indonesia'
}

function formatReportPeriod(noticeNumber = '') {
  const s = String(noticeNumber || '').trim()
  const timePart = s.length >= 12 ? s.slice(8, 12) : ''
  if (timePart === '0600') return 'Periode 00:00–06:00'
  if (timePart === '1200') return 'Periode 06:00–12:00'
  if (timePart === '1800') return 'Periode 12:00–18:00'
  if (timePart === '2400') return 'Periode 24 Jam'
  return 'Laporan Berkala PVMBG'
}

function parsePlumeMetrics(visualText = '', statusLevel = 1) {
  const text = String(visualText || '')
  const lower = text.toLowerCase()

  if (lower.includes('asap kawah nihil') || lower.includes('tidak teramati')) {
    return {
      plumeHeight: statusLevel >= 3 ? 0.25 : 0.12,
      plumeOpacity: statusLevel >= 3 ? 0.35 : 0.16,
      ashHeightLabel: 'Nihil / Sangat Tipis',
    }
  }

  const rangeMatch = text.match(/(\d[\d.,]*)\s*(?:-|s\.?d\.?|hingga)\s*(\d[\d.,]*)\s*(?:meter|m\b)/i)
  const singleMatch =
    text.match(/tinggi\s*(?:sekitar\s*)?(\d[\d.,]*)\s*(?:meter|m\b)/i) ||
    text.match(/(\d[\d.,]*)\s*(?:meter|m\b)/i)

  const parseNum = (raw) => Number(String(raw).replace(/\./g, '').replace(',', '.')) || 0

  let maxMeters = 0
  let label = 'Tipis'

  if (rangeMatch) {
    const lo = parseNum(rangeMatch[1])
    const hi = parseNum(rangeMatch[2])
    maxMeters = Math.max(lo, hi)
    label = `${lo.toLocaleString('id-ID')}–${hi.toLocaleString('id-ID')} m`
  } else if (singleMatch) {
    maxMeters = parseNum(singleMatch[1])
    label = `±${maxMeters.toLocaleString('id-ID')} m`
  } else {
    maxMeters = statusLevel === 4 ? 1800 : statusLevel === 3 ? 500 : statusLevel === 2 ? 120 : 25
    label = statusLevel >= 3 ? 'Tebal' : 'Tipis'
  }

  const isThick = /tebal|kelabu|hitam|letusan|kolom abu/i.test(lower)
  const isMedium = /sedang/i.test(lower)

  const plumeHeight = Math.min(1.65, Math.max(0.22, 0.22 + (Math.min(maxMeters, 2500) / 2500) * 1.43))
  const plumeOpacity = isThick ? 1.0 : isMedium ? 0.72 : 0.42

  return {
    plumeHeight: Number(plumeHeight.toFixed(2)),
    plumeOpacity,
    ashHeightLabel: label,
  }
}

function parseWeatherType(klimatologiText = '') {
  const lower = String(klimatologiText || '').toLowerCase()
  if (/hujan|mendung|berawan|kabut/.test(lower)) return 'rainy'
  return 'clear'
}

function compassDegToThreeRad(deg) {
  return (((Number(deg) - 90) * Math.PI) / 180)
}

function threeRadToCompassDeg(rad) {
  return Math.round((((Number(rad) * 180) / Math.PI + 90) % 360 + 360) % 360)
}

function parseWindDirection(klimatologiText = '', officialWindDeg = null, officialWindLabel = '') {
  const cleanLabel = String(officialWindLabel || '').trim()
  if (Number.isFinite(Number(officialWindDeg)) && cleanLabel && cleanLabel.toLowerCase() !== 'variatif') {
    const deg = ((Number(officialWindDeg) % 360) + 360) % 360
    return {
      windAngleRad: compassDegToThreeRad(deg),
      windDeg: Math.round(deg),
      windDirectionLabel: cleanLabel,
    }
  }
  const text = String(klimatologiText || '')
  for (const rule of COMPASS_RULES) {
    if (rule.regex.test(text)) {
      return {
        windAngleRad: rule.angle,
        windDeg: threeRadToCompassDeg(rule.angle),
        windDirectionLabel: rule.label,
      }
    }
  }
  if (Number.isFinite(Number(officialWindDeg))) {
    const deg = ((Number(officialWindDeg) % 360) + 360) % 360
    return {
      windAngleRad: compassDegToThreeRad(deg),
      windDeg: Math.round(deg),
      windDirectionLabel: cleanLabel || 'Variatif',
    }
  }
  return { windAngleRad: 0, windDeg: 90, windDirectionLabel: cleanLabel || 'Variatif' }
}

function parseDangerRadiusKm(rekomendasiText = '') {
  const text = String(rekomendasiText || '')
  // Prioritaskan pola eksplisit "radius X km/m" atau "jarak X km"
  const radiusRegex = /\b(?:radius|jarak)\s+(?:bahaya\s+)?(?:minimal\s+)?(?:sekitar\s+)?(\d+(?:[.,]\d+)?)\s*(km|kilometer|meter|m)\b/gi
  let bestKm = 0
  let match = radiusRegex.exec(text)

  while (match !== null) {
    const val = Number(match[1].replace(',', '.'))
    const unit = match[2].toLowerCase()
    if (Number.isFinite(val) && val > 0) {
      const km = unit.startsWith('km') || unit === 'kilometer' ? val : val / 1000
      if (km <= 50 && km > bestKm) bestKm = km
    }
    match = radiusRegex.exec(text)
  }

  return bestKm > 0 ? Number(bestKm.toFixed(2)) : null
}

function detectGlossaryIds(combinedText = '') {
  const found = new Set()
  for (const matcher of GLOSSARY_TERM_MATCHERS) {
    matcher.regex.lastIndex = 0
    if (matcher.regex.test(combinedText)) found.add(matcher.id)
  }
  return Array.from(found)
}

function splitRecommendations(rawText = '') {
  return String(rawText || '')
    .split(/\n+|\s*(?=\d+\.\s)/)
    .map((line) => line.replace(/^\d+\.\s*/, '').trim())
    .filter(Boolean)
}

/**
 * Meringkas baris `gempa.deskripsi` PVMBG menjadi pasangan jumlah & jenis gempa
 * (mis. "22× Letusan/Erupsi, 2× Hembusan") tanpa mengubah data mentahnya.
 */
function parseSeismicSummary(gempaLines = []) {
  const entries = []
  let totalCount = 0

  for (const rawLine of gempaLines) {
    const line = String(rawLine || '').trim()
    if (!line) continue
    // Pola resmi MAGMA VAR: "22 kali gempa Letusan/Erupsi dengan amplitudo ..." atau "1 kali Tremor Menerus..."
    const m = line.match(/^(\d+)\s*kali\s+(?:gempa\s+)?([^,.;]+?)(?:\s+dengan\b|\s+amplitudo\b|\s+terekam\b|$)/i)
    if (m) {
      const count = Number(m[1]) || 0
      const type = String(m[2] || '').trim()
      if (count > 0 && type) {
        totalCount += count
        entries.push({ count, type })
        continue
      }
    }
    if (/tremor\s+menerus/i.test(line)) {
      entries.push({ count: null, type: 'Tremor Menerus' })
    }
  }

  const summaryText = entries.length
    ? entries
        .slice(0, 4)
        .map((e) => (e.count ? `${e.count}× ${e.type}` : e.type))
        .join(', ') + (entries.length > 4 ? ` (+${entries.length - 4} jenis lainnya)` : '')
    : ''

  return { entries, totalCount, summaryText }
}

/**
 * Membedah objek laporan VAR PVMBG/MAGMA menjadi parameter konfigurasi visualisasi 3D.
 * Mendukung skema resmi `/api/v2/volcano/var` (`code`, numeric `status`, `elevation`,
 * `noticenumber`, `tanggal`, `visual.lainnya`, array `gempa.deskripsi`).
 *
 * @param {object | null | undefined} varReport
 * @returns {object}
 */
export function mapVarReportTo3DState(varReport) {
  const gunung = varReport?.gunung_api || {}
  const laporan = varReport?.laporan_terakhir || {}

  const visualText = String(laporan?.visual?.deskripsi || '')
  const visualExtra = String(laporan?.visual?.lainnya || '')
  const klimatoText = String(laporan?.klimatologi?.deskripsi || '')
  const rawGempa = laporan?.gempa?.deskripsi
  const gempaLines = Array.isArray(rawGempa)
    ? rawGempa.map((l) => String(l || '').trim()).filter(Boolean)
    : rawGempa
      ? [String(rawGempa).trim()]
      : []
  const gempaText = gempaLines.join(' ')
  const rekomendasiText = String(laporan?.rekomendasi || '')

  const statusLevel = detectStatusLevel(gunung.status)
  const meta = STATUS_META[statusLevel] || STATUS_META[1]
  const plume = parsePlumeMetrics(visualText, statusLevel)
  const wind = parseWindDirection(
    klimatoText,
    varReport?.officialWindDeg,
    varReport?.officialWindLabel,
  )
  const weatherType = parseWeatherType(klimatoText)
  const explicitRadiusFromInfo =
    Number.isFinite(Number(varReport?.officialRadiusKm)) && Number(varReport?.officialRadiusKm) > 0
      ? Number(varReport.officialRadiusKm)
      : null
  const officialRadiusKm = explicitRadiusFromInfo ?? parseDangerRadiusKm(rekomendasiText)
  const hasExplicitRadius = officialRadiusKm !== null && officialRadiusKm > 0
  const dangerRadiusKm = hasExplicitRadius ? officialRadiusKm : meta.defaultRadiusKm
  const dangerRadiusLabel = hasExplicitRadius
    ? `Radius resmi ${officialRadiusKm} km`
    : 'Sesuai rekomendasi PVMBG'
  const dangerRadiusShortLabel = hasExplicitRadius
    ? `${officialRadiusKm} km`
    : 'Sesuai PVMBG'

  const pyroSource = `${visualText} ${visualExtra} ${rekomendasiText}`.toLowerCase()
  const pyroclasticFlow =
    statusLevel >= 4 || /awan panas|guguran lava/i.test(pyroSource)

  const laharFlow =
    /hujan/i.test(klimatoText) || /lahar/i.test(rekomendasiText)

  const seismicPulse =
    /letusan|erupsi|vulkanik dalam|vulkanik dangkal|tremor/i.test(gempaText)
  const seismicSummary = parseSeismicSummary(gempaLines)
  const hasVona = Boolean(varReport?.hasVona)
  const vonaCode = String(varReport?.vonaCode || '').trim().toUpperCase()
  const vonaStatusLabel = hasVona
    ? vonaCode
      ? `VONA ${vonaCode}`
      : 'VONA Aktif'
    : '—'

  const combinedText = `${visualText} ${visualExtra} ${klimatoText} ${gempaText} ${rekomendasiText}`
  const romanLevel = ['', 'I', 'II', 'III', 'IV'][statusLevel] || 'I'

  return {
    code: String(gunung.code || gunung.kode || 'SIM').toUpperCase(),
    name: String(gunung.nama || 'Gunung Api'),
    elevationMeters: Math.round(Number(gunung.elevation ?? gunung.ketinggian ?? 0)),
    location: extractLocationLabel(gunung),
    regency: String(gunung.kabupaten || '').trim(),
    noticeNumber: String(laporan.noticenumber || laporan.nomor_notice || '').trim(),
    reportDate: String(laporan.tanggal || laporan.tanggal_laporan || '-'),
    reportPeriod: formatReportPeriod(laporan.noticenumber || laporan.nomor_notice),
    author: String(laporan.dibuat_oleh || 'PVMBG'),
    statusRaw: `Level ${romanLevel} (${meta.statusLabel})`,
    statusLevel: meta.statusLevel,
    statusLabel: meta.statusLabel,
    romanLevel,
    themeColor: meta.themeColor,
    themeHex: meta.themeHex,
    badgeClass: meta.badgeClass,
    dotClass: meta.dotClass,

    // Parameter visual 3D utama
    magmaGlow: meta.magmaGlow,
    plumeHeight: plume.plumeHeight,
    plumeOpacity: plume.plumeOpacity,
    ashHeightLabel: plume.ashHeightLabel,
    windAngleRad: wind.windAngleRad,
    windDeg: wind.windDeg,
    windDirectionLabel: wind.windDirectionLabel,
    weatherType,
    weatherShort: String(varReport?.weatherShort || '').trim(),
    tempShort: String(varReport?.tempShort || '').trim(),
    hasVona,
    vonaCode,
    vonaStatusLabel,
    seismicSummaryEntries: seismicSummary.entries,
    seismicSummaryText: seismicSummary.summaryText,
    totalSeismicCount: seismicSummary.totalCount,
    officialRadiusKm,
    hasExplicitRadius,
    dangerRadiusKm,
    dangerRadiusLabel,
    dangerRadiusShortLabel,
    activePhenomena: {
      pyroclasticFlow,
      laharFlow,
      seismicPulse,
    },

    // Alias kompatibel untuk `buildGeologyDiorama.applySimulationState()`
    magmaGlowIntensity: meta.magmaGlow,
    ashColumnHeight: plume.plumeHeight,
    ashDensity: plume.plumeOpacity,
    windDirectionAngle: wind.windAngleRad,
    activeHazards: {
      hasPyroclasticFlow: pyroclasticFlow,
      hasLaharRisk: laharFlow,
      hasSeismicTremor: seismicPulse,
    },

    // Teks laporan resmi PVMBG utuh & daftar istilah glosarium terdeteksi
    visualText,
    visualExtra: visualExtra && visualExtra.toLowerCase() !== 'nihil' ? visualExtra : '',
    photoUrl: String(laporan?.visual?.foto || varReport?.share?.photo || '').trim(),
    klimatoText,
    gempaLines,
    gempaText,
    rekomendasiRaw: rekomendasiText,
    recommendationsList: splitRecommendations(rekomendasiText),
    highlightedGlossaryIds: detectGlossaryIds(combinedText),
  }
}

/**
 * Mengonversi objek gunung dari `useInformationStore.volcanoes` ke format `varReport`
 * yang langsung dipahami oleh `mapVarReportTo3DState` (0 request API ulang).
 *
 * @param {object | null | undefined} volcano
 * @returns {object | null}
 */
export function informationVolcanoToVarReport(volcano) {
  if (!volcano || !volcano.ga_code) return null
  const laporan = volcano.laporan_terakhir || {}
  const rawRec = Array.isArray(laporan.rekomendasi)
    ? laporan.rekomendasi.join('\n')
    : String(laporan.rekomendasi || '')

  return {
    gunung_api: {
      code: String(volcano.ga_code).toUpperCase(),
      nama: String(volcano.ga_nama_gapi || volcano.ga_code),
      provinsi: String(volcano.ga_prov_gapi || ''),
      kabupaten: String(volcano.ga_kab_gapi || ''),
      elevation: Number(volcano.ga_elev_gapi) || 0,
      status: Number(volcano.ga_status) || 1,
    },
    laporan_terakhir: {
      noticenumber: String(laporan.noticenumber || ''),
      tanggal: String(laporan.tanggal || volcano.since || ''),
      dibuat_oleh: String(laporan.dibuat_oleh || 'PVMBG'),
      visual: {
        deskripsi: String(laporan.visual?.deskripsi || ''),
        lainnya: String(laporan.visual?.lainnya || ''),
        foto: String(laporan.visual?.foto || ''),
      },
      klimatologi: {
        deskripsi: String(laporan.klimatologi?.deskripsi || ''),
      },
      gempa: {
        deskripsi: Array.isArray(laporan.gempa?.deskripsi)
          ? laporan.gempa.deskripsi
          : laporan.gempa?.deskripsi
            ? [String(laporan.gempa.deskripsi)]
            : [],
      },
      rekomendasi: rawRec,
    },
    officialRadiusKm:
      Number.isFinite(Number(volcano.radiusKm)) && Number(volcano.radiusKm) > 0
        ? Number(volcano.radiusKm)
        : null,
    officialWindDeg: Number.isFinite(Number(volcano.windDeg)) ? Number(volcano.windDeg) : null,
    officialWindLabel: String(volcano.windDirLabel || ''),
    weatherShort: String(volcano.weatherShort || ''),
    tempShort: String(volcano.tempShort || ''),
    hasVona: Boolean(volcano.has_vona),
    vonaCode: String(volcano.vonaCode || ''),
  }
}

/**
 * Menerapkan preset visual 3D eksplorasi manual (Level I–IV) pada diorama
 * TANPA mengubah metadata atau teks resmi PVMBG gunung aktif.
 *
 * @param {object} baseState
 * @param {1 | 2 | 3 | 4 | null} manualLevel
 * @returns {object}
 */
export function applyManualLevelPreset(baseState, manualLevel) {
  if (!baseState || !manualLevel || manualLevel === baseState.statusLevel) {
    return baseState
  }
  const lvl = Math.min(4, Math.max(1, Number(manualLevel) || 1))
  const meta = STATUS_META[lvl] || STATUS_META[1]
  const presetVisual = {
    1: { plumeHeight: 0.24, plumeOpacity: 0.28, pyro: false, seismic: false },
    2: { plumeHeight: 0.58, plumeOpacity: 0.58, pyro: false, seismic: true },
    3: { plumeHeight: 1.05, plumeOpacity: 0.85, pyro: true, seismic: true },
    4: { plumeHeight: 1.55, plumeOpacity: 1.0, pyro: true, seismic: true },
  }[lvl]

  return {
    ...baseState,
    statusLevel: lvl,
    themeColor: meta.themeColor,
    themeHex: meta.themeHex,
    magmaGlow: meta.magmaGlow,
    magmaGlowIntensity: meta.magmaGlow,
    plumeHeight: presetVisual.plumeHeight,
    ashColumnHeight: presetVisual.plumeHeight,
    plumeOpacity: presetVisual.plumeOpacity,
    ashDensity: presetVisual.plumeOpacity,
    activePhenomena: {
      ...baseState.activePhenomena,
      pyroclasticFlow: presetVisual.pyro,
      seismicPulse: presetVisual.seismic,
    },
    activeHazards: {
      ...baseState.activeHazards,
      hasPyroclasticFlow: presetVisual.pyro,
      hasSeismicTremor: presetVisual.seismic,
    },
  }
}

/** Alias kompatibilitas dengan pemanggil lama */
export const parseVarToSimulationState = mapVarReportTo3DState
