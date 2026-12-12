/**
 * Mesin penerjemah laporan VAR (Volcano Activity Report) MAGMA API v2
 * menjadi parameter konfigurasi visualisasi 3D secara murni & deterministik.
 */

const STATUS_META = {
  1: {
    statusLevel: 1,
    statusLabel: 'Normal',
    themeColor: '#16a34a',
    themeHex: 0x16a34a,
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    magmaGlowIntensity: 0.4,
    defaultRadiusKm: 0.5,
  },
  2: {
    statusLevel: 2,
    statusLabel: 'Waspada',
    themeColor: '#eab308',
    themeHex: 0xeab308,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500',
    magmaGlowIntensity: 1.05,
    defaultRadiusKm: 2,
  },
  3: {
    statusLevel: 3,
    statusLabel: 'Siaga',
    themeColor: '#f97316',
    themeHex: 0xf97316,
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-300',
    dotClass: 'bg-orange-500',
    magmaGlowIntensity: 1.85,
    defaultRadiusKm: 5,
  },
  4: {
    statusLevel: 4,
    statusLabel: 'Awas',
    themeColor: '#dc2626',
    themeHex: 0xdc2626,
    badgeClass: 'bg-red-50 text-red-700 border-red-300',
    dotClass: 'bg-red-600',
    magmaGlowIntensity: 2.6,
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
 * Urutan dari frasa terpanjang ke terpendek agar pencocokan tidak terpotong.
 */
export const GLOSSARY_TERM_MATCHERS = [
  { regex: /awan\s+panas\s+guguran/gi, id: 'awan-panas-guguran' },
  { regex: /awan\s+panas/gi, id: 'awan-panas' },
  { regex: /gempa\s+vulkanik\s+dalam/gi, id: 'gempa-vulkanik-dalam' },
  { regex: /gempa\s+vulkanik\s+dangkal/gi, id: 'gempa-vulkanik-dangkal' },
  { regex: /gempa\s+letusan/gi, id: 'gempa-letusan' },
  { regex: /tremor\s+menerus|gempa\s+tremor|tremor/gi, id: 'gempa-tremor' },
  { regex: /lahar\s+hujan|aliran\s+lahar|banjir\s+lahar|lahar/gi, id: 'lahar-hujan' },
  { regex: /hujan\s+abu/gi, id: 'hujan-abu' },
  { regex: /lontaran\s+batu(?:\s+pijar)?|batu\s+pijar/gi, id: 'lontaran-batu' },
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

function detectStatusLevel(statusText = '') {
  const s = String(statusText || '').toLowerCase()
  if (s.includes('level iv') || s.includes('awas')) return 4
  if (s.includes('level iii') || s.includes('siaga')) return 3
  if (s.includes('level ii') || s.includes('waspada')) return 2
  return 1
}

function parseAshMetrics(visualText = '', statusLevel = 1) {
  const text = String(visualText || '')
  const lower = text.toLowerCase()

  if (lower.includes('asap kawah nihil') || lower.includes('tidak teramati')) {
    return {
      ashColumnHeight: statusLevel >= 3 ? 0.28 : 0.12,
      ashDensity: statusLevel >= 3 ? 0.35 : 0.18,
      ashHeightLabel: 'Nihil / Tipis',
    }
  }

  // Cari rentang atau angka meter: "500-800 meter", "1.500-2.500 meter", "50 m"
  const rangeMatch = text.match(/(\d[\d.,]*)\s*(?:-|s\.?d\.?|hingga)\s*(\d[\d.,]*)\s*(?:meter|m\b)/i)
  const singleMatch = text.match(/tinggi\s*(?:sekitar\s*)?(\d[\d.,]*)\s*(?:meter|m\b)/i) || text.match(/(\d[\d.,]*)\s*(?:meter|m\b)/i)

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

  // Normalisasi tinggi kolom abu ke rentang visual 3D (0.25 .. 1.65)
  const normalizedHeight = Math.min(1.65, Math.max(0.22, 0.22 + (Math.min(maxMeters, 2500) / 2500) * 1.43))
  const density = isThick ? 1.0 : isMedium ? 0.72 : 0.42

  return {
    ashColumnHeight: Number(normalizedHeight.toFixed(2)),
    ashDensity: density,
    ashHeightLabel: label,
  }
}

function parseWindDirection(klimatologiText = '') {
  const text = String(klimatologiText || '')
  for (const rule of COMPASS_RULES) {
    if (rule.regex.test(text)) {
      return {
        windDirectionAngle: rule.angle,
        windDirectionLabel: rule.label,
      }
    }
  }
  return {
    windDirectionAngle: 0,
    windDirectionLabel: 'Timur (Tenang)',
  }
}

function parseDangerRadiusKm(rekomendasiText = '', defaultKm = 2) {
  const text = String(rekomendasiText || '')
  const regex = /(\d+(?:[.,]\d+)?)\s*(km|kilometer|meter|m)\b/gi
  let maxKm = 0
  let match = regex.exec(text)

  while (match !== null) {
    const val = Number(match[1].replace(',', '.'))
    const unit = match[2].toLowerCase()
    if (Number.isFinite(val) && val > 0) {
      const km = unit.startsWith('km') || unit === 'kilometer' ? val : val / 1000
      // Hindari salah baca elevasi gunung (misal > 25 km)
      if (km <= 25 && km > maxKm) maxKm = km
    }
    match = regex.exec(text)
  }

  return maxKm > 0 ? Number(maxKm.toFixed(2)) : defaultKm
}

function detectGlossaryIds(combinedText = '') {
  const found = new Set()
  for (const matcher of GLOSSARY_TERM_MATCHERS) {
    matcher.regex.lastIndex = 0
    if (matcher.regex.test(combinedText)) {
      found.add(matcher.id)
    }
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
 * Mengubah satu objek laporan VAR MAGMA menjadi konfigurasi simulasi 3D.
 *
 * @param {object | null | undefined} varItem
 * @returns {object}
 */
export function parseVarToSimulationState(varItem) {
  const gunung = varItem?.gunung_api || {}
  const laporan = varItem?.laporan_terakhir || {}

  const visualText = laporan?.visual?.deskripsi || ''
  const klimatoText = laporan?.klimatologi?.deskripsi || ''
  const gempaText = laporan?.gempa?.deskripsi || ''
  const rekomendasiText = laporan?.rekomendasi || ''
  const combinedText = `${gunung.status || ''} ${visualText} ${klimatoText} ${gempaText} ${rekomendasiText}`

  const statusLevel = detectStatusLevel(gunung.status)
  const meta = STATUS_META[statusLevel] || STATUS_META[1]
  const ash = parseAshMetrics(visualText, statusLevel)
  const wind = parseWindDirection(klimatoText)
  const dangerRadiusKm = parseDangerRadiusKm(rekomendasiText, meta.defaultRadiusKm)

  const lowerCombined = combinedText.toLowerCase()
  const hasPyroclasticFlow =
    statusLevel >= 4 ||
    /awan panas|guguran lava pijar|luncuran awan panas/i.test(lowerCombined)
  const hasLaharRisk =
    statusLevel >= 3 ||
    /lahar|hujan deras|banjir lahar/i.test(lowerCombined)
  const hasSeismicTremor =
    statusLevel >= 3 ||
    /tremor menerus|gempa tremor|gempa letusan|vulkanik dalam|vulkanik dangkal/i.test(gempaText.toLowerCase())

  return {
    code: gunung.kode || 'SIM',
    name: gunung.nama || 'Gunung Api',
    elevationMeters: gunung.ketinggian || 0,
    province: gunung.provinsi || '',
    reportDate: laporan.tanggal_laporan || '',
    statusRaw: gunung.status || `Level ${statusLevel} (${meta.statusLabel})`,
    statusLevel: meta.statusLevel,
    statusLabel: meta.statusLabel,
    themeColor: meta.themeColor,
    themeHex: meta.themeHex,
    badgeClass: meta.badgeClass,
    dotClass: meta.dotClass,
    magmaGlowIntensity: meta.magmaGlowIntensity,
    ashColumnHeight: ash.ashColumnHeight,
    ashDensity: ash.ashDensity,
    ashHeightLabel: ash.ashHeightLabel,
    windDirectionAngle: wind.windDirectionAngle,
    windDirectionLabel: wind.windDirectionLabel,
    activeHazards: {
      hasPyroclasticFlow,
      hasLaharRisk,
      hasSeismicTremor,
    },
    dangerRadiusKm,
    highlightedGlossaryIds: detectGlossaryIds(combinedText),
    visualText,
    klimatoText,
    gempaText,
    recommendationsList: splitRecommendations(rekomendasiText),
  }
}

/**
 * Daftar 4 skenario uji coba instan (Level I Normal hingga Level IV Awas)
 * untuk tab "Uji Skenario Level".
 */
export const LEVEL_SCENARIO_PRESETS = [
  {
    level: 1,
    code: 'LVL1',
    shortLabel: 'Level I',
    title: 'Normal',
    summary: 'Aktivitas latar belakang stabil, asap tipis, tanpa ancaman erupsi.',
    varItem: {
      gunung_api: {
        kode: 'LVL1',
        nama: 'Skenario Level I (Normal)',
        ketinggian: 2150,
        provinsi: 'Simulasi Edukasi PVMBG',
        status: 'Level I (Normal)',
      },
      laporan_terakhir: {
        tanggal_laporan: 'Simulasi Interaktif Level I',
        visual: {
          deskripsi:
            'Gunung api terlihat jelas. Teramati asap kawah utama berwarna putih dengan intensitas tipis tinggi sekitar 20-40 meter dari puncak. Danau kawah dan aktivitas fumarola stabil.',
        },
        klimatologi: {
          deskripsi: 'Cuaca cerah hingga berawan, angin lemah ke arah timur. Suhu udara sejuk.',
        },
        gempa: {
          deskripsi: 'Terekam 1 kali gempa tektonik jauh. Tidak teramati peningkatan gempa vulkanik maupun tremor.',
        },
        rekomendasi:
          'Masyarakat dan wisatawan dapat beraktivitas normal, namun tetap diimbau tidak mendekati bibir kawah dalam radius 500 meter untuk menghindari gas vulkanik.',
      },
    },
  },
  {
    level: 2,
    code: 'LVL2',
    shortLabel: 'Level II',
    title: 'Waspada',
    summary: 'Peningkatan asap kawah & kegempaan dangkal, radius steril 2 km.',
    varItem: {
      gunung_api: {
        kode: 'LVL2',
        nama: 'Skenario Level II (Waspada)',
        ketinggian: 2650,
        provinsi: 'Simulasi Edukasi PVMBG',
        status: 'Level II (Waspada)',
      },
      laporan_terakhir: {
        tanggal_laporan: 'Simulasi Interaktif Level II',
        visual: {
          deskripsi:
            'Teramati asap kawah berwarna putih kelabu dengan intensitas sedang hingga tebal tinggi sekitar 200-350 meter di atas puncak. Potensi hujan abu tipis di sektor arah angin.',
        },
        klimatologi: {
          deskripsi: 'Cuaca berawan, angin lemah hingga sedang ke arah barat laut.',
        },
        gempa: {
          deskripsi:
            'Terekam 12 kali gempa hembusan, 6 kali gempa vulkanik dangkal, dan 3 kali gempa vulkanik dalam.',
        },
        rekomendasi:
          '1. Masyarakat dan wisatawan dilarang mendekati kawah dalam radius 2 km dari puncak aktif. 2. Gunakan masker saat terjadi hujan abu tipis.',
      },
    },
  },
  {
    level: 3,
    code: 'LVL3',
    shortLabel: 'Level III',
    title: 'Siaga',
    summary: 'Erupsi eksplosif, luncuran awan panas & ancaman lahar hujan.',
    varItem: {
      gunung_api: {
        kode: 'LVL3',
        nama: 'Skenario Level III (Siaga)',
        ketinggian: 3250,
        provinsi: 'Simulasi Edukasi PVMBG',
        status: 'Level III (Siaga)',
      },
      laporan_terakhir: {
        tanggal_laporan: 'Simulasi Interaktif Level III',
        visual: {
          deskripsi:
            'Teramati kolom abu kelabu pekat setinggi 700-1000 meter dari puncak disertai guguran lava pijar dan luncuran awan panas guguran menuruni lembah sejauh 3 km.',
        },
        klimatologi: {
          deskripsi: 'Cuaca mendung hingga hujan sedang di puncak, angin sedang ke arah tenggara.',
        },
        gempa: {
          deskripsi:
            'Terekam 35 kali gempa letusan, 28 kali gempa guguran, dan gempa tremor harmonik menerus.',
        },
        rekomendasi:
          '1. Dilarang beraktivitas di dalam radius 5 km dari puncak dan KRB III. 2. Mewaspadai potensi awan panas guguran serta banjir lahar hujan di sepanjang aliran sungai berhulu puncak.',
      },
    },
  },
  {
    level: 4,
    code: 'LVL4',
    shortLabel: 'Level IV',
    title: 'Awas',
    summary: 'Erupsi besar berlangsung: kolom abu tinggi, awan panas & evakuasi penuh.',
    varItem: {
      gunung_api: {
        kode: 'LVL4',
        nama: 'Skenario Level IV (Awas)',
        ketinggian: 3676,
        provinsi: 'Simulasi Edukasi PVMBG',
        status: 'Level IV (Awas)',
      },
      laporan_terakhir: {
        tanggal_laporan: 'Simulasi Interaktif Level IV',
        visual: {
          deskripsi:
            'Erupsi eksplosif intensif! Kolom abu vulkanik pekat mencapai tinggi 1800-2500 meter disertai lontaran batu pijar dan luncuran awan panas guguran sejauh 6 km menuruni lembah.',
        },
        klimatologi: {
          deskripsi: 'Cuaca mendung disertai hujan abu pekat, angin kencang ke arah barat daya.',
        },
        gempa: {
          deskripsi:
            'Terekam tremor menerus (overscale), 64 kali gempa letusan, serta puluhan gempa vulkanik dangkal dan gempa vulkanik dalam.',
        },
        rekomendasi:
          '1. Evakuasi menyeluruh pada radius 8 km dari pusat erupsi dan seluruh wilayah KRB III. 2. Jauhi alur sungai berhulu puncak karena ancaman langsung awan panas guguran dan lahar hujan. 3. Lindungi pernapasan dari hujan abu vulkanik tebal.',
      },
    },
  },
]
