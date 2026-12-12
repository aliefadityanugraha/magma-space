/**
 * Adapter & normalizer untuk MAGMA OPEN API v2 (Postman Collection).
 * Menggabungkan /api/v2/volcano/list + /api/v2/volcano/var serta menormalisasi
 * VEN, VONA, Press Release, Gempa/Tsunami, Gerakan Tanah, Statistik, dan My Location.
 */

const LEVEL_NAMES = {
  4: 'Level IV (Awas)',
  3: 'Level III (Siaga)',
  2: 'Level II (Waspada)',
  1: 'Level I (Normal)',
}

const WIND_DIR_DEGREES = [
  ['timur laut', 45],
  ['barat laut', 315],
  ['tenggara', 135],
  ['barat daya', 225],
  ['utara', 0],
  ['timur', 90],
  ['selatan', 180],
  ['barat', 270],
]

function toText(value, fallback = '') {
  if (value === undefined || value === null) return fallback
  return String(value).trim() || fallback
}

function toNumber(value) {
  if (value === undefined || value === null || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

/**
 * Mendekode entitas HTML umum (seperti `&deg;`, `&amp;`, `&nbsp;`) dari teks laporan PVMBG.
 *
 * @param {string} text - Teks mentah dari API.
 * @returns {string} Teks yang sudah didekode.
 */
export function decodeHtmlEntities(text) {
  const str = toText(text)
  if (!str) return ''
  return str
    .replace(/&deg;/gi, '°')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
}

/**
 * Mengekstrak angka radius resmi (km) dari teks `rekomendasi` PVMBG untuk visualisasi peta,
 * TANPA mengubah atau memotong teks `rekomendasi` asli.
 *
 * @param {string | Array<string>} recommendation - Teks rekomendasi asli PVMBG.
 * @returns {number | null} Radius (km) terbesar/utama atau `null` jika tidak ditemukan.
 */
export function extractRadiusKmFromRecommendation(recommendation) {
  const rawText = Array.isArray(recommendation) ? recommendation.join(' ') : toText(recommendation)
  if (!rawText) return null

  const regex = /\b(?:radius|jarak)\s+(?:bahaya\s+)?(?:minimal\s+)?(?:sekitar\s+)?(\d+(?:[.,]\d+)?)\s*km\b/gi
  const matches = []
  let m
  while ((m = regex.exec(rawText)) !== null) {
    const val = Number(m[1].replace(',', '.'))
    if (Number.isFinite(val) && val > 0 && val <= 50) {
      matches.push(val)
    }
  }
  if (matches.length > 0) return matches[0]

  const fallbackRegex = /\bsejauh\s+(\d+(?:[.,]\d+)?)\s*km\b/gi
  const fbMatch = fallbackRegex.exec(rawText)
  if (fbMatch) {
    const val = Number(fbMatch[1].replace(',', '.'))
    if (Number.isFinite(val) && val > 0 && val <= 50) return val
  }
  return null
}

function inferWindFromKlimatologi(klimText) {
  const lower = toText(klimText).toLowerCase()
  for (const [label, deg] of WIND_DIR_DEGREES) {
    if (lower.includes(label)) {
      return {
        windDirLabel: label.replace(/\b\w/g, (c) => c.toUpperCase()),
        windDeg: deg,
      }
    }
  }
  return { windDirLabel: null, windDeg: null }
}

export function extractCollection(raw) {
  if (Array.isArray(raw)) return raw
  if (Array.isArray(raw?.data)) return raw.data
  if (Array.isArray(raw?.items)) return raw.items
  if (Array.isArray(raw?.results)) return raw.results
  return []
}

export function extractObject(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  if (raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)) {
    return raw.data
  }
  return raw
}

export function normalizeLevel(rawLevel) {
  const text = toText(rawLevel).toLowerCase()
  if (text === '4' || text.includes('awas') || text.includes('level iv')) return 'Awas'
  if (text === '3' || text.includes('siaga') || text.includes('level iii')) return 'Siaga'
  if (text === '2' || text.includes('waspada') || text.includes('level ii')) return 'Waspada'
  return 'Normal'
}

export function normalizeStatusNumber(rawStatus) {
  const num = Number(rawStatus)
  if (num >= 1 && num <= 4) return num
  const label = normalizeLevel(rawStatus)
  if (label === 'Awas') return 4
  if (label === 'Siaga') return 3
  if (label === 'Waspada') return 2
  return 1
}

/**
 * Menggabungkan data `/api/v2/volcano/list` dan `/api/v2/volcano/var`
 * berdasarkan `ga_code === gunung_api.code` ke skema siap pakai komponen `information/`.
 */
export function mergeVolcanoListAndVar(listRaw, varRaw, fallbackVolcanoes = []) {
  const listArr = extractCollection(listRaw)
  const varArr = extractCollection(varRaw)

  const varByCode = new Map()
  for (const entry of varArr) {
    const code = toText(entry?.gunung_api?.code || entry?.ga_code).toUpperCase()
    if (code) varByCode.set(code, entry)
  }

  const fbByCode = new Map()
  for (const fb of fallbackVolcanoes) {
    const code = toText(fb.ga_code).toUpperCase()
    if (code) fbByCode.set(code, fb)
  }

  return listArr
    .map((item) => {
      const code = toText(item.ga_code || item.code).toUpperCase()
      if (!code) return null

      const varEntry = varByCode.get(code)
      const fb = fbByCode.get(code) || {}
      const statusNum = normalizeStatusNumber(
        item.ga_status ?? varEntry?.gunung_api?.status ?? fb.ga_status ?? 1,
      )

      const laporanRaw = varEntry?.laporan_terakhir
      const decodedKlim = decodeHtmlEntities(
        laporanRaw?.klimatologi?.deskripsi ?? fb.laporan_terakhir?.klimatologi?.deskripsi ?? '',
      )
      const rekomendasiAsli =
        laporanRaw?.rekomendasi ?? fb.laporan_terakhir?.rekomendasi ?? ''

      const extractedRadius = extractRadiusKmFromRecommendation(rekomendasiAsli)
      const windInfo = inferWindFromKlimatologi(decodedKlim)

      const laporan_terakhir = laporanRaw
        ? {
            noticenumber: toText(laporanRaw.noticenumber),
            tanggal: toText(laporanRaw.tanggal),
            dibuat_oleh: toText(laporanRaw.dibuat_oleh),
            visual: {
              deskripsi: decodeHtmlEntities(laporanRaw.visual?.deskripsi || ''),
              lainnya: decodeHtmlEntities(laporanRaw.visual?.lainnya || 'NIHIL'),
              foto: laporanRaw.visual?.foto || null,
            },
            klimatologi: {
              deskripsi: decodedKlim,
            },
            gempa: {
              deskripsi: Array.isArray(laporanRaw.gempa?.deskripsi)
                ? laporanRaw.gempa.deskripsi.map((g) => decodeHtmlEntities(g))
                : [],
            },
            // Teks rekomendasi resmi PVMBG dipertahankan utuh tanpa pemotongan/modifikasi
            rekomendasi: rekomendasiAsli,
          }
        : fb.laporan_terakhir || null

      return {
        ...fb,
        ga_code: code,
        ga_nama_gapi: toText(item.ga_nama_gapi || varEntry?.gunung_api?.nama || fb.ga_nama_gapi, code),
        ga_kab_gapi: toText(item.ga_kab_gapi || fb.ga_kab_gapi),
        ga_prov_gapi: toText(item.ga_prov_gapi || fb.ga_prov_gapi),
        ga_elev_gapi: toNumber(item.ga_elev_gapi ?? varEntry?.gunung_api?.elevation ?? fb.ga_elev_gapi),
        ga_lat_gapi: toNumber(
          item.ga_lat_gapi ?? varEntry?.gunung_api?.koordinat?.latitude ?? fb.ga_lat_gapi,
        ),
        ga_lon_gapi: toNumber(
          item.ga_lon_gapi ?? varEntry?.gunung_api?.koordinat?.longitude ?? fb.ga_lon_gapi,
        ),
        ga_status: statusNum,
        levelName: LEVEL_NAMES[statusNum] || 'Level I (Normal)',
        since: toText(item.since?.date || item.since || fb.since),
        has_vona: Boolean(item.has_vona ?? fb.has_vona ?? false),
        radiusKm: extractedRadius ?? fb.radiusKm ?? (statusNum >= 3 ? 3 : statusNum === 2 ? 2 : 1),
        windDirLabel: windInfo.windDirLabel || fb.windDirLabel || 'Variatif',
        windDeg: windInfo.windDeg ?? fb.windDeg ?? 180,
        laporan_terakhir,
      }
    })
    .filter((v) => v && v.ga_lat_gapi !== null && v.ga_lon_gapi !== null)
}

export function adaptVolcanoItem(raw) {
  const item = extractObject(raw)
  if (!item) return null

  return {
    id: toText(item.ga_code ?? item.id ?? item.code ?? item.slug),
    ga_code: toText(item.ga_code ?? item.code).toUpperCase(),
    name: toText(item.ga_nama_gapi ?? item.name ?? item.volcano_name ?? item.nama, 'Gunung Api'),
    region: toText(item.ga_prov_gapi ?? item.region ?? item.province ?? item.wilayah),
    kabupaten: toText(item.ga_kab_gapi),
    elevation: toNumber(item.ga_elev_gapi ?? item.elevation),
    level: normalizeLevel(item.ga_status ?? item.level ?? item.status ?? item.activity_level),
    statusNumber: normalizeStatusNumber(item.ga_status ?? item.level ?? item.status),
    hasVona: Boolean(item.has_vona ?? false),
    since: toText(item.since?.date ?? item.since),
    latitude: toNumber(item.ga_lat_gapi ?? item.latitude ?? item.lat),
    longitude: toNumber(item.ga_lon_gapi ?? item.longitude ?? item.lng ?? item.lon),
    updatedAt: toText(item.since?.date ?? item.updated_at ?? item.updatedAt ?? item.timestamp),
  }
}

export function adaptVolcanoList(raw) {
  return extractCollection(raw).map(adaptVolcanoItem).filter(Boolean)
}

export function adaptVenItem(raw) {
  const item = extractObject(raw)
  if (!item) return null
  return {
    id: `ven-${toText(item.id)}`,
    type: 'eruption',
    title: `Letusan ${toText(item.nama_gunung_api, item.code_ga)}`,
    volcanoCode: toText(item.code_ga).toUpperCase(),
    volcanoName: toText(item.nama_gunung_api),
    level: normalizeLevel(item.tingkat_aktivitas),
    lat: toNumber(item.latitude),
    lng: toNumber(item.longitude),
    date: `${toText(item.local_date)} ${toText(item.local_time)} ${toText(item.time_zone)}`.trim(),
    isoDatetime: toText(item.iso_datetime),
    summary: decodeHtmlEntities(item.deskripsi?.visual || item.deskripsi?.instrumental || ''),
  }
}

export function adaptVenList(raw) {
  return extractCollection(raw).map(adaptVenItem).filter(Boolean)
}

export function adaptVonaItem(raw) {
  const item = extractObject(raw)
  if (!item) return null
  return {
    id: toText(item.uuid || item.noticenumber),
    type: 'vona',
    noticeNumber: toText(item.noticenumber),
    volcanoCode: toText(item.code_id).toUpperCase(),
    volcanoName: toText(item.volcano),
    colorCode: toText(item.cu_code, 'GREEN').toUpperCase(),
    prevColorCode: toText(item.prev_code).toUpperCase(),
    issued: toText(item.issued || item.issued_utc),
    vchSummit: toNumber(item.vch_summit),
    vchAsl: toNumber(item.vch_asl),
    description: decodeHtmlEntities(item.description),
  }
}

export function adaptVonaList(raw) {
  return extractCollection(raw).map(adaptVonaItem).filter(Boolean)
}

export function adaptPressReleaseItem(raw) {
  const item = extractObject(raw)
  if (!item) return null
  return {
    id: `pr-${toText(item.id)}`,
    type: 'press',
    title: decodeHtmlEntities(item.title),
    letterNumber: toText(item.letter_number),
    date: toText(item.date),
    author: toText(item.author),
    volcanoCode: toText(item.volcano?.code).toUpperCase(),
    volcanoName: toText(item.volcano?.name),
    thumbnail: toText(item.thumbnail),
    detailUrl: toText(item.detail_url),
  }
}

export function adaptPressReleaseList(raw) {
  return extractCollection(raw).map(adaptPressReleaseItem).filter(Boolean)
}

export function adaptEarthquakeItem(raw) {
  const item = extractObject(raw)
  if (!item) return null

  const mag = toNumber(item.magnitude ?? item.mag)
  const intensity = toText(item.intensitas)
  const region = toText(item.lokasi ?? item.kota_terdekat ?? item.region ?? item.wilayah)

  return {
    id: `eq-${toText(item.id ?? item.event_id)}`,
    type: 'quake',
    title: toText(item.judul ?? item.title ?? region, 'Gempa Bumi'),
    region,
    magnitude: mag,
    depthKm: toNumber(item.kedalaman ?? item.depth_km ?? item.depth),
    intensity,
    tsunamiPotential: Boolean(item.berpotensi_tsunami ?? item.tsunami_potential ?? item.tsunamiPotential ?? false),
    level: normalizeLevel(item.level ?? item.status),
    summary: decodeHtmlEntities(item.deskripsi ?? item.summary ?? item.description ?? item.potensi),
    recommendation: decodeHtmlEntities(item.rekomendasi),
    lat: toNumber(item.latitude ?? item.lat),
    lng: toNumber(item.longitude ?? item.lng ?? item.lon),
    latitude: toNumber(item.latitude ?? item.lat),
    longitude: toNumber(item.longitude ?? item.lng ?? item.lon),
    date: toText(item.local_datetime ? `${item.local_datetime} ${item.time_zone || ''}`.trim() : item.occurred_at),
    occurredAt: toText(item.local_datetime ?? item.occurred_at ?? item.occurredAt ?? item.datetime),
  }
}

export function adaptEarthquakeList(raw) {
  return extractCollection(raw).map(adaptEarthquakeItem).filter(Boolean)
}

export function adaptLandslideItem(raw) {
  const item = extractObject(raw)
  if (!item) return null

  const regionParts = [item.kelurahan, item.kecamatan, item.kabupaten_kota, item.provinsi]
    .map((p) => toText(p))
    .filter(Boolean)

  return {
    id: `ls-${toText(item.id ?? item.report_id)}`,
    type: 'landslide',
    title: toText(item.judul ?? item.title ?? item.location ?? item.lokasi, 'Gerakan Tanah'),
    region: regionParts.join(', ') || toText(item.region ?? item.province ?? item.wilayah),
    vulnerability: toText(item.kerentanan),
    level: normalizeLevel(item.kerentanan ?? item.level ?? item.risk_level ?? item.status),
    summary: decodeHtmlEntities(item.deskripsi ?? item.summary ?? item.description ?? item.dampak),
    recommendation: decodeHtmlEntities(item.rekomendasi),
    reporter: toText(item.pelapor),
    lat: toNumber(item.latitude ?? item.lat),
    lng: toNumber(item.longitude ?? item.lng ?? item.lon),
    latitude: toNumber(item.latitude ?? item.lat),
    longitude: toNumber(item.longitude ?? item.lng ?? item.lon),
    date: toText(item.local_datetime ? `${item.local_datetime} ${item.time_zone || ''}`.trim() : item.updated_at),
    updatedAt: toText(item.local_datetime ?? item.updated_at ?? item.updatedAt ?? item.reported_at),
  }
}

export function adaptLandslideList(raw) {
  return extractCollection(raw).map(adaptLandslideItem).filter(Boolean)
}

export function adaptDashboardStatistics(raw) {
  const obj = extractObject(raw)
  if (!obj) return { var: 0, ven: 0, vona: 0 }
  return {
    var: toNumber(obj.var) ?? 0,
    ven: toNumber(obj.ven) ?? 0,
    vona: toNumber(obj.vona) ?? 0,
  }
}

export function adaptPublicMyLocation(raw) {
  const obj = extractObject(raw)
  if (!obj) return null
  return {
    provinsi: toText(obj.provinsi),
    kab_kota: toText(obj.kab_kota),
    volcano: obj.volcano || null,
    volcano_advisory: obj.volcano_advisory || null,
    ground_movement: obj.ground_movement || null,
    earthquake: obj.earthquake || null,
    tsunami: obj.tsunami || null,
  }
}

export function adaptAuthSession(raw) {
  const item = extractObject(raw)
  if (!item) return null

  return {
    token: toText(item.token),
    type: toText(item.type, 'Bearer'),
    daysRemaining: toNumber(item.days_remaining ?? item.daysRemaining),
    expiredAt: toText(item.expired_at ?? item.expiredAt),
  }
}
