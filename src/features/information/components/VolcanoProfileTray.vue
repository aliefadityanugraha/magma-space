<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useInformationStore } from '../store/useInformationStore'
import { useEducationStore } from '@/features/education/store/useEducationStore'
import { useBreakpoint } from '../composables/useBreakpoint'
import BottomSheet from './BottomSheet.vue'
import {
  levelMeta,
  parseSeismicEntries,
  haversineKm,
  bearingDeg,
  arahLabel,
  fmtNum,
  sevFromText,
  sevMeterHtml,
  radarWindSvg,
  areaRulerSvg,
  volcanoElevationSvg,
} from '../utils/geoHelpers'

const store = useInformationStore()
const educationStore = useEducationStore()
const router = useRouter()
const { isMobile, isCompactViewport } = useBreakpoint()

function openVolcanoSimulation() {
  if (!volcano.value?.ga_code) return
  educationStore.setInitialVolcanoContext(volcano.value, {
    timestamp: store.lastFetchedAt,
    dataSource: store.dataSource,
    isStale: store.isStale,
  })
  router.push({
    name: 'education-simulation',
    query: {
      hazard: 'volcano',
      code: volcano.value.ga_code,
    },
  })
}

function openEarthquakeSimulation() {
  if (!earthquake.value?.id) return
  educationStore.setInitialEarthquakeContext(earthquake.value, {
    timestamp: store.lastFetchedAt,
    dataSource: store.dataSource,
    isStale: store.isStale,
  })
  router.push({
    name: 'education-simulation',
    query: {
      hazard: 'earthquake',
      id: String(earthquake.value.id),
    },
  })
}

function openLandslideSimulation() {
  if (!landslide.value) return
  const targetId = String(landslide.value.rawId || landslide.value.id || '').trim()
  if (!targetId) return
  educationStore.setInitialLandslideContext(landslide.value, {
    detail: landslideDetailState.value?.data || null,
    timestamp: store.lastFetchedAt,
    dataSource: store.dataSource,
    isStale: store.isStale,
  })
  router.push({
    name: 'education-simulation',
    query: {
      hazard: 'landslide',
      id: targetId,
    },
  })
}

const activeTab = ref('pengamatan') // 'pengamatan' | 'kegempaan' | 'riwayat' | 'hoaks'
const expandedRec = ref(false)
const expandedEqAnalysis = ref(false)
const expandedLsDesc = ref(false)
const expandedLsRec = ref(false)
const lsCopiedJustNow = ref(false)
const lsLightboxUrl = ref('')
const mobileSnap = ref('half') // HP: default setengah layar agar peta tetap terlihat; user bisa tarik ke full/compact

// Visual / CCTV Resmi state (manual refresh only — ZERO auto-polling)
const activeVisualIdx = ref(0)
const visualImgLoading = ref(false)
const visualImgError = ref(false)
const lightboxOpen = ref(false)

const volcano = computed(() =>
  store.selectedVolcanoCode && store.trayMode !== 'closed' ? store.selectedVolcano : null,
)
const earthquake = computed(() => store.selectedEarthquake || null)
const landslide = computed(() => store.selectedLandslide || null)

const mode = computed(() => {
  if (volcano.value) return 'volcano'
  if (earthquake.value) return 'earthquake'
  if (landslide.value) return 'landslide'
  return null
})

watch(
  () => store.detailTab,
  (t) => {
    if (t === 'hoax') activeTab.value = 'hoaks'
    else if (t === 'learn') activeTab.value = 'riwayat'
    else activeTab.value = 'pengamatan'
  },
)

watch(
  () => store.mobileSheetMinimizeTick,
  () => {
    if (isCompactViewport.value && mobileSnap.value !== 'compact') {
      mobileSnap.value = 'compact'
    }
  },
)

watch(
  () => [volcano.value?.ga_code, earthquake.value?.id, landslide.value?.id],
  () => {
    expandedRec.value = false
    expandedEqAnalysis.value = false
    expandedLsDesc.value = false
    expandedLsRec.value = false
    lsCopiedJustNow.value = false
    lsLightboxUrl.value = ''
    activeVisualIdx.value = 0
    visualImgError.value = false
    lightboxOpen.value = false
    mobileSnap.value = 'half'
    if (store.detailTab === 'hoax') activeTab.value = 'hoaks'
    else if (store.detailTab === 'learn') activeTab.value = 'riwayat'
    else activeTab.value = 'pengamatan'
  },
)

watch(
  () => [activeTab.value, volcano.value?.ga_code],
  ([tab, code]) => {
    if (tab === 'riwayat' && code) {
      store.fetchVolcanoVarHistory(code)
    }
  },
  { immediate: true },
)

const visualState = computed(() =>
  volcano.value ? store.volcanoVisualCache[volcano.value.ga_code] || null : null,
)
const visualItems = computed(() => visualState.value?.items || [])
const activeVisual = computed(() => {
  if (!visualItems.value.length) return null
  return visualItems.value[activeVisualIdx.value] || visualItems.value[0]
})

watch(
  () => activeVisual.value?.url,
  (url) => {
    visualImgError.value = false
    visualImgLoading.value = Boolean(url)
  },
  { immediate: true },
)

function selectVisualCamera(idx) {
  activeVisualIdx.value = idx
  visualImgError.value = false
}

function refreshVisualManual() {
  if (!volcano.value) return
  visualImgError.value = false
  store.fetchVolcanoVisuals(volcano.value.ga_code, { force: true })
}

function formatCapturedAt(raw) {
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  return (
    d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  )
}

// Live VAR & VEN timeline histories (max 5 newest entries)
const varHistoryState = computed(() =>
  volcano.value ? store.volcanoVarHistoryCache[volcano.value.ga_code] || null : null,
)

const timelineVarHistory = computed(() => {
  if (!volcano.value) return []
  const live = varHistoryState.value?.items || []
  if (live.length) return live.slice(0, 5)
  return (volcano.value.varHistory || []).slice(0, 5).map((vh) => {
    const lvlNum =
      Number(String(vh.status || '').replace(/\D/g, '')) || volcano.value.ga_status || 1
    return {
      date: vh.date,
      status: vh.status || `L${lvlNum}`,
      levelNum: lvlNum,
      note: vh.note,
    }
  })
})

const timelineVenHistory = computed(() => {
  if (!volcano.value) return []
  const code = volcano.value.ga_code
  const liveVen = store.events
    .filter(
      (e) => e.type === 'ven' && String(e.volCode || e.volcanoCode || '').toUpperCase() === code,
    )
    .slice(0, 5)
    .map((e) => ({
      date: e.time || e.date || '-',
      desc: e.summary || e.detail || e.title || 'Letusan terekam pos pengamatan.',
    }))
  if (liveVen.length) return liveVen
  return (volcano.value.eruptionHistory || []).slice(0, 5)
})

function closeDetail() {
  store.setTrayMode('closed')
  store.clearSelectedEarthquake()
  store.clearSelectedLandslide()
}

function sanitizeReporter(raw) {
  const s = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!s) return ''
  const parts = s
    .split(/[#;]+/)
    .map((p) => {
      const t = p.trim()
      const dup = t.match(/^(.{3,}?)\s*\1$/i)
      return dup ? dup[1].trim() : t
    })
    .filter(Boolean)
  if (parts.length > 0) return [...new Set(parts)].join(', ')
  const dup = s.match(/^(.{3,}?)\s*\1$/i)
  return dup ? dup[1].trim() : s
}

// Volcano visuals & data helpers
const vMeta = computed(() => (volcano.value ? levelMeta(volcano.value.ga_status) : null))
const vRoman = computed(() =>
  volcano.value ? ['I', 'II', 'III', 'IV'][volcano.value.ga_status - 1] || 'I' : 'I',
)
const vLevelWord = computed(() =>
  volcano.value
    ? ['Normal', 'Waspada', 'Siaga', 'Awas'][volcano.value.ga_status - 1] || 'Normal'
    : 'Normal',
)

const windRadarHtml = computed(() => (volcano.value ? radarWindSvg(volcano.value) : ''))
const elevationSvgHtml = computed(() => (volcano.value ? volcanoElevationSvg(volcano.value) : ''))

const seismicEntries = computed(() =>
  volcano.value ? parseSeismicEntries(volcano.value.laporan_terakhir?.gempa?.deskripsi) : [],
)
const seismicTotal = computed(() => seismicEntries.value.reduce((s, e) => s + e.count, 0))
const seismicMax = computed(() => Math.max(1, ...seismicEntries.value.map((e) => e.count)))

const cleanReporterName = computed(() =>
  sanitizeReporter(volcano.value?.laporan_terakhir?.dibuat_oleh),
)

// Pecah teks rekomendasi resmi berdasarkan baris baru / nomor poin TANPA mengubah kata-katanya
const recText = computed(() => String(volcano.value?.laporan_terakhir?.rekomendasi || '').trim())
const recParagraphs = computed(() => {
  if (!recText.value) return []
  return recText.value
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
})
const isRecLong = computed(() => recText.value.length > 180)
const visibleRecParagraphs = computed(() => {
  if (!isRecLong.value || expandedRec.value) return recParagraphs.value
  return recParagraphs.value.slice(0, 1)
})

const weatherShortDisplay = computed(() => {
  const v = volcano.value
  if (!v) return '—'
  const parts = [v.weatherShort, v.tempShort].filter(Boolean)
  if (parts.length) return parts.join(' · ')
  const klim = String(v.laporan_terakhir?.klimatologi?.deskripsi || '').trim()
  if (!klim) return '—'
  const tempMatch = klim.match(/(\d+(?:[.,]\d+)?\s*[-–]\s*\d+(?:[.,]\d+)?\s*°C)/i)
  const cuacaMatch = klim.match(/cuaca\s+([^.,]+)/i)
  const extracted = [
    cuacaMatch ? cuacaMatch[1].trim().replace(/^./, (c) => c.toUpperCase()) : '',
    tempMatch ? tempMatch[1].replace(/\s+/g, '') : '',
  ].filter(Boolean)
  return extracted.length ? extracted.join(' · ') : klim
})

const hasCatatanPos = computed(() => {
  const txt = String(volcano.value?.laporan_terakhir?.visual?.lainnya || '').trim()
  return Boolean(txt && txt.toUpperCase() !== 'NIHIL' && txt !== '-')
})

// User location distance relative to the currently selected volcano
const userRelGeo = computed(() => {
  const v = volcano.value
  const a = store.selectedArea
  if (!v || !a || !Number.isFinite(a.lat) || !Number.isFinite(a.lng)) return null
  const D = Math.round(haversineKm(v.ga_lat_gapi, v.ga_lon_gapi, a.lat, a.lng) * 10) / 10
  const brg = bearingDeg(v.ga_lat_gapi, v.ga_lon_gapi, a.lat, a.lng)
  const R = Number(v.radiusKm) || 0
  const inside = R > 0 && D <= R
  return {
    v,
    D,
    R,
    brg,
    dir: arahLabel(brg).toLowerCase(),
    inside,
    margin: R > 0 ? Math.round(Math.abs(D - R) * 10) / 10 : D,
    far: R > 0 ? D > R * 4.5 : D > 20,
    areaName: a.name,
  }
})

const userRulerHtml = computed(() =>
  store.selectedArea && userRelGeo.value ? areaRulerSvg(store.selectedArea, userRelGeo.value) : '',
)

function formatRadiusLabel(km) {
  if (!km || km <= 0) return ''
  if (km < 1) return `${Math.round(km * 1000)} m`
  return `${fmtNum(km)} km`
}

const userZoneRows = computed(() => {
  const a = store.selectedArea
  if (!a) return null
  const live = store.areaLiveHazards[a.id]?.data
  if (live) {
    const krbLabel = live.volcano?.namobj
      ? live.volcano.namobj.replace(/Kawasan Rawan Bencana\s*(Gunung Api)?\s*/i, '').trim()
      : 'Di luar KRB'
    const krbLevel = live.volcano ? Math.min(3, Math.max(1, Number(live.volcano.indga) || 2)) : 0
    const gmLabel = (live.ground_movement?.unsur || 'Tidak terpetakan')
      .replace('Kerentanan ', '')
      .trim()
    const eqRaw = live.earthquake?.kelas || live.earthquake?.namobj || 'Tidak terpetakan'
    const eqLabel = eqRaw.split('(')[0].trim()
    const rows = [
      { label: 'KRB', value: krbLabel || 'Di luar KRB', level: krbLevel },
      { label: 'Longsor', value: gmLabel || 'Tidak terpetakan', level: sevFromText(gmLabel) },
      { label: 'Gempa MMI', value: eqLabel || 'Tidak terpetakan', level: sevFromText(eqRaw) },
    ]
    if (live.tsunami?.unsur) {
      rows.push({
        label: 'Tsunami',
        value: live.tsunami.unsur,
        level: Math.max(1, sevFromText(live.tsunami.unsur)),
      })
    }
    return rows
  }
  const krbFb = a.krb?.replace('Gunung Api ', '') || 'Di luar KRB'
  const gmFb = a.groundMove?.replace('Kerentanan ', '') || 'Tidak terpetakan'
  const eqFb = a.quakeMmi?.split('(')[0].trim() || 'Tidak terpetakan'
  return [
    { label: 'KRB', value: krbFb, level: a.krbClass || 0 },
    { label: 'Longsor', value: gmFb, level: sevFromText(a.groundMove) },
    { label: 'Gempa MMI', value: eqFb, level: sevFromText(a.quakeMmi) },
  ]
})

// Earthquake helpers
const eqMagStyle = computed(() => {
  const m = Number(earthquake.value?.magnitude)
  if (Number.isFinite(m) && m >= 6.0) {
    return { bg: '#FEF3F2', color: '#B42318', border: '#FECDCA' }
  }
  if (Number.isFinite(m) && m >= 5.0) {
    return { bg: '#FFFBEB', color: '#D97706', border: '#FDE68A' }
  }
  return { bg: '#F0F9FF', color: '#0284C7', border: '#BAE6FD' }
})

const eqCoords = computed(() => {
  const q = earthquake.value
  if (!q || !Number.isFinite(q.lat) || !Number.isFinite(q.lng)) return ''
  return `${q.lat.toFixed(3)}, ${q.lng.toFixed(3)}`
})

const isEqAnalysisLong = computed(() => (earthquake.value?.geologicalAnalysis?.length || 0) > 180)

const volcanoExactCoords = computed(() => {
  const v = volcano.value
  if (!v || !Number.isFinite(Number(v.ga_lat_gapi)) || !Number.isFinite(Number(v.ga_lon_gapi))) {
    return ''
  }
  return `${Number(v.ga_lat_gapi)}, ${Number(v.ga_lon_gapi)}`
})

// Landslide (Gerakan Tanah) helpers
const landslideDetailState = computed(() => {
  const rawId = landslide.value?.rawId
  return rawId ? store.landslideDetailCache[rawId] || null : null
})

const landslideCoords = computed(() => {
  const ls = landslide.value
  if (!ls || !Number.isFinite(Number(ls.lat)) || !Number.isFinite(Number(ls.lng))) return ''
  return `${Number(ls.lat).toFixed(4)}, ${Number(ls.lng).toFixed(4)}`
})

const landslideTitle = computed(
  () =>
    landslideDetailState.value?.data?.title || landslide.value?.title || 'Laporan Gerakan Tanah',
)

const landslideDescription = computed(
  () =>
    landslideDetailState.value?.data?.description ||
    landslide.value?.description ||
    landslide.value?.summary ||
    '',
)

const landslideRecommendations = computed(
  () =>
    landslideDetailState.value?.data?.recommendations ||
    landslide.value?.recommendations ||
    landslide.value?.recommendation ||
    '',
)

const landslideGeological = computed(() => {
  const geo = landslide.value?.geologicalCondition || landslide.value?.vulnerability || ''
  if (!geo) return ''
  // Hindari duplikasi jika teks penuh detail sudah mencakup isi kondisi geologi
  if (landslideDetailState.value?.data?.description && geo.length > 40) {
    const snippet = geo.slice(0, 60).trim()
    if (landslideDetailState.value.data.description.includes(snippet)) return ''
  }
  return geo
})

const landslideImpact = computed(() => landslide.value?.impact || '')

const landslideAuthor = computed(
  () =>
    landslideDetailState.value?.data?.author ||
    landslide.value?.author ||
    landslide.value?.reporter ||
    '',
)

const landslidePhotos = computed(() => {
  const ls = landslide.value
  if (!ls) return []
  const detailPhotos = landslideDetailState.value?.data?.photos || []
  const listPhotos = Array.isArray(ls.photos) ? ls.photos : ls.photoUrl ? [ls.photoUrl] : []
  return [
    ...new Set(
      [...detailPhotos, ...listPhotos].filter((u) => /^https?:\/\//i.test(String(u || ''))),
    ),
  ]
})

const isLsDescLong = computed(
  () =>
    landslideDescription.value.length > 320 || landslideDescription.value.split('\n').length > 5,
)
const isLsRecLong = computed(
  () =>
    landslideRecommendations.value.length > 320 ||
    landslideRecommendations.value.split('\n').length > 5,
)

let lsCopyTimer = null
async function copyLandslideWhatsApp() {
  const ls = landslide.value
  if (!ls) return
  const loc = ls.shortLocation || ls.region || ls.title
  const parts = [
    `[LAPORAN GERAKAN TANAH — PVMBG]`,
    `Lokasi: ${loc}${ls.province ? `, ${ls.province}` : ''}`,
    ls.datetime ? `Waktu: ${ls.datetime}` : '',
    landslideCoords.value ? `Koordinat: ${landslideCoords.value}` : '',
    `Judul: ${landslideTitle.value}`,
    landslideDescription.value ? `\nRingkasan Laporan:\n${landslideDescription.value}` : '',
    landslideRecommendations.value ? `\nRekomendasi PVMBG:\n${landslideRecommendations.value}` : '',
    `\nSumber: MAGMA Indonesia, PVMBG · Aplikasi ini bukan kanal peringatan resmi PVMBG.`,
  ].filter(Boolean)

  try {
    await navigator.clipboard.writeText(parts.join('\n'))
    lsCopiedJustNow.value = true
    if (lsCopyTimer) clearTimeout(lsCopyTimer)
    lsCopyTimer = setTimeout(() => {
      lsCopiedJustNow.value = false
    }, 2200)
  } catch {
    lsCopiedJustNow.value = false
  }
}
</script>

<template>
  <Transition name="detail-panel">
    <component
      :is="isCompactViewport ? BottomSheet : 'aside'"
      v-if="mode"
      v-model="mobileSnap"
      role="region"
      :aria-label="
        mode === 'volcano'
          ? 'Detail gunung terpilih'
          : mode === 'earthquake'
            ? 'Detail gempa terpilih'
            : 'Detail laporan gerakan tanah'
      "
      :bottom-offset="isMobile ? 'calc(56px + env(safe-area-inset-bottom, 0px))' : '0px'"
      :compact-height="isMobile ? '148px' : '156px'"
      :half-height="isMobile ? '46dvh' : '44dvh'"
      :full-height="
        isMobile
          ? 'calc(100dvh - 108px - 56px - env(safe-area-inset-bottom, 0px))'
          : 'calc(100dvh - 108px)'
      "
      :max-height="
        isMobile
          ? 'calc(100dvh - 108px - 56px - env(safe-area-inset-bottom, 0px))'
          : 'calc(100dvh - 108px)'
      "
      :z-index-class="'z-35'"
      :class="
        isCompactViewport
          ? ''
          : 'bg-white/95 backdrop-blur-md border border-zinc-100 shadow-float flex flex-col overflow-hidden text-ink z-35 absolute top-[120px] right-3 bottom-3 left-auto w-[340px] rounded-3xl'
      "
    >
      <!-- ========================================================= -->
      <!-- MODE 1: PROFIL GUNUNG TERPILIH                            -->
      <!-- ========================================================= -->
      <template v-if="mode === 'volcano' && volcano && vMeta">
        <!-- Header Ringkas (2 Baris Jelas) -->
        <div class="px-4 py-3 border-b border-hairline shrink-0 space-y-1">
          <!-- Baris 1: Nama penuh + Kode + Badge Level + ? + Tutup -->
          <div class="flex items-start justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
              <h2
                class="text-[19px] 2xl:text-[21px] font-extrabold text-ink leading-snug whitespace-normal"
              >
                Gunung {{ volcano.ga_nama_gapi }}
              </h2>
              <span
                class="font-mono text-[11px] font-semibold text-slatex bg-paper px-1.5 py-0.5 rounded"
              >
                {{ volcano.ga_code }}
              </span>
              <span
                class="inline-flex items-center font-bold text-[11.5px] px-2 py-0.5 rounded-md border whitespace-nowrap"
                :style="{ background: vMeta.bg, color: vMeta.hex, borderColor: vMeta.border }"
              >
                Level {{ vRoman }} · {{ vLevelWord }}
              </span>
              <button
                type="button"
                aria-label="Arti tingkat aktivitas Level I hingga IV"
                data-tip="Arti Level I–IV"
                class="ps-btn-tip ps-btn-tip--bottom w-6 h-6 rounded-full hover:bg-paper text-slatex hover:text-ink inline-flex items-center justify-center cursor-pointer"
                @click="store.openLevelGuideModal()"
              >
                <span class="ms-icon !text-[16px]" aria-hidden="true">help_outline</span>
              </button>
            </div>
            <button
              type="button"
              aria-label="Tutup panel detail"
              data-tip="Tutup panel"
              class="ps-btn-tip ps-btn-tip--bottom-right w-8 h-8 rounded-[10px] border border-hairline hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
              @click="closeDetail"
            >
              <span class="ms-icon !text-[19px]" aria-hidden="true">close</span>
            </button>
          </div>

          <!-- Baris 2: Provinsi · Elevasi · Berlaku -->
          <div class="text-[12px] text-slatex leading-snug tabular-nums">
            {{ volcano.ga_prov_gapi }}
            <template v-if="volcano.ga_elev_gapi">
              · {{ Number(volcano.ga_elev_gapi).toLocaleString('id-ID') }} mdpl
            </template>
            <template v-if="volcano.since"> · Berlaku {{ volcano.since }}</template>
          </div>

          <!-- Baris 3: Transparansi Koordinat Katalog Resmi PVMBG -->
          <div
            v-if="volcanoExactCoords"
            class="flex items-center gap-1 text-[11px] font-mono text-[#575B58] tabular-nums"
          >
            <span>Koordinat katalog PVMBG: {{ volcanoExactCoords }}</span>
            <span
              class="ms-icon !text-[14px] text-[#575B58] hover:text-ink cursor-help"
              title="Titik lokasi dan jarak dihitung langsung dari koordinat katalog resmi API MAGMA Indonesia, PVMBG."
              aria-label="Informasi koordinat katalog PVMBG"
            >
              info
            </span>
          </div>
        </div>

        <!-- 4 Tabs -->
        <div
          class="px-4 border-b border-hairline flex items-center gap-4 text-[13px] shrink-0 bg-white"
        >
          <button
            v-for="tab in [
              { key: 'pengamatan', label: 'Pengamatan' },
              { key: 'kegempaan', label: 'Kegempaan' },
              { key: 'riwayat', label: 'Riwayat' },
              { key: 'hoaks', label: 'Hoaks' },
            ]"
            :key="tab.key"
            type="button"
            class="py-2.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1"
            :class="
              activeTab === tab.key
                ? 'font-bold text-ink border-basalt'
                : 'font-medium text-slatex border-transparent hover:text-ink'
            "
            @click="activeTab = tab.key"
          >
            <span>{{ tab.label }}</span>
            <span
              v-if="tab.key === 'hoaks' && volcano.hoaxAlerts?.length"
              class="text-[11px] font-bold text-lvl4 tabular-nums"
            >
              ({{ volcano.hoaxAlerts.length }})
            </span>
          </button>
        </div>

        <!-- Scrollable Tab Body -->
        <div class="flex-1 overflow-y-auto thin-scroll px-4 py-3.5 space-y-4">
          <!-- ================================================= -->
          <!-- TAB 1: PENGAMATAN                                 -->
          <!-- ================================================= -->
          <div v-if="activeTab === 'pengamatan'" class="space-y-4">
            <!-- 0. Kartu Visual / CCTV Resmi Gunung Api (MAGMA API v2, Manual Refresh Only) -->
            <div class="rounded-xl border border-hairline overflow-hidden bg-[#F7F6F2]">
              <div
                class="px-3 py-2 bg-white border-b border-hairline flex items-center justify-between gap-2"
              >
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="ms-icon !text-[17px] text-basalt-dark shrink-0" aria-hidden="true">
                    {{ activeVisual?.sourceType === 'var-photo' ? 'photo_camera' : 'videocam' }}
                  </span>
                  <span class="text-xs font-bold text-ink truncate">Visual / CCTV Resmi</span>
                  <span
                    v-if="activeVisual?.station"
                    class="text-[11px] font-mono text-slatex bg-paper px-1.5 py-0.5 rounded shrink-0"
                  >
                    {{ activeVisual.station }}
                  </span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Muat ulang gambar CCTV resmi"
                    data-tip="Muat ulang CCTV"
                    :disabled="visualState?.loading"
                    class="ps-btn-tip ps-btn-tip--bottom-right w-7 h-7 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center cursor-pointer disabled:opacity-50"
                    @click="refreshVisualManual"
                  >
                    <span
                      :class="[
                        'ms-icon !text-[17px]',
                        visualState?.loading ? 'animate-spin text-basalt-dark' : '',
                      ]"
                      aria-hidden="true"
                    >
                      refresh
                    </span>
                  </button>
                  <button
                    v-if="activeVisual && !visualImgError"
                    type="button"
                    aria-label="Perbesar gambar visual CCTV"
                    data-tip="Perbesar visual"
                    class="ps-btn-tip ps-btn-tip--bottom-right w-7 h-7 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center cursor-pointer"
                    @click="lightboxOpen = true"
                  >
                    <span class="ms-icon !text-[17px]" aria-hidden="true">open_in_full</span>
                  </button>
                </div>
              </div>

              <div class="aspect-[16/9] w-full bg-[#ECEAE3] relative overflow-hidden">
                <!-- Skeleton Loading -->
                <div
                  v-if="
                    visualState?.loading || (activeVisual && visualImgLoading && !visualImgError)
                  "
                  class="absolute inset-0 bg-[#ECEAE3] animate-pulse flex items-center justify-center z-10"
                >
                  <span class="text-[11.5px] font-medium text-slatex">Memuat visual resmi...</span>
                </div>

                <!-- Official CCTV / VAR Image -->
                <img
                  v-if="activeVisual && !visualImgError"
                  :key="activeVisual.url"
                  :src="activeVisual.url"
                  :alt="`Visual resmi ${activeVisual.label} Gunung ${volcano.ga_nama_gapi}`"
                  referrerpolicy="no-referrer"
                  decoding="async"
                  class="w-full h-full object-cover cursor-pointer"
                  @load="visualImgLoading = false"
                  @error="
                    () => {
                      visualImgLoading = false
                      visualImgError = true
                    }
                  "
                  @click="lightboxOpen = true"
                />

                <!-- Honest Empty State (No Broken Image, No Fake Stock Photo) -->
                <div
                  v-if="!visualState?.loading && (!activeVisual || visualImgError)"
                  class="w-full h-full flex flex-col items-center justify-center gap-1.5 px-4 text-center text-slatex"
                >
                  <span class="ms-icon !text-[28px] text-slatex/70" aria-hidden="true">
                    no_photography
                  </span>
                  <span class="text-[11.5px] leading-snug">
                    Foto visual / CCTV resmi belum tersedia untuk gunung ini.
                  </span>
                </div>
              </div>

              <!-- Multi-Camera Station Switcher -->
              <div
                v-if="visualItems.length > 1"
                class="px-3 py-1.5 bg-white border-t border-hairline flex items-center gap-1.5 overflow-x-auto thin-scroll"
              >
                <button
                  v-for="(cam, idx) in visualItems"
                  :key="cam.id"
                  type="button"
                  class="px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  :class="
                    activeVisualIdx === idx
                      ? 'bg-[#FEBC2C] text-zinc-900'
                      : 'bg-paper text-slatex hover:text-ink'
                  "
                  @click="selectVisualCamera(idx)"
                >
                  {{ cam.label }}
                </button>
              </div>

              <!-- Caption -->
              <div
                class="px-3 py-1.5 text-[10.5px] text-slatex flex items-center justify-between gap-2 border-t border-hairline/70"
              >
                <span class="tabular-nums truncate">
                  {{
                    activeVisual?.capturedAt
                      ? formatCapturedAt(activeVisual.capturedAt)
                      : 'Arsip visual pos pengamatan'
                  }}
                </span>
                <span class="shrink-0 font-medium">MAGMA Indonesia, PVMBG</span>
              </div>
            </div>

            <!-- 1. Blok Visual Utama: Radar Kompas Angin SVG + Grid Metrik 2x2 -->
            <div class="p-3 rounded-xl bg-paper border border-hairline flex items-center gap-3">
              <div v-html="windRadarHtml"></div>
              <div class="flex-1 min-w-0 grid grid-cols-2 gap-x-3 gap-y-2 text-[12px]">
                <div>
                  <div class="text-[10.5px] font-semibold text-slatex">Radius Resmi</div>
                  <div class="font-bold text-ink leading-snug tabular-nums whitespace-normal">
                    <template v-if="volcano.radiusKm">
                      {{ formatRadiusLabel(volcano.radiusKm) }}
                      <span v-if="volcano.sectorNote" class="font-normal text-slatex">
                        · {{ volcano.sectorNote }}
                      </span>
                    </template>
                    <template v-else>Sesuai VAR</template>
                  </div>
                </div>
                <div>
                  <div class="text-[10.5px] font-semibold text-slatex">Arah Angin</div>
                  <div class="font-bold text-ink leading-snug whitespace-normal">
                    {{ volcano.windDirLabel || 'Variatif' }}
                  </div>
                </div>
                <div>
                  <div class="text-[10.5px] font-semibold text-slatex">Status VONA</div>
                  <div class="font-bold text-ink leading-snug whitespace-normal">
                    {{ volcano.vonaCode || (volcano.has_vona ? 'Aktif' : 'Tidak ada') }}
                  </div>
                </div>
                <div>
                  <div class="text-[10.5px] font-semibold text-slatex">Cuaca Pos</div>
                  <div class="font-semibold text-ink leading-snug whitespace-normal">
                    {{ weatherShortDisplay }}
                  </div>
                </div>
              </div>
            </div>

            <!-- 2. Blok Posisi Anda (Hanya Muncul Jika GPS/Cek Desa Aktif) -->
            <div
              v-if="userRelGeo"
              class="p-3 rounded-xl bg-white border border-hairline space-y-2.5"
            >
              <p class="text-[12.5px] leading-snug text-ink">
                <strong class="tabular-nums">{{ fmtNum(userRelGeo.D) }} km</strong>
                {{ userRelGeo.dir }} dari puncak
                <template v-if="userRelGeo.R > 0">
                  ·
                  <strong :style="{ color: userRelGeo.inside ? vMeta.hex : '#B45309' }">
                    {{ userRelGeo.inside ? 'Di dalam radius resmi' : 'Di luar radius resmi' }}
                  </strong>
                </template>
              </p>
              <div v-html="userRulerHtml"></div>
              <div
                v-if="userZoneRows"
                class="divide-y divide-hairline border-t border-hairline text-[12px] pt-0.5"
              >
                <div
                  v-for="row in userZoneRows"
                  :key="row.label"
                  class="py-1.5 flex items-center justify-between gap-2"
                >
                  <span class="text-slatex">{{ row.label }}</span>
                  <div class="flex items-center gap-2">
                    <span class="font-semibold text-ink text-right">{{ row.value }}</span>
                    <span v-html="sevMeterHtml(row.level)"></span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 3. Blok Rekomendasi Resmi PVMBG (Terstruktur & Utuh 100%) -->
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <h3 class="text-[13px] font-bold text-ink">Rekomendasi Resmi PVMBG</h3>
                <span v-if="cleanReporterName" class="text-[11px] text-slatex">
                  Pelapor: {{ cleanReporterName }}
                </span>
              </div>

              <div
                v-if="recParagraphs.length"
                class="space-y-1.5 text-[13px] text-ink leading-relaxed"
              >
                <p
                  v-for="(para, idx) in visibleRecParagraphs"
                  :key="idx"
                  class="whitespace-pre-line"
                  :class="
                    !expandedRec && isRecLong && recParagraphs.length === 1 ? 'line-clamp-3' : ''
                  "
                >
                  {{ para }}
                </p>
              </div>
              <p v-else class="text-[13px] text-slatex">
                Belum ada teks rekomendasi pada laporan terbaru.
              </p>

              <button
                v-if="isRecLong"
                type="button"
                class="text-[12.5px] font-semibold text-basalt-dark hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                @click="expandedRec = !expandedRec"
              >
                <span>{{ expandedRec ? 'Tutup' : 'Baca selengkapnya' }}</span>
                <span class="ms-icon !text-[16px]" aria-hidden="true">
                  {{ expandedRec ? 'expand_less' : 'expand_more' }}
                </span>
              </button>
            </div>

            <!-- 4. Info Tambahan Kondisional (VEN & Catatan Pos — Tampil Utuh Tanpa ...) -->
            <div
              v-if="volcano.ven"
              class="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] space-y-1 text-[12.5px]"
            >
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="font-bold text-lvl4 inline-flex items-center gap-1">
                  <span class="ms-icon !text-[16px]" aria-hidden="true">warning</span>
                  <span>Letusan Terbaru (VEN)</span>
                </span>
                <span class="font-mono text-[11px] text-lvl4/90 tabular-nums">
                  {{ volcano.ven.time }}
                </span>
              </div>
              <p class="text-ink leading-relaxed whitespace-normal">{{ volcano.ven.summary }}</p>
            </div>

            <div
              v-if="hasCatatanPos"
              class="p-3 rounded-xl bg-paper border border-hairline space-y-1 text-[12.5px]"
            >
              <div class="font-bold text-ink">Catatan Pos Pengamatan</div>
              <p class="text-ink leading-relaxed whitespace-normal">
                {{ volcano.laporan_terakhir.visual.lainnya }}
              </p>
            </div>
          </div>

          <!-- ================================================= -->
          <!-- TAB 2: KEGEMPAAN (VAR) — NAMA BERSIH TANPA ...    -->
          <!-- ================================================= -->
          <div v-else-if="activeTab === 'kegempaan'" class="space-y-3.5 text-[13px]">
            <div
              class="flex items-center justify-between gap-2 p-3 rounded-xl bg-paper border border-hairline"
            >
              <div>
                <div class="text-[11px] font-semibold text-slatex">Total Kejadian VAR</div>
                <div class="text-[20px] font-extrabold text-ink tabular-nums mt-0.5">
                  {{ seismicTotal }}
                  <span class="text-[12.5px] font-semibold text-slatex">kejadian</span>
                </div>
              </div>
              <div class="text-right text-[11.5px] text-slatex tabular-nums">
                <div>{{ volcano.laporan_terakhir?.tanggal || 'Laporan terbaru' }}</div>
                <div v-if="volcano.laporan_terakhir?.noticenumber" class="font-mono text-ink">
                  #{{ volcano.laporan_terakhir.noticenumber }}
                </div>
              </div>
            </div>

            <div v-if="seismicEntries.length" class="space-y-3">
              <div v-for="e in seismicEntries" :key="e.type + e.raw" class="space-y-1">
                <div class="flex items-start justify-between gap-2">
                  <span class="font-semibold text-ink leading-snug whitespace-normal">{{
                    e.type
                  }}</span>
                  <span class="font-mono font-bold text-basalt-dark tabular-nums shrink-0">
                    {{ e.count }}×
                  </span>
                </div>
                <div class="h-2 rounded-full bg-paper overflow-hidden border border-hairline/60">
                  <div
                    class="h-full rounded-full bg-basalt"
                    :style="{ width: Math.max(8, Math.round((e.count / seismicMax) * 100)) + '%' }"
                  ></div>
                </div>
                <div class="font-mono text-[11px] text-slatex tabular-nums">
                  Amp {{ e.amp }} · {{ e.dur }}
                </div>
              </div>
            </div>
            <p v-else class="text-slatex">Belum ada rincian kegempaan pada laporan VAR terbaru.</p>

            <details
              v-if="volcano.laporan_terakhir?.gempa?.deskripsi?.length"
              class="pt-2.5 border-t border-hairline"
            >
              <summary class="cursor-pointer font-semibold text-basalt-dark text-[12px]">
                Catatan seismik asli
              </summary>
              <ul
                class="mt-2 p-2.5 rounded-xl bg-paper border border-hairline space-y-1.5 font-mono text-[11px] text-slatex leading-relaxed"
              >
                <li v-for="(line, idx) in volcano.laporan_terakhir.gempa.deskripsi" :key="idx">
                  {{ line }}
                </li>
              </ul>
            </details>
          </div>

          <!-- ================================================= -->
          <!-- TAB 3: RIWAYAT & PROFIL (TIMELINE VERTIKAL RAPI)  -->
          <!-- ================================================= -->
          <div v-else-if="activeTab === 'riwayat'" class="space-y-4 text-[13px]">
            <div class="space-y-1.5">
              <div v-html="elevationSvgHtml"></div>
              <div
                v-if="volcanoExactCoords"
                class="flex items-center justify-between gap-2 text-[11px] text-[#575B58] px-0.5"
              >
                <span class="inline-flex items-center gap-1">
                  <span>Koordinat katalog PVMBG</span>
                  <span
                    class="ms-icon !text-[14px] text-[#575B58] cursor-help"
                    title="Titik lokasi dan jarak dihitung langsung dari koordinat katalog resmi API MAGMA Indonesia, PVMBG."
                    aria-label="Informasi koordinat katalog PVMBG"
                  >
                    info
                  </span>
                </span>
                <span class="font-mono tabular-nums text-ink">{{ volcanoExactCoords }}</span>
              </div>
            </div>

            <div v-if="volcano.profile" class="space-y-1">
              <h3 class="font-bold text-ink">Profil Singkat</h3>
              <p class="text-slatex leading-relaxed whitespace-normal">{{ volcano.profile }}</p>
            </div>

            <div v-if="volcano.hazards?.length" class="space-y-1.5">
              <h3 class="font-bold text-ink">Ancaman Utama</h3>
              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="hz in volcano.hazards"
                  :key="hz"
                  class="px-2.5 py-1 rounded-lg bg-paper border border-hairline text-[12px] font-medium text-ink"
                >
                  {{ hz }}
                </span>
              </div>
            </div>

            <!-- Riwayat Letusan (VEN) — Vertical Timeline -->
            <div class="space-y-2 pt-2 border-t border-hairline">
              <h3 class="font-bold text-ink">Riwayat Letusan (VEN)</h3>
              <div
                v-if="timelineVenHistory.length"
                class="relative border-l-2 border-hairline pl-3.5 space-y-3 ml-1"
              >
                <div v-for="(h, idx) in timelineVenHistory" :key="h.date + idx" class="relative">
                  <span
                    class="absolute -left-[19px] top-1 w-2 h-2 rounded-full bg-[#B54708] ring-2 ring-white"
                  ></span>
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-mono text-[11px] font-semibold text-slatex tabular-nums">
                      {{ h.date }}
                    </span>
                    <span
                      class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FFF4E6] text-[#B54708]"
                    >
                      VEN
                    </span>
                  </div>
                  <p class="text-xs text-ink leading-relaxed mt-0.5 whitespace-normal">
                    {{ h.desc }}
                  </p>
                </div>
              </div>
              <p v-else class="text-xs text-slatex leading-relaxed">
                Belum ada catatan letusan (VEN) terbaru pada periode pemantauan ini.
              </p>
            </div>

            <!-- Rekam Jejak VAR — Vertical Timeline (Live API /api/v2/volcano/var/:code) -->
            <div class="space-y-2 pt-2 border-t border-hairline">
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-bold text-ink">Rekam Jejak VAR</h3>
                <span
                  v-if="varHistoryState?.loading"
                  class="text-[11px] text-basalt-dark font-medium"
                >
                  Memuat riwayat...
                </span>
              </div>

              <div
                v-if="timelineVarHistory.length"
                class="relative border-l-2 border-hairline pl-3.5 space-y-3 ml-1"
              >
                <div
                  v-for="(vh, idx) in timelineVarHistory"
                  :key="(vh.noticeNumber || vh.date) + idx"
                  class="relative"
                >
                  <span
                    class="absolute -left-[19px] top-1 w-2 h-2 rounded-full ring-2 ring-white"
                    :style="{ background: levelMeta(vh.levelNum).hex }"
                  ></span>
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-mono text-[11px] font-semibold text-slatex tabular-nums">
                      {{ vh.date }}
                    </span>
                    <span
                      class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded"
                      :style="{
                        background: levelMeta(vh.levelNum).bg,
                        color: levelMeta(vh.levelNum).hex,
                      }"
                    >
                      {{ vh.status }}
                    </span>
                  </div>
                  <p class="text-xs text-ink leading-relaxed mt-0.5 whitespace-normal">
                    {{ vh.note }}
                  </p>
                </div>
              </div>
              <p v-else-if="!varHistoryState?.loading" class="text-xs text-slatex leading-relaxed">
                Belum ada arsip laporan VAR tambahan yang tersedia.
              </p>
            </div>
          </div>

          <!-- ================================================= -->
          <!-- TAB 4: HOAKS                                      -->
          <!-- ================================================= -->
          <div v-else-if="activeTab === 'hoaks'" class="space-y-3 text-[13px]">
            <template v-if="volcano.hoaxAlerts?.length">
              <div
                v-for="(al, idx) in volcano.hoaxAlerts"
                :key="al.letter_number + idx"
                class="space-y-2.5 pb-3 border-b border-hairline"
              >
                <div
                  class="flex items-center justify-between gap-2 text-[11px] font-mono text-lvl4 font-bold"
                >
                  <span>Surat {{ al.letter_number }}</span>
                  <span>{{ al.date }}</span>
                </div>
                <div class="font-bold text-ink leading-snug whitespace-normal">{{ al.title }}</div>

                <div
                  class="p-2.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] space-y-1 text-[12px]"
                >
                  <div class="font-bold text-lvl4 inline-flex items-center gap-1">
                    <span class="ms-icon !text-[15px]" aria-hidden="true">cancel</span>
                    <span>Isu Beredar</span>
                  </div>
                  <p class="text-ink leading-relaxed whitespace-normal">{{ al.claim }}</p>
                </div>

                <div
                  class="p-2.5 rounded-xl bg-basalt-soft border border-basalt/25 space-y-1 text-[12px]"
                >
                  <div class="font-bold text-basalt-dark inline-flex items-center gap-1">
                    <span class="ms-icon !text-[15px]" aria-hidden="true">check_circle</span>
                    <span>Fakta Resmi PVMBG</span>
                  </div>
                  <p class="text-ink leading-relaxed whitespace-normal">{{ al.fact }}</p>
                </div>

                <button
                  type="button"
                  class="w-full h-9 rounded-[10px] bg-basalt hover:brightness-95 text-zinc-900 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  @click="store.openPressModal(volcano.ga_code, idx)"
                >
                  <span class="ms-icon !text-[17px]" aria-hidden="true">share</span>
                  <span>Salin Klarifikasi WA</span>
                </button>
              </div>
            </template>

            <template v-else>
              <div
                class="p-3 rounded-xl bg-basalt-soft/60 border border-basalt/20 text-[12.5px] text-basalt-dark font-semibold flex items-center gap-1.5"
              >
                <span class="ms-icon !text-[18px]" aria-hidden="true">verified</span>
                <span>Belum ada klarifikasi hoaks aktif untuk gunung ini.</span>
              </div>

              <div class="grid grid-cols-3 gap-2 text-[12px]">
                <div class="p-2.5 rounded-xl bg-paper border border-hairline">
                  <div class="text-[10.5px] text-slatex">Level</div>
                  <div class="font-bold mt-0.5 leading-snug" :style="{ color: vMeta.hex }">
                    L{{ volcano.ga_status }} {{ vLevelWord }}
                  </div>
                </div>
                <div class="p-2.5 rounded-xl bg-paper border border-hairline">
                  <div class="text-[10.5px] text-slatex">Radius</div>
                  <div class="font-bold text-ink mt-0.5 leading-snug tabular-nums">
                    {{ volcano.radiusKm ? formatRadiusLabel(volcano.radiusKm) : 'Sesuai VAR' }}
                  </div>
                </div>
                <div class="p-2.5 rounded-xl bg-paper border border-hairline">
                  <div class="text-[10.5px] text-slatex">Angin</div>
                  <div class="font-bold text-ink mt-0.5 leading-snug">
                    {{ volcano.windDirLabel || 'Variatif' }}
                  </div>
                </div>
              </div>
            </template>
          </div>
        </div>

        <!-- Footer Aksi Bersih (Bagikan WhatsApp + Lihat Simulasi 3D + Safe-Area HP) -->
        <div
          class="px-4 pt-2.5 ps-safe-pb border-t border-hairline bg-white shrink-0 flex flex-col gap-1.5"
        >
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="flex-1 min-h-[44px] px-2.5 rounded-xl bg-[#FEBC2C] hover:brightness-95 text-zinc-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              @click="store.openShareModal(volcano.ga_code)"
            >
              <span class="ms-icon !text-[18px]" aria-hidden="true">share</span>
              <span>Bagikan WhatsApp</span>
            </button>
            <button
              type="button"
              class="flex-1 min-h-[44px] px-2.5 rounded-xl border border-basalt text-basalt-dark bg-basalt-soft/60 hover:bg-basalt-soft text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Buka ilustrasi edukasi 3D gunung ini"
              @click="openVolcanoSimulation"
            >
              <span class="ms-icon !text-[18px]" aria-hidden="true">view_in_ar</span>
              <span>Lihat Simulasi 3D</span>
            </button>
          </div>
          <div v-if="isCompactViewport" class="text-[10px] text-slatex text-center leading-tight">
            MAGMA Indonesia, PVMBG
            <template v-if="volcano.laporan_terakhir?.noticenumber">
              · VAR #{{ volcano.laporan_terakhir.noticenumber }}
            </template>
            · Bukan kanal peringatan resmi PVMBG.
          </div>
        </div>
      </template>

      <!-- ========================================================= -->
      <!-- MODE 2: DETAIL GEMPA TERPILIH (/api/v2/earthquake-tsunami)-->
      <!-- ========================================================= -->
      <template v-else-if="mode === 'earthquake' && earthquake">
        <div class="px-4 py-3 border-b border-hairline shrink-0 space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="text-[11px] font-semibold text-basalt-dark">Gempa terpilih</div>
              <h2
                class="text-[20px] 2xl:text-[22px] font-extrabold text-ink leading-snug whitespace-normal mt-0.5"
              >
                {{ earthquake.area || earthquake.lokasi || earthquake.title }}
              </h2>
            </div>
            <button
              type="button"
              aria-label="Tutup panel detail gempa"
              data-tip="Tutup panel"
              class="ps-btn-tip ps-btn-tip--bottom-right w-8 h-8 rounded-[10px] border border-hairline hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
              @click="closeDetail"
            >
              <span class="ms-icon !text-[19px]" aria-hidden="true">close</span>
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-[12.5px]">
            <span
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md font-bold tabular-nums border"
              :style="{
                background: eqMagStyle.bg,
                color: eqMagStyle.color,
                borderColor: eqMagStyle.border,
              }"
            >
              <span class="ms-icon !text-[17px]" aria-hidden="true">monitor_heart</span>
              <span>{{
                earthquake.magnitude !== null ? `M ${earthquake.magnitude}` : 'Gempa'
              }}</span>
            </span>
            <span
              v-if="earthquake.intensity"
              class="text-basalt-dark bg-basalt-soft px-2 py-0.5 rounded-md font-semibold text-[12px]"
            >
              {{ earthquake.intensity }}
            </span>
          </div>

          <div class="grid grid-cols-3 gap-2 text-[12px]">
            <div class="p-2 rounded-xl bg-paper border border-hairline">
              <div class="text-[10.5px] text-slatex">Kedalaman</div>
              <div class="font-bold text-ink tabular-nums mt-0.5">
                {{ earthquake.depthKm !== null ? `${earthquake.depthKm} km` : '—' }}
              </div>
            </div>
            <div class="p-2 rounded-xl bg-paper border border-hairline col-span-2">
              <div class="text-[10.5px] text-slatex">Waktu &amp; Koordinat</div>
              <div class="font-semibold text-ink tabular-nums leading-snug mt-0.5">
                {{ earthquake.datetime || '—' }}
              </div>
              <div v-if="eqCoords" class="font-mono text-[10.5px] text-slatex tabular-nums">
                {{ eqCoords }}
              </div>
            </div>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto thin-scroll px-4 py-3.5 space-y-3.5 text-[13px]">
          <p class="text-[13.5px] text-ink leading-relaxed whitespace-normal">
            <template v-if="earthquake.magnitude !== null">
              Gempa bermagnitudo
              <strong class="tabular-nums">{{ earthquake.magnitude }}</strong> di wilayah
              <strong>{{ earthquake.keterangan || earthquake.area }}</strong>.
            </template>
            <template v-else>
              Gempa bumi di wilayah
              <strong>{{ earthquake.keterangan || earthquake.area }}</strong>.
            </template>
          </p>

          <div
            class="p-2.5 rounded-xl border text-[13px] font-bold"
            :class="
              earthquake.tsunamiPotential
                ? 'bg-[#FEF3F2] border-[#FECDCA] text-lvl4'
                : 'bg-paper border-hairline text-ink'
            "
          >
            {{ earthquake.tsunamiStatus || 'Tidak berpotensi tsunami.' }}
          </div>

          <div
            v-if="earthquake.nearestVolcano && earthquake.nearestVolcano.distanceKm < 300"
            class="p-3 rounded-xl bg-basalt-soft/60 border border-basalt/20 flex items-center justify-between gap-2 text-[12.5px]"
          >
            <span class="text-ink">
              Dekat <strong>G. {{ earthquake.nearestVolcano.name }}</strong> (<span
                class="tabular-nums"
                >± {{ earthquake.nearestVolcano.distanceKm }} km</span
              >)
            </span>
            <button
              type="button"
              class="text-basalt-dark font-bold hover:underline shrink-0 cursor-pointer"
              @click="store.selectVolcano(earthquake.nearestVolcano.code, true)"
            >
              Lihat gunung
            </button>
          </div>

          <div class="space-y-1.5">
            <h3 class="text-[13px] font-bold text-ink">Analisis Geologi PVMBG</h3>
            <div
              v-if="earthquake.geologicalAnalysis"
              class="p-3 rounded-xl bg-paper border border-hairline space-y-1.5"
            >
              <p
                class="text-[12.5px] text-ink leading-relaxed whitespace-pre-line"
                :class="!expandedEqAnalysis && isEqAnalysisLong ? 'line-clamp-4' : ''"
              >
                {{ earthquake.geologicalAnalysis }}
              </p>
              <button
                v-if="isEqAnalysisLong"
                type="button"
                class="text-[12px] font-semibold text-basalt-dark hover:underline cursor-pointer"
                @click="expandedEqAnalysis = !expandedEqAnalysis"
              >
                {{ expandedEqAnalysis ? 'Tutup' : 'Baca selengkapnya' }}
              </button>
            </div>
            <p v-else class="italic text-slatex text-[12.5px]">
              Analisis geologi belum tersedia untuk kejadian ini.
            </p>
          </div>
        </div>
        <!-- Bar Aksi Bawah Gempa (+ Simulasi 3D & Safe-Area HP) -->
        <div
          class="px-4 pt-2.5 ps-safe-pb border-t border-hairline bg-white shrink-0 flex flex-col gap-1.5"
        >
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="flex-1 min-h-[44px] px-2.5 rounded-xl bg-[#FEBC2C] hover:brightness-95 text-zinc-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Buka ilustrasi edukasi 3D gempa bumi ini"
              @click="openEarthquakeSimulation"
            >
              <span class="ms-icon !text-[18px]" aria-hidden="true">view_in_ar</span>
              <span>Lihat Simulasi 3D</span>
            </button>
            <button
              type="button"
              class="min-h-[44px] px-3 rounded-xl border border-hairline hover:bg-paper text-ink text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
              title="Pusatkan episenter gempa di peta"
              @click="
                () => {
                  if (isCompactViewport) mobileSnap = 'compact'
                  store.selectEarthquake(earthquake, true)
                }
              "
            >
              <span class="ms-icon !text-[18px] text-basalt-dark" aria-hidden="true"
                >my_location</span
              >
              <span>Fokus Peta</span>
            </button>
          </div>
          <div v-if="isCompactViewport" class="text-[10px] text-slatex text-center leading-tight">
            Sumber: MAGMA Indonesia, PVMBG · Bukan kanal peringatan resmi PVMBG.
          </div>
        </div>
      </template>

      <!-- ========================================================= -->
      <!-- MODE 3: DETAIL GERAKAN TANAH (/api/v2/ground-movement)    -->
      <!-- ========================================================= -->
      <template v-else-if="mode === 'landslide' && landslide">
        <!-- 1. Header Panel -->
        <div class="px-4 py-3 border-b border-hairline shrink-0 space-y-1.5">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[10.5px] font-bold tracking-wide"
                >
                  <span class="ms-icon !text-[14px]" aria-hidden="true">landslide</span>
                  <span>LAPORAN GERAKAN TANAH</span>
                </span>
                <span
                  v-if="landslide.category && landslide.category !== 'Laporan Gerakan Tanah'"
                  class="text-[10.5px] font-semibold text-slatex bg-paper px-2 py-0.5 rounded-md border border-hairline"
                >
                  {{ landslide.category }}
                </span>
              </div>
              <h2 class="text-lg font-extrabold text-[#1C1F1D] leading-snug whitespace-normal">
                {{ landslide.shortLocation || landslide.region || landslide.title }}
              </h2>
            </div>
            <button
              type="button"
              aria-label="Tutup panel detail gerakan tanah"
              data-tip="Tutup panel"
              class="ps-btn-tip ps-btn-tip--bottom-right w-8 h-8 rounded-[10px] border border-hairline hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
              @click="closeDetail"
            >
              <span class="ms-icon !text-[19px]" aria-hidden="true">close</span>
            </button>
          </div>

          <div
            class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#575B58] leading-snug"
          >
            <span v-if="landslide.province" class="inline-flex items-center gap-1">
              <span class="ms-icon !text-[14px]" aria-hidden="true">location_on</span>
              <span>{{ landslide.province }}</span>
            </span>
            <span
              v-if="landslide.province && landslideCoords"
              class="text-hairline"
              aria-hidden="true"
              >·</span
            >
            <span v-if="landslideCoords" class="font-mono text-[11px] tabular-nums">
              {{ landslideCoords }}
            </span>
            <span
              v-if="(landslide.province || landslideCoords) && landslide.datetime"
              class="text-hairline"
              aria-hidden="true"
              >·</span
            >
            <span v-if="landslide.datetime" class="inline-flex items-center gap-1 tabular-nums">
              <span class="ms-icon !text-[14px]" aria-hidden="true">calendar_today</span>
              <span>{{ landslide.datetime }}</span>
            </span>
          </div>
        </div>

        <!-- Scrollable Body -->
        <div class="flex-1 overflow-y-auto thin-scroll px-4 py-3.5 space-y-3.5">
          <!-- 2. Judul Resmi Laporan PVMBG -->
          <div class="p-3 rounded-xl bg-paper border border-hairline space-y-1">
            <div class="flex items-center gap-1.5 text-[11px] font-bold text-slatex">
              <span class="ms-icon !text-[15px] text-[#B45309]" aria-hidden="true"
                >description</span
              >
              <span>Judul Laporan</span>
            </div>
            <p class="text-[13px] font-semibold text-[#1C1F1D] leading-snug whitespace-normal">
              {{ landslideTitle }}
            </p>
            <div
              v-if="landslideAuthor || landslide.reportNumber"
              class="text-[11px] text-slatex pt-0.5"
            >
              <span v-if="landslideAuthor"
                >Pelapor: <strong class="text-ink">{{ landslideAuthor }}</strong></span
              >
              <span v-if="landslideAuthor && landslide.reportNumber"> · </span>
              <span v-if="landslide.reportNumber" class="font-mono">{{
                landslide.reportNumber
              }}</span>
            </div>
          </div>

          <!-- 3. Blok Isi Laporan Resmi (Bebas Terpotong Mati) -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-[13px] font-bold text-[#1C1F1D]">Isi Laporan Resmi PVMBG</h3>
              <span
                v-if="landslideDetailState?.loading"
                class="inline-flex items-center gap-1 text-[11px] text-basalt-dark font-medium"
              >
                <span class="ms-icon !text-[14px] animate-spin" aria-hidden="true"
                  >progress_activity</span
                >
                <span>Memuat teks utuh...</span>
              </span>
            </div>
            <div v-if="landslideDescription" class="space-y-1.5">
              <p
                class="text-[13px] leading-relaxed text-[#1C1F1D] whitespace-pre-line"
                :class="!expandedLsDesc && isLsDescLong ? 'line-clamp-5' : ''"
              >
                {{ landslideDescription }}
              </p>
              <button
                v-if="isLsDescLong"
                type="button"
                class="inline-flex items-center gap-1 text-xs font-semibold text-basalt-dark hover:underline cursor-pointer"
                @click="expandedLsDesc = !expandedLsDesc"
              >
                <span>{{ expandedLsDesc ? 'Ringkas teks' : 'Baca teks utuh' }}</span>
                <span class="ms-icon !text-[16px]" aria-hidden="true">
                  {{ expandedLsDesc ? 'expand_less' : 'expand_more' }}
                </span>
              </button>
            </div>
            <p v-else class="text-xs italic text-slatex">
              Ringkasan laporan belum tersedia dari API PVMBG.
            </p>
          </div>

          <!-- 4a. Kondisi Geologi / Kerentanan (Kondisional) -->
          <div v-if="landslideGeological" class="pt-3 border-t border-[#E2E0D8] space-y-1.5">
            <h3 class="text-[13px] font-bold text-[#1C1F1D]">Kondisi Geologi &amp; Kerentanan</h3>
            <p class="text-[13px] leading-relaxed text-[#1C1F1D] whitespace-pre-line">
              {{ landslideGeological }}
            </p>
          </div>

          <!-- 4b. Dampak Kejadian (Kondisional) -->
          <div v-if="landslideImpact" class="pt-3 border-t border-[#E2E0D8] space-y-1.5">
            <h3 class="text-[13px] font-bold text-[#1C1F1D]">Dampak Kejadian</h3>
            <p class="text-[13px] leading-relaxed text-[#1C1F1D] whitespace-pre-line">
              {{ landslideImpact }}
            </p>
          </div>

          <!-- 4c. Rekomendasi Resmi PVMBG (Kondisional) -->
          <div v-if="landslideRecommendations" class="pt-3 border-t border-[#E2E0D8] space-y-1.5">
            <h3 class="text-[13px] font-bold text-[#1C1F1D]">Rekomendasi Resmi PVMBG</h3>
            <p
              class="text-[13px] leading-relaxed text-[#1C1F1D] whitespace-pre-line"
              :class="!expandedLsRec && isLsRecLong ? 'line-clamp-5' : ''"
            >
              {{ landslideRecommendations }}
            </p>
            <button
              v-if="isLsRecLong"
              type="button"
              class="inline-flex items-center gap-1 text-xs font-semibold text-basalt-dark hover:underline cursor-pointer"
              @click="expandedLsRec = !expandedLsRec"
            >
              <span>{{ expandedLsRec ? 'Ringkas rekomendasi' : 'Baca teks utuh' }}</span>
              <span class="ms-icon !text-[16px]" aria-hidden="true">
                {{ expandedLsRec ? 'expand_less' : 'expand_more' }}
              </span>
            </button>
          </div>

          <!-- 4d. Lampiran Foto Resmi PVMBG (Kondisional) -->
          <div v-if="landslidePhotos.length" class="pt-3 border-t border-[#E2E0D8] space-y-2">
            <h3 class="text-[13px] font-bold text-[#1C1F1D]">
              Dokumentasi Lapangan PVMBG ({{ landslidePhotos.length }})
            </h3>
            <div class="grid grid-cols-1 gap-2">
              <button
                v-for="(photo, idx) in landslidePhotos.slice(0, 4)"
                :key="photo"
                type="button"
                class="group relative w-full aspect-video rounded-xl overflow-hidden border border-hairline bg-paper cursor-pointer"
                :aria-label="`Perbesar foto lapangan ${idx + 1}`"
                @click="lsLightboxUrl = photo"
              >
                <img
                  :src="photo"
                  :alt="`Dokumentasi gerakan tanah ${landslide.shortLocation || ''} (${idx + 1})`"
                  class="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  loading="lazy"
                />
                <span
                  class="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-ink/75 text-white text-[10.5px] font-semibold inline-flex items-center gap-1"
                >
                  <span class="ms-icon !text-[14px]" aria-hidden="true">open_in_full</span>
                  <span>Perbesar</span>
                </span>
              </button>
            </div>
          </div>
        </div>

        <!-- 5. Bar Aksi Bawah (+ Bagikan WA, Simulasi 3D, Fokus Peta & Safe-Area HP) -->
        <div
          class="px-4 pt-2.5 ps-safe-pb border-t border-hairline bg-white shrink-0 flex flex-col gap-1.5"
        >
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="flex-1 min-h-[44px] px-2 rounded-xl bg-[#FEBC2C] hover:brightness-95 text-zinc-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              @click="copyLandslideWhatsApp"
            >
              <span class="ms-icon !text-[17px]" aria-hidden="true">
                {{ lsCopiedJustNow ? 'check' : 'share' }}
              </span>
              <span>{{ lsCopiedJustNow ? 'Tersalin' : 'Bagikan WA' }}</span>
            </button>
            <button
              type="button"
              class="flex-1 min-h-[44px] px-2 rounded-xl border border-basalt text-basalt-dark bg-basalt-soft/60 hover:bg-basalt-soft text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Buka ilustrasi edukasi 3D gerakan tanah ini"
              @click="openLandslideSimulation"
            >
              <span class="ms-icon !text-[17px]" aria-hidden="true">view_in_ar</span>
              <span>Simulasi 3D</span>
            </button>
            <button
              type="button"
              aria-label="Pusatkan titik gerakan tanah di peta"
              title="Pusatkan titik gerakan tanah di peta"
              class="w-11 min-h-[44px] rounded-xl border border-hairline hover:bg-paper text-basalt-dark inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              @click="
                () => {
                  if (isCompactViewport) mobileSnap = 'compact'
                  store.focusLandslideOnMap(landslide)
                }
              "
            >
              <span class="ms-icon !text-[18px]" aria-hidden="true">my_location</span>
            </button>
          </div>
          <div v-if="isCompactViewport" class="text-[10px] text-slatex text-center leading-tight">
            Sumber: MAGMA Indonesia, PVMBG · Bukan kanal peringatan resmi PVMBG.
          </div>
        </div>
      </template>
    </component>
  </Transition>

  <!-- Lightbox Modal for Official Landslide Documentation Photo -->
  <div
    v-if="lsLightboxUrl && landslide"
    role="dialog"
    aria-modal="true"
    :aria-label="`Dokumentasi gerakan tanah ${landslide.shortLocation || ''}`"
    class="fixed inset-0 z-50 bg-ink/80 backdrop-blur-xs flex items-center justify-center p-4"
    @click.self="lsLightboxUrl = ''"
  >
    <div
      class="max-w-3xl w-full rounded-2xl bg-white overflow-hidden shadow-float border border-hairline"
    >
      <div class="px-4 py-3 border-b border-hairline flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-sm font-bold text-ink truncate">
            {{ landslide.shortLocation || landslide.title }}
          </div>
          <div class="text-[11px] text-slatex tabular-nums">
            {{ landslide.datetime || 'Dokumentasi resmi PVMBG' }} · Sumber: MAGMA Indonesia, PVMBG
          </div>
        </div>
        <button
          type="button"
          aria-label="Tutup pratinjau foto"
          title="Tutup"
          class="w-8 h-8 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
          @click="lsLightboxUrl = ''"
        >
          <span class="ms-icon !text-[20px]" aria-hidden="true">close</span>
        </button>
      </div>
      <div class="bg-[#181A19] flex items-center justify-center max-h-[75vh] overflow-hidden">
        <img
          :src="lsLightboxUrl"
          :alt="`Foto penuh gerakan tanah ${landslide.shortLocation || ''}`"
          class="max-w-full max-h-[75vh] object-contain"
        />
      </div>
    </div>
  </div>

  <!-- Simple Lightbox Modal for Official Visual / CCTV Image -->
  <div
    v-if="lightboxOpen && activeVisual && volcano"
    role="dialog"
    aria-modal="true"
    :aria-label="`Visual resmi Gunung ${volcano.ga_nama_gapi}`"
    class="fixed inset-0 z-50 bg-ink/80 backdrop-blur-xs flex items-center justify-center p-4"
    @click.self="lightboxOpen = false"
  >
    <div
      class="max-w-3xl w-full rounded-2xl bg-white overflow-hidden shadow-float border border-hairline"
    >
      <div class="px-4 py-3 border-b border-hairline flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-sm font-bold text-ink truncate">
            Gunung {{ volcano.ga_nama_gapi }} · {{ activeVisual.label }}
          </div>
          <div class="text-[11px] text-slatex tabular-nums">
            {{
              activeVisual.capturedAt
                ? formatCapturedAt(activeVisual.capturedAt)
                : 'Visual resmi PVMBG'
            }}
            · Sumber: MAGMA Indonesia, PVMBG
          </div>
        </div>
        <button
          type="button"
          aria-label="Tutup pratinjau gambar penuh"
          title="Tutup"
          class="w-8 h-8 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
          @click="lightboxOpen = false"
        >
          <span class="ms-icon !text-[20px]" aria-hidden="true">close</span>
        </button>
      </div>
      <div class="bg-[#181A19] flex items-center justify-center max-h-[75vh] overflow-hidden">
        <img
          :src="activeVisual.url"
          :alt="`Visual penuh ${activeVisual.label} Gunung ${volcano.ga_nama_gapi}`"
          referrerpolicy="no-referrer"
          class="max-w-full max-h-[75vh] object-contain"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail-panel-enter-active,
.detail-panel-leave-active {
  transition:
    opacity 220ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform, opacity;
}

.detail-panel-enter-from,
.detail-panel-leave-to {
  opacity: 0;
  transform: translate3d(0, 12px, 0);
}

@media (min-width: 1024px) {
  .detail-panel-enter-from,
  .detail-panel-leave-to {
    transform: translate3d(18px, 0, 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .detail-panel-enter-active,
  .detail-panel-leave-active {
    transition: none;
  }
}
</style>
