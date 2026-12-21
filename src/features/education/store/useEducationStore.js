import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import glossaryData from '../data/glossaryTerms.json'

const ALL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
const GLOSSARY_PREFS_KEY = 'geopulse_edu_glossary_v1'

function loadGlossaryPrefs() {
  try {
    const raw = window?.localStorage?.getItem(GLOSSARY_PREFS_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveGlossaryPrefs(data) {
  try {
    window?.localStorage?.setItem(GLOSSARY_PREFS_KEY, JSON.stringify(data))
  } catch {
    // Abaikan error storage
  }
}

const RELATED_STOPWORDS = new Set([
  'yang',
  'dari',
  'pada',
  'dengan',
  'atau',
  'untuk',
  'dalam',
  'adalah',
  'dapat',
  'akan',
  'secara',
  'merupakan',
  'berupa',
  'terjadi',
  'bagian',
  'suatu',
  'oleh',
  'tidak',
  'lebih',
  'seperti',
  'antara',
  'sehingga',
  'karena',
  'hingga',
  'telah',
  'saat',
  'juga',
  'lain',
  'lainnya',
  'yaitu',
  'serta',
  'bisa',
  'memiliki',
])

function extractKeywords(term) {
  const raw = [term?.title || '', ...(term?.synonyms || []), term?.definition || '']
    .join(' ')
    .toLowerCase()
  const words = raw.match(/[a-z]{4,}/g) || []
  return new Set(words.filter((w) => !RELATED_STOPWORDS.has(w)))
}

export const useEducationStore = defineStore('education', () => {
  const glossaryTerms = ref(Array.isArray(glossaryData?.terms) ? glossaryData.terms : [])

  const saved = loadGlossaryPrefs()
  // State pencarian terpadu, filter tab ('ALL' | '3D'), akordeon A–Z, dan istilah aktif
  const searchQuery = ref('')
  const filterMode = ref(saved?.filterMode === '3D' ? '3D' : 'ALL') // 'ALL' | '3D'
  const expandedLetter = ref(String(saved?.expandedLetter || 'A'))
  const activeTermId = ref(saved?.activeTermId || null)

  // Sinyal fokus kamera 3D (hanya dipicu untuk istilah `is3DFeatured === true`)
  const focusRequest = ref(null)
  let focusNonce = 0

  // Konteks bencana yang dikirim langsung dari `/informasi` agar 0 request API ganda
  const initialVolcanoContext = ref(null)
  const initialEarthquakeContext = ref(null)
  const initialLandslideContext = ref(null)

  function setInitialVolcanoContext(volcano, meta = {}) {
    if (!volcano || !volcano.ga_code) return
    initialVolcanoContext.value = {
      volcano,
      code: String(volcano.ga_code).toUpperCase(),
      timestamp: Number(meta.timestamp) || Date.now(),
      dataSource: meta.dataSource || 'cache',
      isStale: Boolean(meta.isStale),
    }
  }

  function clearInitialVolcanoContext() {
    initialVolcanoContext.value = null
  }

  function setInitialEarthquakeContext(earthquake, meta = {}) {
    if (!earthquake || !earthquake.id) return
    initialEarthquakeContext.value = {
      earthquake,
      id: String(earthquake.id),
      timestamp: Number(meta.timestamp) || Date.now(),
      dataSource: meta.dataSource || 'cache',
      isStale: Boolean(meta.isStale),
    }
  }

  function clearInitialEarthquakeContext() {
    initialEarthquakeContext.value = null
  }

  function setInitialLandslideContext(landslide, meta = {}) {
    if (!landslide) return
    const resolvedId = String(landslide.rawId || landslide.id || '').trim()
    if (!resolvedId) return
    initialLandslideContext.value = {
      landslide,
      detail: meta.detail || null,
      id: resolvedId,
      timestamp: Number(meta.timestamp) || Date.now(),
      dataSource: meta.dataSource || 'cache',
      isStale: Boolean(meta.isStale),
    }
  }

  function clearInitialLandslideContext() {
    initialLandslideContext.value = null
  }

  /** Istilah yang memiliki visualisasi objek fisik 3D (`is3DFeatured === true`). */
  const featured3DTerms = computed(() =>
    glossaryTerms.value.filter(
      (term) => term?.is3DFeatured === true && term.zoneId && term.camPos && term.targetPos,
    ),
  )

  /** Daftar istilah tersaring sesuai tab ('ALL' / '3D') dan input pencarian real-time. */
  const filteredTerms = computed(() => {
    const q = String(searchQuery.value || '')
      .trim()
      .toLowerCase()
    const base = filterMode.value === '3D' ? featured3DTerms.value : glossaryTerms.value

    if (!q) return base
    return base.filter((term) => {
      if (!term) return false
      const inTitle = term.title?.toLowerCase().includes(q)
      const inDef = term.definition?.toLowerCase().includes(q)
      const inSynonyms = Array.isArray(term.synonyms)
        ? term.synonyms.some((syn) =>
            String(syn || '')
              .toLowerCase()
              .includes(q),
          )
        : false
      return Boolean(inTitle || inDef || inSynonyms)
    })
  })

  /** Daftar datar terurut abjad untuk navigasi Cepat (← Sebelumnya / Berikutnya →). */
  const sortedFilteredTerms = computed(() =>
    [...filteredTerms.value].sort((a, b) =>
      String(a?.title || '').localeCompare(String(b?.title || ''), 'id'),
    ),
  )

  /** Pengelompokan istilah tersaring berdasarkan huruf A–Z untuk akordeon sidebar kiri. */
  const groupedTerms = computed(() => {
    const groups = {}
    ALL_LETTERS.forEach((letter) => {
      groups[letter] = []
    })

    sortedFilteredTerms.value.forEach((term) => {
      const letter = String(term?.letter || term?.title?.[0] || '')
        .toUpperCase()
        .trim()
      if (groups[letter]) {
        groups[letter].push(term)
      }
    })

    return groups
  })

  /** Objek istilah yang sedang aktif (bisa istilah 3D maupun istilah kamus teks). */
  const activeTerm = computed(() => {
    if (!activeTermId.value) return null
    return glossaryTerms.value.find((t) => t?.id === activeTermId.value) || null
  })

  /** Mengecek apakah istilah memiliki visualisasi 3D 1:1. */
  function has3DVisual(term) {
    return Boolean(term?.is3DFeatured === true && term.zoneId && term.camPos && term.targetPos)
  }

  /**
   * Memilih istilah:
   * - Selalu membuka detail di Sidebar Kanan (`activeTermId`).
   * - Jika `has3DVisual(term)`, memicu kamera GSAP fly-in ke objek 3D-nya.
   * - Jika istilah teks biasa, kamera 3D tetap di posisinya (tidak mengarah ke objek keliru).
   */
  function selectTerm(term, { triggerCamera = true } = {}) {
    if (!term) return
    activeTermId.value = term.id
    saveGlossaryPrefs({
      activeTermId: activeTermId.value,
      filterMode: filterMode.value,
      expandedLetter: expandedLetter.value,
    })

    if (triggerCamera && has3DVisual(term)) {
      focusNonce += 1
      focusRequest.value = {
        termId: term.id,
        zoneId: term.zoneId,
        pinPos: term.pinPos || null,
        camPos: term.camPos,
        targetPos: term.targetPos,
        nonce: focusNonce,
      }
    }
  }

  /**
   * Mengembalikan hingga `limit` istilah terkait berdasarkan kemiripan kata kunci
   * (judul, sinonim, definisi) serta kesamaan kategori.
   */
  function getRelatedTerms(term, limit = 3) {
    if (!term) return []
    const sourceKeywords = extractKeywords(term)
    if (!sourceKeywords.size) return []

    const scored = []
    for (const candidate of glossaryTerms.value) {
      if (!candidate || candidate.id === term.id) continue
      const candWords = extractKeywords(candidate)
      let score = 0
      for (const w of sourceKeywords) {
        if (candWords.has(w)) score += 2
      }
      if (candidate.category && candidate.category === term.category) score += 1
      if (has3DVisual(candidate)) score += 0.35
      if (score > 1) scored.push({ term: candidate, score })
    }

    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, limit).map((item) => item.term)
  }

  /** Berpindah ke istilah sebelumnya/berikutnya dalam daftar terurut saat ini. */
  function stepActiveTerm(delta) {
    const list = sortedFilteredTerms.value
    if (!list.length) return
    const currentIdx = list.findIndex((t) => t.id === activeTermId.value)
    const nextIdx =
      currentIdx < 0 ? 0 : (((currentIdx + delta) % list.length) + list.length) % list.length
    const nextTerm = list[nextIdx]
    if (nextTerm) {
      expandedLetter.value = String(nextTerm.letter || nextTerm.title?.[0] || 'A').toUpperCase()
      selectTerm(nextTerm)
    }
  }

  function clearActiveTerm() {
    activeTermId.value = null
  }

  function setSearchQuery(value) {
    searchQuery.value = typeof value === 'string' ? value : ''
  }

  function setFilterMode(mode) {
    filterMode.value = mode === '3D' ? '3D' : 'ALL'
    const firstNonEmpty = ALL_LETTERS.find((l) => groupedTerms.value[l]?.length > 0)
    if (firstNonEmpty && !groupedTerms.value[expandedLetter.value]?.length) {
      expandedLetter.value = firstNonEmpty
    }
  }

  function setExpandedLetter(letter) {
    expandedLetter.value = expandedLetter.value === letter ? '' : letter
  }

  return {
    glossaryTerms,
    searchQuery,
    filterMode,
    expandedLetter,
    activeTermId,
    focusRequest,
    featured3DTerms,
    filteredTerms,
    sortedFilteredTerms,
    groupedTerms,
    activeTerm,
    has3DVisual,
    getRelatedTerms,
    selectTerm,
    stepActiveTerm,
    clearActiveTerm,
    setSearchQuery,
    setFilterMode,
    setExpandedLetter,
    initialVolcanoContext,
    setInitialVolcanoContext,
    clearInitialVolcanoContext,
    initialEarthquakeContext,
    setInitialEarthquakeContext,
    clearInitialEarthquakeContext,
    initialLandslideContext,
    setInitialLandslideContext,
    clearInitialLandslideContext,
  }
})
