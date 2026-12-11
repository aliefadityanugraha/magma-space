export const toRad = (d) => (d * Math.PI) / 180
export const toDeg = (r) => (r * 180) / Math.PI

export function haversineKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

export function bearingDeg(lat1, lng1, lat2, lng2) {
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2))
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1))
  return (toDeg(Math.atan2(y, x)) + 360) % 360
}

export function destPoint(lat, lng, brg, km) {
  const d = km / 6371
  const b = toRad(brg)
  const p1 = toRad(lat)
  const l1 = toRad(lng)
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b))
  const l2 =
    l1 +
    Math.atan2(
      Math.sin(b) * Math.sin(d) * Math.cos(p1),
      Math.cos(d) - Math.sin(p1) * Math.sin(p2),
    )
  return [toDeg(p2), toDeg(l2)]
}

export const ARAH = [
  'Utara',
  'Timur Laut',
  'Timur',
  'Tenggara',
  'Selatan',
  'Barat Daya',
  'Barat',
  'Barat Laut',
]
export const arahLabel = (deg) => ARAH[Math.round(deg / 45) % 8]
export const fmtNum = (x) => (x >= 100 ? String(Math.round(x)) : String(Math.round(x * 10) / 10))

export function niceStep(maxKm) {
  const raw = maxKm / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  const n = raw / p
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p
}

export function areaGeo(a, volcanoes) {
  let best = null
  volcanoes.forEach((v) => {
    const d = haversineKm(v.ga_lat_gapi, v.ga_lon_gapi, a.lat, a.lng)
    if (!best || d < best.d) best = { v, d }
  })
  const v = best.v
  const D = Math.round(best.d * 10) / 10
  const R = v.radiusKm
  return {
    v,
    D,
    R,
    brg: bearingDeg(v.ga_lat_gapi, v.ga_lon_gapi, a.lat, a.lng),
    inside: D <= R,
    margin: Math.round(Math.abs(D - R) * 10) / 10,
    far: D > R * 4.5,
  }
}

export function levelMeta(level) {
  if (level === 4) {
    return { hex: '#B42318', bg: '#FEF3F2', border: '#FECDCA', label: 'Awas', short: 'L4 · Awas' }
  }
  if (level === 3) {
    return { hex: '#B54708', bg: '#FFF4E6', border: '#FEDF89', label: 'Siaga', short: 'L3 · Siaga' }
  }
  if (level === 2) {
    return {
      hex: '#A16207',
      bg: '#FEFCE8',
      border: '#FEF08A',
      label: 'Waspada',
      short: 'L2 · Waspada',
    }
  }
  return { hex: '#067647', bg: '#ECFDF3', border: '#A6F4C5', label: 'Normal', short: 'L1 · Normal' }
}

export const LEVEL_ARTI = {
  4: 'Sedang atau segera meletus',
  3: 'Aktivitas meningkat signifikan',
  2: 'Aktivitas di atas normal',
  1: 'Aktivitas normal',
}

export function getVolcanoFocusZoom(v) {
  const r = Number(v && v.radiusKm) || 3
  if (r >= 4) return 11 // Radius 4–5 km (Semeru, Merapi, Lewotobi)
  if (r >= 2) return 12 // Radius 2–3 km (Anak Krakatau, Marapi, Ibu)
  if (r >= 0.5) return 13 // Radius 0.5–1 km (Bromo, Ijen)
  return 14 // Radius < 0.5 km (Dieng)
}

export function parseSeismicEntries(descArr) {
  return (descArr || []).map((line) => {
    const mCount = line.match(/^(\d+)\s+kali\s+(?:gempa\s+)?([^d]+?)(?:\s+dengan|$)/i)
    const count = mCount ? parseInt(mCount[1], 10) : 0
    const type = mCount ? mCount[2].trim() : line
    const mAmp = line.match(/amplitudo\s+([\d.\-–]+\s*mm)/i)
    const mDur = line.match(/lama gempa\s+([\d.\-–]+\s*detik)/i)
    return { count, type, amp: mAmp ? mAmp[1] : '—', dur: mDur ? mDur[1] : '—', raw: line }
  })
}

export function reportAge(v) {
  const n = String((v.laporan_terakhir && v.laporan_terakhir.noticenumber) || '').replace(
    /^\D+/,
    '',
  )
  if (n.length < 12) return ''
  const t = new Date(
    +n.slice(0, 4),
    +n.slice(4, 6) - 1,
    +n.slice(6, 8),
    +n.slice(8, 10),
    +n.slice(10, 12),
  )
  if (Number.isNaN(t.getTime())) return ''
  const h = Math.max(0, Math.round((Date.now() - t) / 36e5))
  return h < 24 ? 'laporan ' + h + ' jam lalu' : 'laporan ' + Math.round(h / 24) + ' hari lalu'
}

export const SEV_COL = ['#C9C6BC', '#067647', '#A16207', '#B54708']

export function sevFromText(t) {
  const s = (t || '').toLowerCase()
  if (/di luar/.test(s)) return 0
  if (/tinggi/.test(s)) return 3
  if (/menengah/.test(s)) return 2
  if (/rendah/.test(s)) return 1
  return 0
}

export function sevMeterHtml(n) {
  return `<span class="inline-flex gap-1 mt-1" aria-hidden="true">${[1, 2, 3]
    .map(
      (i) =>
        `<span style="width:14px;height:4px;border-radius:3px;background:${i <= n ? SEV_COL[n] : '#E2E0D8'}"></span>`,
    )
    .join('')}</span>`
}

export function radarWindSvg(v) {
  const c = levelMeta(v.ga_status)
  return `
    <svg width="78" height="78" viewBox="0 0 92 92" class="shrink-0">
      <circle cx="46" cy="46" r="42" fill="#F7F6F2" stroke="#E2E0D8" stroke-width="1.2"/>
      <circle cx="46" cy="46" r="28" fill="${c.bg}" stroke="${c.hex}" stroke-width="1.5" stroke-dasharray="4,3"/>
      <text x="46" y="12" text-anchor="middle" font-size="7.5" font-family="JetBrains Mono" font-weight="700" fill="#575B58">U</text>
      <g transform="rotate(${v.windDeg}, 46, 46)">
        <line x1="46" y1="46" x2="46" y2="18" stroke="#0F6E56" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="46,14 42,21 50,21" fill="#0F6E56"/>
      </g>
      <circle cx="46" cy="46" r="8" fill="${c.hex}" stroke="#FFFFFF" stroke-width="2"/>
      <path d="M46 41 L42 49 L50 49 Z" fill="#FFFFFF"/>
      <rect x="27" y="73" width="38" height="14" rx="4" fill="#FFFFFF" stroke="${c.border}"/>
      <text x="46" y="83" text-anchor="middle" font-size="8.5" font-family="JetBrains Mono" font-weight="700" fill="${c.hex}">${v.radiusKm} km</text>
    </svg>
  `
}

export function areaRadarSvg(a, g) {
  const c = levelMeta(g.v.ga_status)
  const C = 110
  const MAX = 82
  const uid = 'rg-' + a.id
  const ext = Math.max(g.D, g.R) * 1.12
  const scale = MAX / ext
  const rR = g.far ? 22 : g.R * scale
  const rV = g.far ? 82 : Math.max(g.D * scale, 20)
  const pt = (r, deg) => [C + r * Math.sin(toRad(deg)), C - r * Math.cos(toRad(deg))]
  const [vx, vy] = pt(rV, g.brg)
  const [ex, ey] = pt(rR, g.brg)
  const halo = 'paint-order="stroke" stroke="#FFFFFF" stroke-width="3.5" stroke-linejoin="round"'

  let frame = `<circle cx="${C}" cy="${C}" r="96" fill="#FFFFFF" stroke="#E2E0D8"/>`
  for (let d = 0; d < 360; d += 30) {
    const big = d % 90 === 0
    const [x1, y1] = pt(big ? 89 : 92, d)
    const [x2, y2] = pt(96, d)
    frame += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${big ? '#A8A59B' : '#D4D1C7'}" stroke-width="${big ? 1.5 : 1}"/>`
  }
  frame += `<text x="${C}" y="11" text-anchor="middle" font-size="9" font-weight="800" fill="#575B58">U</text>`

  let rings = ''
  if (!g.far) {
    const step = niceStep(ext * 1.4)
    for (let i = 1; i <= 6; i++) {
      const k = +(i * step).toFixed(2)
      const r = k * scale
      if (r > MAX + 0.5) break
      rings += `<circle cx="${C}" cy="${C}" r="${r}" fill="none" stroke="#C9C6BC" stroke-width="1" stroke-dasharray="2 4"/>`
    }
  }

  let line = ''
  if (g.inside) {
    line = `<line x1="${C}" y1="${C}" x2="${vx}" y2="${vy}" stroke="${c.hex}" stroke-width="2.5" stroke-dasharray="6 5" class="ps-flow"/>`
  } else {
    line =
      `<line x1="${C}" y1="${C}" x2="${ex}" y2="${ey}" stroke="${c.hex}" stroke-width="2" stroke-dasharray="1.5 4" stroke-linecap="round"/>` +
      `<line x1="${ex}" y1="${ey}" x2="${vx}" y2="${vy}" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round"/>` +
      `<line x1="${ex}" y1="${ey}" x2="${vx}" y2="${vy}" stroke="#0F6E56" stroke-width="2.8" stroke-dasharray="6 5" class="ps-flow"/>` +
      `<circle cx="${ex}" cy="${ey}" r="3.5" fill="#FFFFFF" stroke="${c.hex}" stroke-width="2"/>`
  }

  const tag = `R ${g.R} km`
  const tw = tag.length * 5.8 + 12
  let [tx, ty] = pt(rR, g.brg + 180)
  tx = Math.min(Math.max(tx, tw / 2 + 6), 220 - tw / 2 - 6)
  ty = Math.min(Math.max(ty, 20), 206)

  const nx = Math.min(Math.max(vx, 48), 172)
  const ny = vy + 16 > 214 ? vy - 26 : vy + 16
  const pin =
    `<circle cx="${vx}" cy="${vy}" r="6.5" fill="#0F6E56" opacity=".45" class="ps-svg-pulse"/>` +
    `<path d="M${vx} ${vy} C${vx} ${vy} ${vx - 8} ${vy - 9} ${vx - 8} ${vy - 15} A8 8 0 1 1 ${vx + 8} ${vy - 15} C${vx + 8} ${vy - 9} ${vx} ${vy} ${vx} ${vy}Z" fill="#0F6E56" stroke="#FFFFFF" stroke-width="1.8"/>` +
    `<circle cx="${vx}" cy="${vy - 15}" r="3" fill="#FFFFFF"/>` +
    `<text x="${nx}" y="${ny}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#0F6E56" ${halo}>${a.name}</text>`

  return `
    <svg viewBox="0 0 220 220" class="w-40 h-40 mx-auto" role="img" aria-label="${a.name} berjarak ${g.D} km dari G. ${g.v.ga_nama_gapi}">
      <defs><radialGradient id="${uid}"><stop offset="0" stop-color="${c.hex}" stop-opacity=".45"/><stop offset=".6" stop-color="${c.hex}" stop-opacity=".22"/><stop offset="1" stop-color="${c.hex}" stop-opacity=".10"/></radialGradient></defs>
      ${frame}${rings}
      <circle cx="${C}" cy="${C}" r="${rR}" fill="none" stroke="${c.hex}" stroke-width="1.8" class="ps-svg-ripple"/>
      <circle cx="${C}" cy="${C}" r="${rR}" fill="url(#${uid})" stroke="${c.hex}" stroke-width="1.8" stroke-dasharray="7 5" class="ps-dash"/>
      ${line}
      <circle cx="${C}" cy="${C}" r="11" fill="#FFFFFF" opacity=".85"/>
      <circle cx="${C}" cy="${C}" r="8.5" fill="${c.hex}" stroke="#FFFFFF" stroke-width="1.8"/>
      <path d="M${C} ${C - 4.5} L${C - 4} ${C + 3} L${C + 4} ${C + 3} Z" fill="#FFFFFF"/>
      <rect x="${tx - tw / 2}" y="${ty - 8.5}" width="${tw}" height="17" rx="8.5" fill="${c.hex}" stroke="#FFFFFF" stroke-width="1.4"/>
      <text x="${tx}" y="${ty + 3}" text-anchor="middle" font-size="9" font-weight="700" font-family="JetBrains Mono, monospace" fill="#FFFFFF">${tag}</text>
      ${pin}
    </svg>`
}

export function areaRulerSvg(a, g) {
  const c = levelMeta(g.v.ga_status)
  const x0 = 6
  const W = 288
  const tot = Math.max(g.D, g.R) * 1.1
  const xR = g.far ? x0 + W * 0.3 : x0 + (g.R / tot) * W
  const xD = g.far ? x0 + W * 0.92 : x0 + (g.D / tot) * W
  const clampX = (x, half) => Math.min(Math.max(x, x0 + half), x0 + W - half)
  const lblR = `Radius ${g.R} km`
  const lblD = `${fmtNum(g.D)} km`
  return `
    <svg viewBox="0 0 300 44" class="w-full h-auto" aria-hidden="true">
      <rect x="${x0}" y="16" width="${W}" height="7" rx="3.5" fill="#ECEAE3"/>
      <rect x="${x0}" y="16" width="${xR - x0}" height="7" rx="3.5" fill="${c.hex}" opacity=".85"/>
      ${g.inside ? '' : `<rect x="${xR}" y="17.5" width="${Math.max(xD - xR, 0)}" height="4" fill="#0F6E56" opacity=".35"/>`}
      <line x1="${xR}" y1="11" x2="${xR}" y2="28" stroke="${c.hex}" stroke-width="2"/>
      <text x="${clampX(xR, lblR.length * 2.8)}" y="9" text-anchor="middle" font-size="9" font-weight="700" fill="${c.hex}">${lblR}</text>
      <text x="${x0}" y="40" font-size="8.5" fill="#7A7E7B">Puncak</text>
      <circle cx="${xD}" cy="19.5" r="5.5" fill="#0F6E56" stroke="#FFFFFF" stroke-width="2"/>
      <text x="${clampX(xD, 18)}" y="40" text-anchor="middle" font-size="9" font-weight="700" fill="#0F6E56">${lblD}</text>
    </svg>`
}
