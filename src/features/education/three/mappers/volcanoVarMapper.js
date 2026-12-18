import {
  GLOSSARY_TERM_MATCHERS as BASE_MATCHERS,
  applyManualLevelPreset,
  informationVolcanoToVarReport,
  mapVarReportTo3DState,
} from '../varSimulationMapper'

/**
 * Daftar frasa kunci laporan PVMBG (Gunung Api, Gerakan Tanah, Gempa & Tsunami)
 * yang dipetakan 1:1 ke ID nyata di `glossaryTerms.json`.
 */
export const MULTI_HAZARD_GLOSSARY_MATCHERS = [
  ...BASE_MATCHERS,
  { regex: /bidang\s+longsor|bidang\s+gelincir/gi, id: 'bidang-longsor' },
  { regex: /area\s+sumber|mahkota\s+longsoran/gi, id: 'area-sumber' },
  {
    regex: /ujung\s+kaki\s+(?:bidang\s+)?longsor|kaki\s+lereng/gi,
    id: 'ujung-kaki-bidang-longsor',
  },
  { regex: /likuefaksi|zona\s+ambles|penurunan\s+lahan/gi, id: 'zona-ambles' },
  { regex: /tsunami/gi, id: 'tsunami-gunung-api' },
  { regex: /zona\s+kerentanan\s+gerakan\s+tanah|zkgt/gi, id: 'gerakan-tanah' },
]

/**
 * Menghapus tag HTML dan mendekode entitas umum dari string laporan MAGMA API v2
 * secara aman tanpa menggunakan `v-html` atau `innerHTML`.
 *
 * @param {string} raw
 * @returns {string}
 */
export function stripHtmlSafe(raw = '') {
  return String(raw || '')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ndash;|&mdash;/gi, '–')
    .replace(/&deg;/gi, '°')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Memecah teks rekomendasi bernomor menjadi array butir bersih.
 *
 * @param {string | string[]} raw
 * @returns {string[]}
 */
export function splitCleanRecommendations(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => stripHtmlSafe(item)).filter(Boolean)
  }
  const clean = stripHtmlSafe(raw)
  if (!clean) return []
  return clean
    .split(/\n+|\s*(?=\d+\.\s)/)
    .map((line) => line.replace(/^\d+\.\s*/, '').trim())
    .filter(Boolean)
}

export { applyManualLevelPreset, informationVolcanoToVarReport, mapVarReportTo3DState }
