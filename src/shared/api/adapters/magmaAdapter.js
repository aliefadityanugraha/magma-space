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
  return String(value).replace(/\s+/g, ' ').trim() || fallback
}

/**
 * Membersihkan nama pelapor yang terduplikasi/menempel dari API (mis. "Tri MujiyantoTri Mujiyanto").
 */
function sanitizePersonName(value) {
  const clean = toText(value)
  if (!clean) return ''
  // API MAGMA kadang memisahkan beberapa pelapor dengan '#' atau mengulang nama yang sama
  const hashParts = clean
    .split(/[#;]+/)
    .map((p) => {
      const t = p.trim()
      const dupMatch = t.match(/^(.{3,}?)\s*\1$/i)
      return dupMatch ? dupMatch[1].trim() : t
    })
    .filter(Boolean)
  if (hashParts.length > 0) {
    return [...new Set(hashParts)].join(', ')
  }
  const dupMatch = clean.match(/^(.{3,}?)\s*\1$/i)
  return dupMatch ? dupMatch[1].trim() : clean
}

/**
 * Merapikan arah mata angin gabungan pada label UI non-rekomendasi (mis. "BaratLaut" -> "Barat Laut").
 */
function formatCardinalSpacing(value) {
  const clean = toText(value)
  if (!clean) return ''
  return clean
    .replace(/\bBaratLaut\b/g, 'Barat Laut')
    .replace(/\bBaratDaya\b/g, 'Barat Daya')
    .replace(/\bTimurLaut\b/g, 'Timur Laut')
}

function toNumber(value) {
  if (value === undefined || value === null || value === '') return null
  const normalized = typeof value === 'string' ? value.trim().replace(',', '.') : value
  const num = Number(normalized)
  return Number.isFinite(num) ? num : null
}

function decimalPrecision(value) {
  if (value === undefined || value === null || value === '') return -1
  const s = String(value).trim().replace(',', '.')
  const dot = s.indexOf('.')
  return dot === -1 ? 0 : s.length - dot - 1
}

/**
 * Memilih koordinat resmi berpresisi tertinggi dari respons LIVE API MAGMA (volcano/list vs volcano/var),
 * tanpa pembulatan dan memvalidasi rentang Indonesia (lat: -12..7, lng: 94..142) agar tidak tertukar.
 */
function pickOfficialCoordPair(listLat, listLng, varLat, varLng, fbLat, fbLng) {
  const candidates = [
    { lat: listLat, lng: listLng, live: true },
    { lat: varLat, lng: varLng, live: true },
    { lat: fbLat, lng: fbLng, live: false },
  ]

  const normalizePair = (rawLat, rawLng) => {
    let lat = toNumber(rawLat)
    let lng = toNumber(rawLng)
    if (lat === null || lng === null) return null
    // Guard jika lat/lng tertukar
    if (lat > 90 && lng >= -15 && lng <= 15) {
      ;[lat, lng] = [lng, lat]
    }
    if (lat < -12 || lat > 7 || lng < 94 || lng > 142) return null
    return {
      lat,
      lng,
      precision: decimalPrecision(rawLat) + decimalPrecision(rawLng),
    }
  }

  // Prioritaskan pasangan LIVE dengan presisi desimal tertinggi (jangan pernah timpa live dengan fallback)
  let bestLive = null
  for (const c of candidates.filter((x) => x.live)) {
    const parsed = normalizePair(c.lat, c.lng)
    if (parsed && (!bestLive || parsed.precision > bestLive.precision)) {
      bestLive = parsed
    }
  }
  if (bestLive) return { lat: bestLive.lat, lng: bestLive.lng }

  const fbParsed = normalizePair(fbLat, fbLng)
  return fbParsed ? { lat: fbParsed.lat, lng: fbParsed.lng } : { lat: null, lng: null }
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

export function stripHtmlToText(html) {
  const decoded = decodeHtmlEntities(html)
  if (!decoded) return ''
  return decoded
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function calcHaversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371
  const toR = (d) => (d * Math.PI) / 180
  const dLat = toR(lat2 - lat1)
  const dLng = toR(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
}

export function enrichEarthquakesWithNearestVolcano(earthquakes = [], volcanoes = []) {
  if (!Array.isArray(earthquakes) || !earthquakes.length) return []
  const validVols = (volcanoes || []).filter(
    (v) => Number.isFinite(v?.ga_lat_gapi) && Number.isFinite(v?.ga_lon_gapi),
  )
  return earthquakes.map((eq) => {
    if (!Number.isFinite(eq.lat) || !Number.isFinite(eq.lng) || !validVols.length) {
      return { ...eq, nearestVolcano: null }
    }
    let best = null
    let bestDist = Infinity
    for (const v of validVols) {
      const d = calcHaversineKm(eq.lat, eq.lng, v.ga_lat_gapi, v.ga_lon_gapi)
      if (d < bestDist) {
        bestDist = d
        best = v
      }
    }
    return {
      ...eq,
      nearestVolcano: best
        ? {
            code: best.ga_code,
            name: best.ga_nama_gapi,
            distanceKm: Math.round(bestDist),
          }
        : null,
    }
  })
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

  const regex =
    /\b(?:radius|jarak)\s+(?:bahaya\s+)?(?:minimal\s+)?(?:sekitar\s+)?(\d+(?:[.,]\d+)?)\s*km\b/gi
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
      const rekomendasiAsli = laporanRaw?.rekomendasi ?? fb.laporan_terakhir?.rekomendasi ?? ''

      const extractedRadius = extractRadiusKmFromRecommendation(rekomendasiAsli)
      const windInfo = inferWindFromKlimatologi(decodedKlim)

      const laporan_terakhir = laporanRaw
        ? {
            noticenumber: toText(laporanRaw.noticenumber),
            tanggal: toText(laporanRaw.tanggal),
            dibuat_oleh: sanitizePersonName(laporanRaw.dibuat_oleh),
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
        : fb.laporan_terakhir || {
            noticenumber: '',
            tanggal: '',
            dibuat_oleh: '',
            visual: { deskripsi: '', lainnya: 'NIHIL', foto: null },
            klimatologi: { deskripsi: '' },
            gempa: { deskripsi: [] },
            rekomendasi: '',
          }

      const coordPair = pickOfficialCoordPair(
        item.ga_lat_gapi,
        item.ga_lon_gapi,
        varEntry?.gunung_api?.koordinat?.latitude,
        varEntry?.gunung_api?.koordinat?.longitude,
        fb.ga_lat_gapi,
        fb.ga_lon_gapi,
      )

      return {
        ...fb,
        ga_code: code,
        ga_nama_gapi: toText(
          item.ga_nama_gapi || varEntry?.gunung_api?.nama || fb.ga_nama_gapi,
          code,
        ),
        ga_kab_gapi: toText(item.ga_kab_gapi || fb.ga_kab_gapi),
        ga_prov_gapi: toText(item.ga_prov_gapi || fb.ga_prov_gapi),
        ga_elev_gapi:
          toNumber(item.ga_elev_gapi ?? varEntry?.gunung_api?.elevation ?? fb.ga_elev_gapi) ?? 0,
        ga_lat_gapi: coordPair.lat,
        ga_lon_gapi: coordPair.lng,
        ga_status: statusNum,
        levelName: LEVEL_NAMES[statusNum] || 'Level I (Normal)',
        since: toText(item.since?.date || item.since || fb.since),
        has_vona: Boolean(item.has_vona ?? fb.has_vona ?? false),
        vonaCode: toText(fb.vonaCode),
        sectorNote: toText(fb.sectorNote),
        distanceFromUser: toText(fb.distanceFromUser),
        weatherShort: toText(fb.weatherShort),
        tempShort: toText(fb.tempShort),
        fogShort: toText(fb.fogShort),
        profile: toText(fb.profile),
        regionalLesson: toText(fb.regionalLesson),
        hazards: Array.isArray(fb.hazards) ? fb.hazards : [],
        eruptionHistory: Array.isArray(fb.eruptionHistory) ? fb.eruptionHistory : [],
        hoaxAlerts: Array.isArray(fb.hoaxAlerts) ? fb.hoaxAlerts : [],
        // Ekstrak murni dari teks rekomendasi VAR; jangan mengarang angka default bila tidak disebutkan
        radiusKm: extractedRadius ?? fb.radiusKm ?? null,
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
  const dateStr =
    `${toText(item.local_date)} ${toText(item.local_time)} ${toText(item.time_zone)}`.trim()
  const summary = decodeHtmlEntities(item.deskripsi?.visual || item.deskripsi?.instrumental || '')
  return {
    id: `ven-${toText(item.id)}`,
    type: 'ven',
    badge: 'LETUSAN (VEN)',
    bg: '#FEF3F2',
    color: '#B42318',
    title: `Letusan ${toText(item.nama_gunung_api, item.code_ga)}`,
    volCode: toText(item.code_ga).toUpperCase(),
    volcanoCode: toText(item.code_ga).toUpperCase(),
    volcanoName: toText(item.nama_gunung_api),
    level: normalizeLevel(item.tingkat_aktivitas),
    lat: toNumber(item.latitude),
    lng: toNumber(item.longitude),
    date: dateStr,
    time: dateStr,
    isoDatetime: toText(item.iso_datetime),
    summary,
    detail: summary,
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

/**
 * Menormalisasi respons GET /api/v2/volcano/visual (CCTV / IRCAM / Thermal resmi PVMBG).
 */
export function adaptVolcanoVisualList(raw) {
  const list = Array.isArray(raw?.data?.data)
    ? raw.data.data
    : Array.isArray(raw?.data)
      ? raw.data
      : Array.isArray(raw)
        ? raw
        : []

  return list
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const urls = Array.isArray(item.urls)
        ? item.urls.filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u.trim()))
        : []
      if (!urls.length) return null
      const station = toText(item.station, 'Pos')
      const sensor = toText(item.sensor, 'CCTV').toUpperCase()
      return {
        id: toText(item.id, `${item.volcano_code}-${station}-${sensor}`),
        volcanoCode: toText(item.volcano_code).toUpperCase(),
        volcanoName: toText(item.volcano_name),
        station,
        sensor,
        label: `${station} · ${sensor}`,
        capturedAt: toText(item.captured_at),
        url: urls[0].trim(),
        urls,
        sourceType: 'cctv',
      }
    })
    .filter(Boolean)
}

/**
 * Menormalisasi respons GET /api/v2/volcano/var/:code untuk linimasa Rekam Jejak VAR (maks 5 entri).
 */
export function adaptVarHistoryList(raw) {
  const list = extractCollection(raw)
  return list
    .slice(0, 5)
    .map((entry) => {
      const lap = entry?.laporan_terakhir || entry
      if (!lap || typeof lap !== 'object') return null
      const notice = toText(lap.noticenumber)
      const tanggal = toText(lap.tanggal)
      const statusNum = normalizeStatusNumber(entry?.gunung_api?.status ?? lap.status ?? 1)
      let timeLabel = ''
      const digits = notice.replace(/^\D+/, '')
      if (digits.length >= 12) {
        timeLabel = `${digits.slice(8, 10)}:${digits.slice(10, 12)} WIB`
      }
      const datePretty = tanggal
        ? (() => {
            const d = new Date(tanggal)
            if (Number.isNaN(d.getTime())) return tanggal
            return d.toLocaleDateString('id-ID', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          })()
        : ''
      const visualDesc = decodeHtmlEntities(lap.visual?.deskripsi || '').trim()
      const seismicArr = Array.isArray(lap.gempa?.deskripsi) ? lap.gempa.deskripsi : []
      const seismicSummary = seismicArr.length ? `${seismicArr.length} jenis kegempaan terekam` : ''
      const note =
        visualDesc ||
        seismicSummary ||
        decodeHtmlEntities(lap.visual?.lainnya || '') ||
        'Laporan rutin pos pengamatan.'
      return {
        noticeNumber: notice,
        date: [datePretty, timeLabel].filter(Boolean).join(' · ') || tanggal || '-',
        status: `L${statusNum}`,
        levelNum: statusNum,
        note,
        photo: toText(lap.visual?.foto || entry?.share?.photo),
      }
    })
    .filter(Boolean)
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
  const depthKm = toNumber(item.kedalaman ?? item.depth_km ?? item.depth)
  const lat = toNumber(item.latitude ?? item.lat)
  const lng = toNumber(item.longitude ?? item.lng ?? item.lon)
  const intensity = toText(item.intensitas)
  const keterangan = formatCardinalSpacing(
    item.lokasi ?? item.region ?? item.wilayah ?? item.kota_terdekat,
  )
  const area = formatCardinalSpacing(
    item.kota_terdekat ?? item.lokasi ?? item.judul ?? item.region ?? 'Wilayah Indonesia',
  )

  const dateStr = toText(
    item.local_datetime
      ? `${item.local_datetime} ${item.time_zone || item.zone || 'WIB'}`.trim()
      : item.date || item.occurred_at,
  )

  const descClean = stripHtmlToText(item.deskripsi ?? item.summary ?? item.description ?? '')
  const recClean = stripHtmlToText(item.rekomendasi ?? '')
  const analysisParts = [descClean, recClean].filter(Boolean)
  const geologicalAnalysis = analysisParts.length ? analysisParts.join('\n\n') : null

  const tsunamiPotential = Boolean(
    item.berpotensi_tsunami ?? item.tsunami_potential ?? item.tsunamiPotential ?? false,
  )
  const tsunamiStatus = tsunamiPotential
    ? 'Berpotensi tsunami — ikuti arahan resmi BMKG & PVMBG.'
    : 'Tidak berpotensi tsunami.'

  const magColor =
    mag !== null && mag >= 6.0 ? '#B42318' : mag !== null && mag >= 5.0 ? '#D97706' : '#0284C7'
  const magBg =
    mag !== null && mag >= 6.0 ? '#FEF3F2' : mag !== null && mag >= 5.0 ? '#FFFBEB' : '#F0F9FF'

  return {
    id: `eq-${toText(item.id ?? item.event_id)}`,
    type: 'quake',
    badge: mag !== null ? `GEMPA M${mag}` : 'GEMPA BUMI',
    bg: magBg,
    color: magColor,
    title: toText(
      item.judul ?? item.title ?? (mag !== null ? `M ${mag} · ${area}` : area),
      'Gempa Bumi',
    ),
    area,
    lokasi: area,
    keterangan: keterangan || area,
    wilayah: keterangan || area,
    region: keterangan || area,
    magnitude: mag,
    depthKm,
    intensity,
    tsunamiPotential,
    tsunamiStatus,
    geologicalAnalysis,
    level: normalizeLevel(item.level ?? item.status),
    summary: descClean || keterangan || area,
    detail: keterangan || descClean || area,
    recommendation: recClean,
    lat,
    lng,
    latitude: lat,
    longitude: lng,
    datetime: dateStr,
    date: dateStr,
    time: dateStr,
    occurredAt: toText(item.local_datetime ?? item.date ?? item.occurred_at ?? item.datetime),
    nearestVolcano: null,
  }
}

export function adaptEarthquakeList(raw) {
  return extractCollection(raw).map(adaptEarthquakeItem).filter(Boolean)
}

function formatTitleCaseRegion(raw) {
  const s = toText(raw).replace(/\s+/g, ' ').trim()
  if (!s) return ''
  const upperWords = new Set(['DKI', 'DIY', 'NTB', 'NTT', 'II', 'III', 'IV'])
  return s
    .split(' ')
    .map((word) => {
      const clean = word.toUpperCase()
      if (clean === 'KABUPATEN') return 'Kab.'
      if (clean === 'KOTA') return 'Kota'
      if (upperWords.has(clean)) return clean
      return clean.charAt(0) + clean.slice(1).toLowerCase()
    })
    .join(' ')
}

function formatLandslideDateParts(rawDatetime, tz = 'WIB') {
  const clean = toText(rawDatetime)
  if (!clean) return { datetime: '', shortDate: '' }
  const normalized = clean.includes('T') ? clean : clean.replace(' ', 'T')
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) {
    return {
      datetime: tz && !clean.includes(tz) ? `${clean} ${tz}`.trim() : clean,
      shortDate: clean.split(' ')[0] || clean,
    }
  }
  const shortDate = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
  const hasTime = /\d{2}:\d{2}/.test(clean)
  if (!hasTime) return { datetime: shortDate, shortDate }
  const timeStr = d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return {
    datetime: `${shortDate}, ${timeStr} ${tz || 'WIB'}`.trim(),
    shortDate,
  }
}

function detectLandslideCategory(title, rawCategory) {
  const explicit = toText(rawCategory)
  if (explicit) return explicit
  const t = String(title || '').toLowerCase()
  if (/relokasi|huntap/.test(t)) return 'Pemeriksaan Lahan Relokasi'
  if (/penyelidikan|kajian/.test(t)) return 'Penyelidikan Geologi'
  if (/tanggapan|kejadian|longsor|gerakan tanah/.test(t)) return 'Tanggapan Kejadian'
  return 'Laporan Gerakan Tanah'
}

function trimCleanWords(text, maxLen = 45) {
  const s = toText(text).replace(/\s+/g, ' ').trim()
  if (s.length <= maxLen) return s
  const cut = s.slice(0, maxLen)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > 18 ? cut.slice(0, lastSpace) : cut).trim()
}

export function adaptLandslideItem(raw) {
  const item = extractObject(raw)
  if (!item) return null

  const rawId = toText(item.id ?? item.report_id)
  const title = toText(
    item.judul ?? item.title ?? item.location ?? item.lokasi,
    'Laporan Gerakan Tanah',
  )
    .replace(/\s+/g, ' ')
    .trim()

  const village = formatTitleCaseRegion(item.kelurahan)
  const district = formatTitleCaseRegion(item.kecamatan)
  const regency = formatTitleCaseRegion(item.kabupaten_kota)
  const province = formatTitleCaseRegion(item.provinsi)

  const shortLocParts = [district ? `Kec. ${district}` : '', regency].filter(Boolean)
  const shortLocation =
    shortLocParts.join(', ') ||
    [regency, province].filter(Boolean).join(', ') ||
    trimCleanWords(title, 45)

  const regionParts = [village, district ? `Kec. ${district}` : '', regency, province].filter(
    Boolean,
  )
  const { datetime, shortDate } = formatLandslideDateParts(
    item.local_datetime ?? item.iso_datetime ?? item.updated_at,
    toText(item.time_zone, 'WIB'),
  )

  const description = stripHtmlToText(item.deskripsi ?? item.summary ?? item.description ?? '')
  const geologicalCondition = stripHtmlToText(item.kerentanan ?? item.kondisi_geologi ?? '')
  const impact = stripHtmlToText(item.dampak ?? '')
  const recommendations = stripHtmlToText(
    Array.isArray(item.rekomendasi) ? item.rekomendasi.join('\n') : (item.rekomendasi ?? ''),
  )
  const photoUrl = toText(item.thumbnail ?? item.foto_sosialisasi ?? '')
  const photos = [
    photoUrl,
    ...(Array.isArray(item.foto_kejadian) ? item.foto_kejadian : []),
  ].filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u.trim()))

  const lat = toNumber(item.latitude ?? item.lat)
  const lng = toNumber(item.longitude ?? item.lng ?? item.lon)

  return {
    id: rawId ? `ls-${rawId}` : `ls-${lat ?? 'x'}-${lng ?? 'y'}`,
    rawId,
    type: 'landslide',
    badge: 'GERAKAN TANAH',
    bg: '#FEF3C7',
    color: '#92400E',
    title,
    shortLocation,
    village,
    district,
    regency,
    province,
    region: regionParts.join(', ') || toText(item.region ?? item.province ?? item.wilayah),
    category: detectLandslideCategory(title, item.kategori ?? item.category),
    vulnerability: geologicalCondition,
    geologicalCondition,
    impact,
    level: normalizeLevel(item.kerentanan ?? item.level ?? item.risk_level ?? item.status),
    summary: description,
    description,
    detail: description || regionParts.join(', '),
    recommendation: recommendations,
    recommendations,
    reportNumber: toText(item.nomor_surat ?? item.report_number),
    reporter: toText(item.pelapor ?? item.author),
    author: toText(item.pelapor ?? item.author),
    photoUrl: /^https?:\/\//i.test(photoUrl) ? photoUrl : '',
    photos: [...new Set(photos)],
    shareUrl: toText(item.share?.url),
    lat,
    lng,
    latitude: lat,
    longitude: lng,
    datetime,
    shortDate,
    date: datetime,
    time: datetime,
    updatedAt: toText(item.local_datetime ?? item.updated_at ?? item.updatedAt ?? item.reported_at),
  }
}

export function adaptLandslideList(raw) {
  return extractCollection(raw).map(adaptLandslideItem).filter(Boolean)
}

export function adaptLandslideDetail(raw) {
  const obj = extractObject(raw)
  if (!obj) return null
  const lap = obj.laporan && typeof obj.laporan === 'object' ? obj.laporan : obj
  const description = stripHtmlToText(lap.deskripsi ?? '')
  const recommendations = stripHtmlToText(
    Array.isArray(obj.rekomendasi)
      ? obj.rekomendasi.join('\n')
      : (obj.rekomendasi ?? lap.rekomendasi ?? ''),
  )
  const photoCandidates = [
    lap.foto_sosialisasi,
    ...(Array.isArray(lap.foto_kejadian) ? lap.foto_kejadian : []),
  ].filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u.trim()))

  return {
    rawId: toText(lap.id),
    title: toText(lap.judul).replace(/\s+/g, ' ').trim(),
    author: toText(lap.pelapor),
    updatedAtNarrative: toText(lap.updated_at),
    description,
    recommendations,
    photos: [...new Set(photoCandidates.map((u) => u.trim()))],
    shareUrl: toText(obj.share?.url),
  }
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
