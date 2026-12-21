<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import DeveloperRosterSection from '@/shared/components/DeveloperRosterSection.vue'
import LightweightDemoVideo from '@/shared/components/LightweightDemoVideo.vue'
import AboutHeroDiorama3D from '@/features/about/components/AboutHeroDiorama3D.vue'

const router = useRouter()

const ECOSYSTEM_PILLARS = [
  {
    code: '01',
    category: 'ZONA LOKASI',
    telemetryLabel: 'DETEKSI ZONA & JARAK',
    ctaLabel: 'Buka Cek Lokasi',
    routeName: 'home',
    title: 'Beranda & Cek Zona Lokasi',
    summary: 'Cari desa atau deteksi GPS untuk mengukur jarak ke gunung api terdekat.',
    schematicTitle: 'SKEMA 01 | JARAK & ZONA KRB',
    video: '/videos/clip-beranda.webm',
    poster: '/videos/clip-beranda.png',
    schematicSvg: `
      <svg viewBox="0 0 320 144" class="w-full h-40 sm:h-44 text-[#B45309]" aria-hidden="true">
        <circle cx="96" cy="72" r="52" fill="#FEBC2C" fill-opacity="0.12" stroke="currentColor" stroke-width="1.2" stroke-dasharray="4 4"/>
        <circle cx="96" cy="72" r="30" fill="#B45309" fill-opacity="0.16" stroke="#B45309" stroke-width="1.3"/>
        <polygon points="96,58 85,80 107,80" fill="#B45309"/>
        <line x1="96" y1="72" x2="238" y2="52" stroke="#18181B" stroke-width="1.5" stroke-dasharray="3 3"/>
        <circle cx="238" cy="52" r="5.5" fill="#FEBC2C" stroke="#92400E" stroke-width="1.4"/>
        <circle cx="238" cy="52" r="13" fill="none" stroke="#B45309" stroke-width="1.2"/>
        <text x="142" y="48" font-family="JetBrains Mono, monospace" font-size="9" fill="#92400E">JARAK FAKTUAL</text>
        <text x="206" y="80" font-family="JetBrains Mono, monospace" font-size="9" fill="#18181B">TITIK WARGA</text>
      </svg>
    `,
  },
  {
    code: '02',
    category: 'PANTAUAN MULTI-BAHAYA',
    telemetryLabel: 'PETA MULTI-BAHAYA',
    ctaLabel: 'Buka Peta Pantauan',
    routeName: 'information',
    title: 'Peta & Pantauan Multi-Bahaya',
    summary: 'Pantau status Level I–IV, radius KRB PVMBG, gempa, dan laporan VAR.',
    schematicTitle: 'SKEMA 02 | PETA & LAPORAN VAR',
    video: '/videos/clip-peta.webm',
    poster: '/videos/clip-peta.png',
    schematicSvg: `
      <svg viewBox="0 0 320 144" class="w-full h-40 sm:h-44 text-[#B45309]" aria-hidden="true">
        <rect x="28" y="18" width="264" height="108" rx="14" fill="#FAFAF9" stroke="#D6D3D1" stroke-width="1.2"/>
        <circle cx="122" cy="72" r="28" fill="#EA580C" fill-opacity="0.15" stroke="#EA580C" stroke-width="1.4" stroke-dasharray="3 3"/>
        <circle cx="122" cy="72" r="6.5" fill="#EA580C"/>
        <circle cx="220" cy="52" r="5.5" fill="#FEBC2C" stroke="#92400E" stroke-width="1.4"/>
        <circle cx="220" cy="52" r="13" fill="none" stroke="#B45309" stroke-width="1.2"/>
        <text x="76" y="112" font-family="JetBrains Mono, monospace" font-size="9" fill="#9A3412">RADIUS REKOMENDASI</text>
        <text x="186" y="34" font-family="JetBrains Mono, monospace" font-size="9" fill="#92400E">EPISENTER GEMPA</text>
      </svg>
    `,
  },
  {
    code: '03',
    category: 'EDUKASI INTERAKTIF 3D',
    telemetryLabel: 'DIORAMA 3D & TAS SIAGA',
    ctaLabel: 'Buka Edukasi 3D',
    routeName: 'education-simulation',
    title: 'Edukasi Kebencanaan 3D Interaktif',
    summary: 'Jelajahi diorama geologi 3D dan panduan perlengkapan Tas Siaga 72 Jam.',
    schematicTitle: 'SKEMA 03 | SIMULASI & TAS SIAGA 3D',
    video: '/videos/clip-simulasi-3d.webm',
    poster: '/videos/clip-simulasi-3d.png',
    variants: [
      {
        id: 'simulasi',
        label: 'Simulasi 3D',
        video: '/videos/clip-simulasi-3d.webm',
        poster: '/videos/clip-simulasi-3d.png',
      },
      {
        id: 'tas-siaga',
        label: 'Tas Siaga 3D',
        video: '/videos/clip-tas-siaga-3d.webm',
        poster: '/videos/clip-tas-siaga-3d.png',
      },
    ],
    schematicSvg: `
      <svg viewBox="0 0 320 144" class="w-full h-40 sm:h-44 text-[#B45309]" aria-hidden="true">
        <polygon points="160,18 72,102 160,124 248,102" fill="#FEBC2C" fill-opacity="0.18" stroke="#B45309" stroke-width="1.4" stroke-linejoin="round"/>
        <line x1="160" y1="18" x2="160" y2="124" stroke="#B45309" stroke-width="1.2"/>
        <circle cx="160" cy="74" r="12" fill="#FEBC2C" fill-opacity="0.45" stroke="#92400E" stroke-width="1.3"/>
        <text x="208" y="46" font-family="JetBrains Mono, monospace" font-size="9" fill="#92400E">180 ISTILAH</text>
        <text x="58" y="50" font-family="JetBrains Mono, monospace" font-size="9" fill="#18181B">TUR 3D INTERAKTIF</text>
      </svg>
    `,
  },
  {
    code: '04',
    category: 'KOORDINASI DARURAT',
    telemetryLabel: 'RUTE & TITIK KUMPUL',
    ctaLabel: 'Buka Jalur Evakuasi',
    routeName: 'evacuation',
    title: 'Evakuasi & Koordinasi Darurat',
    summary: 'Temukan rute titik kumpul terverifikasi, panggilan 112, dan akses offline.',
    schematicTitle: 'SKEMA 04 | RUTE TITIK KUMPUL',
    video: '/videos/clip-evakuasi.webm',
    poster: '/videos/clip-evakuasi.png',
    schematicSvg: `
      <svg viewBox="0 0 320 144" class="w-full h-40 sm:h-44 text-[#B45309]" aria-hidden="true">
        <circle cx="82" cy="74" r="42" fill="#DC2626" fill-opacity="0.09" stroke="#DC2626" stroke-width="1.2" stroke-dasharray="3 3"/>
        <path d="M106 74 C144 74, 162 46, 228 46" fill="none" stroke="#B45309" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="234,46 224,41 224,51" fill="#B45309"/>
        <rect x="236" y="34" width="26" height="26" rx="8" fill="#FEBC2C" stroke="#92400E" stroke-width="1.3"/>
        <path d="M249 41v12M243 47h12" stroke="#18181B" stroke-width="2" stroke-linecap="round"/>
        <text x="198" y="78" font-family="JetBrains Mono, monospace" font-size="9" fill="#92400E">TITIK KUMPUL</text>
      </svg>
    `,
  },
]

const SECTION_NAV = [
  { id: 'tentang-hero', code: '01', label: 'Ringkasan' },
  { id: 'pilar-ekosistem', code: '02', label: 'Empat Pilar' },
  { id: 'prinsip-data', code: '03', label: 'Prinsip Data' },
  { id: 'tim-pengembang', code: '04', label: 'Tim Pengembang' },
]

const DATA_PRINCIPLES = [
  {
    code: '01',
    tag: 'DATA UTUH',
    icon: 'perisai-dokumen',
    title: 'Data Resmi Utuh',
    desc: 'Status level aktivitas dan rekomendasi PVMBG ditampilkan tanpa perubahan makna.',
  },
  {
    code: '02',
    tag: 'NO PREDIKSI',
    icon: 'kompas-grafik',
    title: 'Tanpa Prediksi & Skor',
    desc: 'Bebas prakiraan waktu letusan, sebaran abu, maupun skor risiko buatan.',
  },
  {
    code: '03',
    tag: 'FAKTUAL',
    icon: 'penggaris-jarak',
    title: 'Jarak & Zona Faktual',
    desc: 'Mengukur jarak ke puncak gunung dan zona KRB tanpa klaim absolut.',
  },
]

const activePillarIndex = ref(0)
const totalProgress = ref(0)
const localStepProgress = ref(0)
const activeEduVariantId = ref('simulasi')
const activeSectionId = ref('tentang-hero')
const currentPillar = computed(() => ECOSYSTEM_PILLARS[activePillarIndex.value])
const currentPillarMedia = computed(() => {
  const pillar = currentPillar.value
  if (Array.isArray(pillar.variants) && pillar.variants.length > 0) {
    const picked =
      pillar.variants.find((v) => v.id === activeEduVariantId.value) || pillar.variants[0]
    return {
      video: picked.video,
      poster: picked.poster,
      alt: `${pillar.title} — ${picked.label}`,
    }
  }
  return {
    video: pillar.video,
    poster: pillar.poster,
    alt: pillar.title,
  }
})

const RAIL_TICKS = Array.from({ length: 13 }, (_, i) => (i / 12) * 100)

const PILLAR_STATION_X = [0, 33.3, 66.6, 100]

function isRailTickPassed(tickPct) {
  return totalProgress.value * 100 >= tickPct - 0.01
}

function isRailStationPassed(idx) {
  const stationPct = PILLAR_STATION_X[idx]
  return idx === 0 || totalProgress.value * 100 >= stationPct - 0.01
}

function getCardProgress(idx) {
  if (window.innerWidth < 1024) return idx === activePillarIndex.value ? 1 : 0
  const total = ECOSYSTEM_PILLARS.length
  if (idx < activePillarIndex.value) return 1
  if (idx > activePillarIndex.value) return 0
  return Math.min(1, Math.max(0, totalProgress.value * total - idx))
}

let scrollRafId = 0
let scrollLockUntil = 0

const pillarSectionRef = ref(null)

function getPillarProgress() {
  const track = pillarSectionRef.value
  if (!track || typeof window === 'undefined') return -1
  // Mobile (<1024px): alur vertikal normal — tidak ada pemetaan scroll.
  if (window.innerWidth < 1024) return -1
  const rect = track.getBoundingClientRect()
  const viewportH = window.innerHeight || document.documentElement.clientHeight
  const travel = rect.height - viewportH
  if (travel <= 0) return -1
  const progress = -rect.top / travel
  return Math.min(1, Math.max(0, progress))
}

function updatePillarProgress() {
  const progress = getPillarProgress()
  if (progress < 0) return
  totalProgress.value = progress
  const nextIndex = Math.min(3, Math.floor(progress * 4))
  localStepProgress.value = Math.min(1, Math.max(0, progress * 4 - nextIndex))
  activePillarIndex.value = nextIndex
}

function updateScrollProgress() {
  scrollRafId = 0
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (Date.now() < scrollLockUntil) return

  updatePillarProgress()

  const els = SECTION_NAV.map((s) => document.getElementById(s.id)).filter(Boolean)
  if (!els.length) return

  const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24
  if (atBottom) {
    activeSectionId.value = SECTION_NAV[SECTION_NAV.length - 1].id
    return
  }

  const triggerY = window.scrollY + window.innerHeight * 0.45
  let nextId = SECTION_NAV[0].id
  for (let i = 0; i < els.length; i += 1) {
    const top = els[i].getBoundingClientRect().top + window.scrollY
    if (triggerY >= top) {
      nextId = SECTION_NAV[i].id
    }
  }
  activeSectionId.value = nextId
}

function jumpToPillar(idx) {
  if (typeof window === 'undefined') return
  const track = pillarSectionRef.value
  // Mobile (<1024px): alur vertikal normal — klik hanya mengganti pilar, tanpa gulir paksa.
  if (!track || window.innerWidth < 1024) {
    activePillarIndex.value = idx
    return
  }
  const viewportH = window.innerHeight || document.documentElement.clientHeight
  const travel = track.offsetHeight - viewportH
  if (travel <= 0) {
    activePillarIndex.value = idx
    return
  }
  const trackTop = track.getBoundingClientRect().top + window.scrollY
  // Titik stasiun: nol untuk 01, lalu 33,3% / 66,6% / 100% persis pada node rel.
  // Offset +2% memastikan indeks aktif jatuh tepat pada pilar target (geser 0 = pilar 1).
  const stationRatio = [0.02, 1 / 3 + 0.02, 2 / 3 + 0.02, 1][idx]
  const targetScrollY = trackTop + travel * stationRatio
  // Kunci pemetaan scroll selama gulir halus agar fase target tidak terlewati.
  scrollLockUntil = Date.now() + 900
  window.scrollTo({ top: Math.max(0, targetScrollY), behavior: 'smooth' })
  activePillarIndex.value = idx
  totalProgress.value = stationRatio
  localStepProgress.value = Math.min(1, Math.max(0, stationRatio * 4 - idx))
  window.setTimeout(() => {
    activePillarIndex.value = idx
  }, 950)
}

function onWindowScroll() {
  if (scrollRafId) return
  scrollRafId = window.requestAnimationFrame(updateScrollProgress)
}

function scrollToSection(id) {
  if (typeof document === 'undefined') return
  const el = document.getElementById(id)
  if (!el) return
  activeSectionId.value = id
  scrollLockUntil = Date.now() + 650
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

onMounted(() => {
  if (typeof window === 'undefined') return
  updateScrollProgress()
  window.addEventListener('scroll', onWindowScroll, { passive: true })
  window.addEventListener('resize', onWindowScroll, { passive: true })
})

onBeforeUnmount(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener('scroll', onWindowScroll)
  window.removeEventListener('resize', onWindowScroll)
  if (scrollRafId) {
    window.cancelAnimationFrame(scrollRafId)
    scrollRafId = 0
  }
})
</script>

<template>
  <div class="about-page bg-[#FAFAF9] text-[#181A19]">
    <!-- ===================================================================
         BAND 1: HERO 1 LAYAR PENUH & DIORAMA 3D INTERAKTIF
         =================================================================== -->
    <section
      id="tentang-hero"
      class="topo-canvas flex min-h-[100dvh] flex-col justify-center border-b border-zinc-200/80 pt-24 pb-14 sm:pt-28 lg:pt-20 lg:pb-20"
    >
      <div class="mx-auto w-full max-w-[84rem] px-4 sm:px-8">
        <div class="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-6">
          <div class="relative z-10 space-y-5 lg:col-span-5">
            <span
              class="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-[#FEF3C7] px-3.5 py-1.5 font-mono text-[11px] font-bold tracking-wider text-[#92400E] uppercase tabular-nums"
            >
              TENTANG MAGMA SPACE | PETA SIAGA
            </span>

            <h1
              class="font-heading text-balance text-3xl leading-[1.1] font-extrabold tracking-tight text-[#18181B] sm:text-4xl lg:text-[48px]"
            >
              Visualisasi Kebencanaan Geologi Indonesia
            </h1>

            <p class="text-pretty max-w-lg text-sm leading-relaxed text-[#57534E] sm:text-base">
              Platform web informasi kebencanaan geologi berbasis data terbuka
              <strong class="text-[#18181B]">MAGMA Indonesia, PVMBG</strong> untuk membantu warga
              memantau aktivitas gunung api, gempa bumi, tsunami, dan gerakan tanah secara cepat.
            </p>

            <div class="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-[#FEBC2C] px-6 text-xs font-bold text-[#18181B] shadow-xs transition hover:brightness-95 sm:text-sm"
                @click="scrollToSection('pilar-ekosistem')"
              >
                <span>Lihat Fitur Utama</span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12l7 7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                class="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-stone-200 bg-white px-6 text-xs font-semibold text-zinc-800 transition hover:bg-stone-50 sm:text-sm"
                @click="scrollToSection('tim-pengembang')"
              >
                Tim Pengembang
              </button>
            </div>

            <dl
              class="grid grid-cols-1 gap-3 border-t border-[#E7E5E4] pt-4 text-xs sm:grid-cols-3"
            >
              <div>
                <dt class="font-mono text-[10px] font-bold tracking-wider text-[#92400E] uppercase">
                  SUMBER DATA
                </dt>
                <dd class="mt-0.5 font-semibold text-[#18181B]">MAGMA Indonesia, PVMBG</dd>
              </div>
              <div>
                <dt class="font-mono text-[10px] font-bold tracking-wider text-[#92400E] uppercase">
                  CAKUPAN BAHAYA
                </dt>
                <dd class="mt-0.5 font-semibold text-[#18181B]">Gunung, Gempa, Tsunami, Longsor</dd>
              </div>
              <div>
                <dt class="font-mono text-[10px] font-bold tracking-wider text-[#92400E] uppercase">
                  AKSES PLATFORM
                </dt>
                <dd class="mt-0.5 font-semibold text-[#18181B]">
                  Web Responsif &amp; Mode Offline
                </dd>
              </div>
            </dl>
          </div>

          <div class="min-w-0 overflow-hidden lg:col-span-7">
            <AboutHeroDiorama3D />
          </div>
        </div>
      </div>
    </section>

    <!-- ===================================================================
         BAND 2: EMPAT PILAR UTAMA — PANGGUNG OBSERVATORIUM 1 LAYAR (STICKY SCROLL)
         =================================================================== -->
    <section
      id="pilar-ekosistem"
      ref="pillarSectionRef"
      class="relative mt-12 h-auto bg-[#FAFAF9] pt-4 lg:mt-20 lg:h-[340vh] lg:pt-8"
    >
      <div
        class="mx-auto flex w-full max-w-7xl flex-col overflow-hidden px-4 py-4 sm:px-8 lg:sticky lg:top-24 lg:h-[calc(100dvh-7rem)] lg:justify-between lg:gap-3"
      >
        <div
          class="flex shrink-0 flex-col justify-between gap-3 max-lg:pt-16 lg:flex-row lg:items-center"
        >
          <div>
            <span class="font-mono text-[10px] font-bold tracking-widest text-amber-800 uppercase"
              >INSTRUMEN MITIGASI</span
            >
            <h2
              class="mt-1 text-2xl leading-tight font-extrabold tracking-tight text-zinc-900 sm:text-[28px]"
            >
              Empat Pilar Peta Siaga
            </h2>
          </div>

          <!-- Cartographic Vernier Scroll Rail -->
          <div
            class="w-full shrink-0 select-none lg:w-[460px]"
            role="group"
            aria-label="Navigasi empat pilar"
          >
            <div class="relative flex h-9 items-center">
              <span
                aria-hidden="true"
                class="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-stone-200"
              ></span>

              <span
                v-for="tick in RAIL_TICKS"
                :key="tick"
                aria-hidden="true"
                class="absolute top-1/2 z-[1] w-px -translate-x-1/2 -translate-y-1/2 transition-colors duration-150"
                :class="isRailTickPassed(tick) ? 'h-2.5 bg-amber-600' : 'h-2 bg-stone-300'"
                :style="{ left: `${tick}%` }"
              ></span>

              <span
                aria-hidden="true"
                class="absolute top-1/2 left-0 z-[2] h-[2.5px] -translate-y-1/2 rounded-full bg-gradient-to-r from-amber-600 via-[#FEBC2C] to-amber-500 transition-[width] duration-100 ease-out motion-reduce:transition-none"
                :style="{ width: `${totalProgress * 100}%` }"
              ></span>

              <span
                aria-hidden="true"
                class="pointer-events-none absolute top-1/2 z-[3] -translate-x-1/2 -translate-y-1/2 transition-[left] duration-100 ease-out motion-reduce:transition-none"
                :style="{ left: `${totalProgress * 100}%` }"
              >
                <span
                  class="block h-3 w-3 rounded-full border-2 border-zinc-900 bg-[#FEBC2C] shadow-[0_0_0_4px_rgba(254,188,44,0.28)]"
                ></span>
              </span>

              <button
                v-for="(item, idx) in ECOSYSTEM_PILLARS"
                :key="item.code"
                type="button"
                class="absolute top-1/2 z-[4] inline-flex h-7 min-w-7 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full px-1 font-mono text-[11px] font-bold tabular-nums transition-all"
                :class="
                  isRailStationPassed(idx)
                    ? 'border border-zinc-900 bg-zinc-900 text-[#FEBC2C] shadow-xs'
                    : 'border border-stone-300 bg-white text-stone-500 hover:border-amber-500 hover:text-zinc-900'
                "
                :style="{ left: `${PILLAR_STATION_X[idx]}%` }"
                :aria-label="`Pilar ${item.code}: ${item.title}`"
                :aria-current="activePillarIndex === idx ? 'true' : undefined"
                @click="jumpToPillar(idx)"
              >
                {{ item.code }}
              </button>
            </div>
            <div
              class="mt-0.5 flex items-center justify-between font-mono text-[9px] font-semibold tracking-wider text-stone-400 uppercase"
              aria-hidden="true"
            >
              <span>Mulai</span>
              <span aria-live="polite" class="text-amber-800 tabular-nums"
                >{{ currentPillar.code }} / 04 · {{ currentPillar.telemetryLabel }}</span
              >
              <span>Selesai</span>
            </div>
          </div>
        </div>

        <div
          class="grid flex-1 grid-cols-1 items-stretch gap-5 max-lg:mt-5 lg:min-h-0 lg:grid-cols-12"
        >
          <!-- Kiri: Konsol observatorium terang 16:10 -->
          <div
            class="flex h-auto min-h-0 flex-col justify-between gap-3 rounded-3xl border border-zinc-200/90 bg-white p-2.5 shadow-xs sm:p-3 lg:h-full lg:col-span-8"
          >
            <div
              class="relative min-h-0 w-full flex-1 overflow-hidden rounded-2xl bg-stone-100 max-lg:aspect-[16/10]"
            >
              <Transition name="observatory-slide" mode="out-in">
                <div :key="currentPillarMedia.video" class="absolute inset-0">
                  <LightweightDemoVideo
                    :src="currentPillarMedia.video"
                    :poster="currentPillarMedia.poster"
                    :alt="currentPillarMedia.alt"
                    :active="true"
                    aspect-class="aspect-[16/10] lg:aspect-auto lg:w-full lg:h-full"
                    rounded-class="rounded-2xl"
                    object-class="object-cover"
                  />
                </div>
              </Transition>

              <div
                class="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2"
              >
                <span
                  class="max-w-[62%] truncate rounded-full border border-white/15 bg-zinc-950/75 px-3 py-1 font-mono text-[10.5px] font-semibold tracking-wider text-white backdrop-blur-md"
                  >{{ currentPillar.code }} · {{ currentPillar.telemetryLabel }}</span
                >
                <div
                  v-if="currentPillar.variants && currentPillar.variants.length"
                  class="pointer-events-auto flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-zinc-950/80 p-1 backdrop-blur-md"
                  role="group"
                  aria-label="Pilih tampilan simulasi 3D"
                >
                  <button
                    v-for="variant in currentPillar.variants"
                    :key="variant.id"
                    type="button"
                    class="min-h-7 cursor-pointer rounded-full px-2.5 text-[11px] whitespace-nowrap transition-colors sm:px-3 sm:text-xs"
                    :class="
                      activeEduVariantId === variant.id
                        ? 'bg-[#FEBC2C] font-bold text-zinc-900'
                        : 'text-white/85 hover:text-white'
                    "
                    :aria-pressed="activeEduVariantId === variant.id"
                    @click="activeEduVariantId = variant.id"
                  >
                    {{ variant.label }}
                  </button>
                </div>
              </div>
            </div>

            <div
              class="flex shrink-0 flex-col justify-between gap-3 px-2 pb-1 sm:flex-row sm:items-center"
            >
              <Transition name="pilar-fade" mode="out-in">
                <p
                  :key="currentPillar.code"
                  class="flex min-w-0 flex-1 items-center gap-2 text-xs text-stone-700 sm:text-sm"
                >
                  <span
                    aria-hidden="true"
                    class="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FEBC2C] ring-1 ring-[#B45309]/40"
                  ></span>
                  <span>{{ currentPillar.summary }}</span>
                </p>
              </Transition>
              <button
                type="button"
                class="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FEBC2C] px-5 text-xs font-bold text-zinc-900 transition hover:brightness-95 sm:text-sm"
                @click="router.push({ name: currentPillar.routeName || 'home' })"
              >
                <span>{{ currentPillar.ctaLabel }} →</span>
              </button>
            </div>
          </div>

          <!-- Kanan: Selektor taktil 4 stasiun -->
          <div class="flex h-full min-h-0 min-w-0 flex-col justify-between gap-3 lg:col-span-4">
            <div class="flex flex-col gap-2.5">
              <button
                v-for="(item, idx) in ECOSYSTEM_PILLARS"
                :key="item.code"
                type="button"
                class="group w-full cursor-pointer rounded-2xl px-4 py-3.5 text-left transition-all duration-200"
                :class="
                  activePillarIndex === idx
                    ? 'border-2 border-[#FEBC2C] bg-white shadow-[0_10px_24px_-10px_rgba(180,83,9,0.25)]'
                    : 'border border-stone-200/80 bg-white/90 hover:border-stone-300 hover:bg-white'
                "
                :aria-current="activePillarIndex === idx ? 'true' : undefined"
                @click="jumpToPillar(idx)"
              >
                <span class="flex items-center gap-3.5">
                  <span
                    class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold tabular-nums"
                    :class="
                      activePillarIndex === idx
                        ? 'bg-[#FEBC2C] text-zinc-900'
                        : 'border border-stone-200/70 bg-[#F5F4F0] text-stone-500'
                    "
                  >
                    {{ item.code }}
                  </span>
                  <span class="min-w-0 flex-1">
                    <span
                      class="block font-mono text-[11px] font-bold tracking-wider uppercase"
                      :class="activePillarIndex === idx ? 'text-[#B45309]' : 'text-stone-400'"
                    >
                      {{ item.category }}
                    </span>
                    <span
                      class="font-display block text-[15px] leading-snug font-extrabold tracking-tight text-zinc-900 xl:text-[16px]"
                    >
                      {{ item.title }}
                    </span>
                    <span
                      v-if="item.variants && item.variants.length && activePillarIndex === idx"
                      class="mt-2 inline-flex rounded-full bg-stone-100 p-0.5"
                      role="group"
                      aria-label="Pilih tampilan edukasi 3D"
                    >
                      <span
                        v-for="variant in item.variants"
                        :key="variant.id"
                        role="button"
                        tabindex="0"
                        class="cursor-pointer rounded-full px-2.5 py-1 text-[11px] whitespace-nowrap transition-colors sm:text-xs"
                        :class="
                          activeEduVariantId === variant.id
                            ? 'bg-zinc-900 font-bold text-white'
                            : 'text-stone-600 hover:text-zinc-900'
                        "
                        :aria-pressed="activeEduVariantId === variant.id"
                        @click.stop.prevent="activeEduVariantId = variant.id"
                        @keydown.enter.prevent="activeEduVariantId = variant.id"
                        @keydown.space.prevent="activeEduVariantId = variant.id"
                      >
                        {{ variant.label }}
                      </span>
                    </span>
                    <span
                      v-if="activePillarIndex === idx"
                      aria-hidden="true"
                      class="mt-2 block h-1 w-full overflow-hidden rounded-full bg-stone-100"
                    >
                      <span
                        class="block h-full rounded-full bg-[#FEBC2C] transition-[width] duration-100 ease-out motion-reduce:transition-none"
                        :style="{ width: `${getCardProgress(idx) * 100}%` }"
                      ></span>
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors"
                    :class="
                      activePillarIndex === idx
                        ? 'bg-zinc-900 text-[#FEBC2C]'
                        : 'bg-stone-100 text-stone-400 group-hover:bg-stone-200 group-hover:text-zinc-700'
                    "
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M4 12h15M13 5l7 7-7 7" />
                    </svg>
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================================================================
         BAND 3: SECTION GELAP 1 LAYAR PENUH — PRINSIP DATA & BATAS KEWENANGAN
         =================================================================== -->
    <section
      id="prinsip-data"
      class="dark-band relative w-full min-h-[100dvh] flex items-center bg-[#121214] text-white pt-24 pb-16 overflow-hidden"
      style="
        background-image: radial-gradient(
          circle at 82% 28%,
          rgba(254, 188, 44, 0.08),
          transparent 55%
        );
      "
    >
      <div class="relative mx-auto w-full max-w-7xl px-4 sm:px-8">
        <div class="grid w-full grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          <div class="space-y-6 lg:col-span-5">
            <span
              class="inline-flex items-center gap-2 rounded-full border border-[#FEBC2C]/25 bg-[#FEBC2C]/10 px-3 py-1 font-mono text-[11px] font-bold tracking-wider text-[#FEBC2C] uppercase"
            >
              BATAS KEWENANGAN RESMI
            </span>
            <h2
              class="text-2xl sm:text-3xl lg:text-[34px] font-extrabold text-white tracking-tight leading-[1.18] text-balance font-heading"
            >
              Aplikasi ini bukan kanal peringatan resmi PVMBG.
            </h2>
            <p class="text-sm text-zinc-300 leading-relaxed max-w-md">
              Arahan evakuasi darurat wajib mengikuti PVMBG, Badan Geologi, BNPB, dan BPBD.
            </p>
            <p class="text-xs text-zinc-400">Sumber: MAGMA Indonesia, PVMBG</p>

            <dl
              class="rounded-2xl bg-white/[0.03] border border-white/10 divide-y divide-white/10 text-xs"
            >
              <div class="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                <dt class="font-mono tracking-wider text-zinc-400 uppercase">SUMBER DATA</dt>
                <dd class="text-[#FEBC2C] font-semibold text-right">MAGMA Indonesia, PVMBG</dd>
              </div>
              <div class="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                <dt class="font-mono tracking-wider text-zinc-400 uppercase">FUNGSI PLATFORM</dt>
                <dd class="text-zinc-100 font-semibold text-right">
                  Visualisasi &amp; Jarak Faktual
                </dd>
              </div>
              <div class="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                <dt class="font-mono tracking-wider text-zinc-400 uppercase">DARURAT NASIONAL</dt>
                <dd class="font-mono font-bold text-white text-right">Panggilan 112</dd>
              </div>
            </dl>
          </div>

          <div class="lg:col-span-7">
            <div
              class="rounded-3xl bg-white/[0.025] border border-white/10 divide-y divide-white/10 overflow-hidden"
            >
              <article
                v-for="p in DATA_PRINCIPLES"
                :key="p.code"
                class="p-5 sm:px-7 sm:py-6 hover:bg-white/[0.035] transition-colors group"
              >
                <div class="flex flex-wrap items-start gap-x-4 gap-y-3">
                  <span class="font-mono text-sm font-bold text-[#FEBC2C] tabular-nums">
                    {{ p.code }}
                  </span>

                  <span
                    class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#FEBC2C]"
                    aria-hidden="true"
                  >
                    <svg
                      v-if="p.icon === 'perisai-dokumen'"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.6"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="M12 3.5 5 6v5.2c0 4.6 3 7.9 7 9.3 4-1.4 7-4.7 7-9.3V6L12 3.5Z" />
                      <path d="m9 11.8 2 2 4-4.3" />
                    </svg>
                    <svg
                      v-else-if="p.icon === 'kompas-grafik'"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.6"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <circle cx="12" cy="12" r="8.5" />
                      <path d="m15.5 8.5-1.8 4.2-4.2 1.8 1.8-4.2 4.2-1.8Z" />
                      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
                    </svg>
                    <svg
                      v-else-if="p.icon === 'penggaris-jarak'"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.6"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path
                        d="M4 16.5 16.5 4a1 1 0 0 1 1.4 0l2.1 2.1a1 1 0 0 1 0 1.4L7.5 20a1 1 0 0 1-1.4 0L4 17.9a1 1 0 0 1 0-1.4Z"
                      />
                      <path d="m7.5 13.5 1.7 1.7M10.5 10.5l1.7 1.7M13.5 7.5l1.7 1.7" />
                    </svg>
                  </span>

                  <h3
                    class="min-w-0 flex-1 pt-2 text-base leading-snug font-bold text-white sm:text-lg"
                  >
                    {{ p.title }}
                  </h3>

                  <span
                    class="mt-1 shrink-0 rounded-full bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] tracking-wider text-zinc-300 uppercase"
                  >
                    {{ p.tag }}
                  </span>
                </div>

                <p
                  class="mt-3 max-w-2xl text-sm leading-relaxed text-pretty text-zinc-300 sm:pl-14"
                >
                  {{ p.desc }}
                </p>
              </article>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================================================================
         BAND 4: TIM PENGEMBANG 1 LAYAR PENUH
         =================================================================== -->
    <div class="bg-[#FAFAF9] pt-20 lg:pt-28 pb-16 lg:pb-20">
      <DeveloperRosterSection />
    </div>

    <!-- ===================================================================
         BAND 5: FOOTER BERSIH 4 KOLOM (Sama dengan Halaman Beranda)
         =================================================================== -->
    <footer class="border-t border-zinc-100 bg-white pb-20 md:pb-0">
      <div class="mx-auto max-w-7xl px-4 py-10 sm:px-8">
        <div class="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <!-- Kolom 1: Brand -->
          <div class="space-y-3">
            <div class="flex items-center">
              <img
                src="/magma-space-logo.png"
                alt="MAGMA SPACE"
                class="h-11 w-auto object-contain"
              />
            </div>
            <p class="text-xs leading-relaxed text-stone-500">
              Sistem informasi, edukasi 3D, dan koordinasi evakuasi kebencanaan geologi Indonesia
              berbasis data resmi PVMBG / MAGMA Indonesia.
            </p>
          </div>

          <!-- Kolom 2: Jelajahi -->
          <div>
            <h4 class="font-heading text-xs font-bold tracking-wider text-zinc-900 uppercase">
              Jelajahi
            </h4>
            <ul class="mt-3 space-y-2 text-xs text-stone-500">
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 cursor-pointer items-center hover:text-zinc-900"
                  @click="router.push({ name: 'home' })"
                >
                  Beranda
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 cursor-pointer items-center hover:text-zinc-900"
                  @click="router.push({ name: 'information' })"
                >
                  Peta &amp; Pantauan
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 cursor-pointer items-center hover:text-zinc-900"
                  @click="router.push({ name: 'evacuation' })"
                >
                  Rute Evakuasi &amp; Posko
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 cursor-pointer items-center hover:text-zinc-900"
                  @click="scrollToSection('tim-pengembang')"
                >
                  About MAGMA SPACE
                </button>
              </li>
            </ul>
          </div>

          <!-- Kolom 3: Layanan & Data -->
          <div>
            <h4 class="font-heading text-xs font-bold tracking-wider text-zinc-900 uppercase">
              Layanan &amp; Data
            </h4>
            <ul class="mt-3 space-y-2 text-xs text-stone-500">
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 cursor-pointer items-center hover:text-zinc-900"
                  @click="router.push({ name: 'education-simulation' })"
                >
                  Simulasi Multi-Bahaya 3D
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 cursor-pointer items-center hover:text-zinc-900"
                  @click="router.push({ name: 'education-glossary' })"
                >
                  Glosarium Geologi 3D
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 cursor-pointer items-center hover:text-zinc-900"
                  @click="router.push({ name: 'education-bag' })"
                >
                  Tas Siaga Bencana 3D
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 cursor-pointer items-center hover:text-zinc-900"
                  @click="router.push({ name: 'education-media' })"
                >
                  Video &amp; Artikel Edukasi
                </button>
              </li>
            </ul>
          </div>

          <!-- Kolom 4: Bantuan & Darurat -->
          <div>
            <h4 class="font-heading text-xs font-bold tracking-wider text-zinc-900 uppercase">
              Bantuan &amp; Darurat
            </h4>
            <ul class="mt-3 space-y-2 text-xs text-stone-500">
              <li>
                Darurat Nasional:
                <a href="tel:112" class="font-bold text-zinc-900 hover:underline">112</a>
              </li>
              <li>
                BNPB Pusdalops:
                <a href="tel:117" class="font-bold text-zinc-900 hover:underline">117</a>
              </li>
              <li>
                Basarnas (SAR):
                <a href="tel:115" class="font-bold text-zinc-900 hover:underline">115</a>
              </li>
              <li>
                Ambulans Kemenkes:
                <a href="tel:119" class="font-bold text-zinc-900 hover:underline">119</a>
              </li>
            </ul>
          </div>
        </div>

        <div
          class="mt-8 flex flex-col items-center justify-between gap-2 border-t border-zinc-100 pt-6 text-xs text-[#434745] sm:flex-row"
        >
          <p>&copy; 2026 MAGMA SPACE Indonesia. Seluruh hak cipta dilindungi.</p>
          <p>Sumber: MAGMA Indonesia, PVMBG · Aplikasi ini bukan kanal peringatan resmi PVMBG.</p>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.topo-canvas {
  background-image:
    radial-gradient(ellipse 66% 46% at 86% 24%, rgba(254, 188, 44, 0.11) 0%, transparent 72%),
    repeating-radial-gradient(
      circle at 86% 24%,
      transparent 0 26px,
      rgba(180, 83, 9, 0.055) 26px 27px
    );
}

.about-page *:focus-visible {
  outline: 2px solid #92400e !important;
  outline-offset: 2px !important;
}

.about-page .dark-band *:focus-visible {
  outline: 2px solid #febc2c !important;
  outline-offset: 2px !important;
}

/* Transisi halus antar pilar — GPU-only (opacity + transform translateY) */
.pilar-fade-enter-active,
.pilar-fade-leave-active {
  transition:
    opacity 180ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.pilar-fade-enter-from,
.pilar-fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

/* Video observatorium — GPU-only (opacity, scale 0.988 -> 1, translateY 6px -> 0, 250ms) */
.observatory-slide-enter-active,
.observatory-slide-leave-active {
  transition:
    opacity 250ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 250ms cubic-bezier(0.22, 1, 0.36, 1);
}

.observatory-slide-enter-from,
.observatory-slide-leave-to {
  opacity: 0;
  transform: scale(0.988) translateY(6px);
}

@media (prefers-reduced-motion: reduce) {
  .pilar-fade-enter-active,
  .pilar-fade-leave-active {
    transition: none;
  }

  .pilar-fade-enter-from,
  .pilar-fade-leave-to {
    transform: none;
  }

  .observatory-slide-enter-active,
  .observatory-slide-leave-active {
    transition: none;
  }

  .observatory-slide-enter-from,
  .observatory-slide-leave-to {
    transform: none;
  }
}
</style>
