<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import EduIcon from '@/features/education/components/EduIcon.vue'
import LightweightDemoVideo from '@/shared/components/LightweightDemoVideo.vue'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'
import { useIntersectionObserver } from '@/composables/useIntersectionObserver'

const router = useRouter()
const { canInstall, isIosSafari, isStandalone, promptInstall } = usePwaOfflineSync()
const { revealed: monitoringRevealed, observe: observeMonitoring } = useIntersectionObserver()

const pwaRevealed = ref(false)
const pwaSectionRef = ref(null)
const pwaCtaCardRef = ref(null)
let pwaObserver = null
let spotlightRafId = 0
let pendingPointerX = 0
let pendingPointerY = 0

const villageCheckQuery = ref('')
const pwaInstallHint = ref('')
const hoveredMonitoringIndex = ref(0)

const HERO_STATS = [
  { value: '127+', label: 'Gunung Api', icon: 'volcano' },
  { value: '24/7', label: 'Pantauan Real-time', icon: 'schedule' },
  { value: '500+', label: 'Sensor Seismik', icon: 'sensors' },
  { value: '38', label: 'Provinsi', icon: 'map' },
]

const PWA_BENEFITS = [
  {
    key: 'offline',
    title: 'Siap Tanpa Sinyal',
    desc: 'Peta tersimpan dan panduan keselamatan tetap terbuka saat jaringan terputus.',
    delay: '220ms',
  },
  {
    key: 'bolt',
    title: 'Ringan & Auto-Update',
    desc: 'Pasang langsung dari browser tanpa toko aplikasi, selalu terbarui otomatis.',
    delay: '280ms',
  },
  {
    key: 'devices',
    title: 'Satu Aplikasi Semua Layar',
    desc: 'Tampilan layar penuh di ponsel, tablet, hingga laptop.',
    delay: '340ms',
  },
  {
    key: 'shield',
    title: 'Darurat 112 & Tas Siaga',
    desc: 'Akses cepat panggilan 112, rute evakuasi, dan daftar 72 jam.',
    delay: '400ms',
  },
]

const MONITORING_CARDS = [
  {
    code: '01',
    meta: '01 · VAR & VONA',
    title: 'Pemantauan Gunung Api',
    desc: 'Status Level I–IV, radius resmi, visual kawah, dan kegempaan.',
    spanClass: 'md:col-span-2 lg:col-span-6',
    imgPosClass: 'object-[78%_20%]',
    routeName: 'information',
    image: '/images/main/gunung.jpg',
  },
  {
    code: '02',
    meta: '02 · GERAKAN TANAH',
    title: 'Laporan Gerakan Tanah',
    desc: 'Peta kerentanan longsor, simulasi lereng 3D, dan mitigasi wilayah.',
    spanClass: 'md:col-span-1 lg:col-span-3',
    imgPosClass: 'object-center',
    routeName: 'education-simulation',
    image: '/images/main/tanah.jpg',
  },
  {
    code: '03',
    meta: '03 · GEMPA & TSUNAMI',
    title: 'Analisis Gempa & Tsunami',
    desc: 'Episenter, kedalaman hiposenter, dan analisis geologi resmi.',
    spanClass: 'md:col-span-1 lg:col-span-3',
    imgPosClass: 'object-center',
    routeName: 'information',
    image: '/images/main/informasi-bencana-alam.jpg',
  },
]

const INNOVATION_CARDS = [
  {
    code: '01',
    tag: 'PEMETAAN',
    title: 'Peta Interaktif',
    desc: 'Pantau radius gunung api, gempa, dan tsunami.',
    cta: 'Buka Peta',
    video: '/videos/clip-peta.webm',
    poster: '/videos/clip-peta.png',
    routeName: 'information',
  },
  {
    code: '02',
    tag: 'EDUKASI 3D',
    title: 'Simulasi 3D',
    desc: 'Diorama interaktif gunung api, longsor, dan gempa.',
    cta: 'Buka Simulasi',
    video: '/videos/clip-simulasi-3d.webm',
    poster: '/videos/clip-simulasi-3d.png',
    routeName: 'education-simulation',
  },
  {
    code: '03',
    tag: 'KESIAPSIAGAAN',
    title: 'Tas Siaga 3D',
    desc: 'Panduan 3D perlengkapan darurat 72 jam.',
    cta: 'Siapkan Tas',
    video: '/videos/clip-tas-siaga-3d.webm',
    poster: '/videos/clip-tas-siaga-3d.png',
    routeName: 'education-bag',
  },
  {
    code: '04',
    tag: 'EVAKUASI',
    title: 'Jalur Evakuasi',
    desc: 'Rute menuju titik kumpul dan kontak 112.',
    cta: 'Lihat Rute',
    video: '/videos/clip-evakuasi.webm',
    poster: '/videos/clip-evakuasi.png',
    routeName: 'evacuation',
  },
]

const tiltProgress = ref(0)
const heroParallaxY = ref(0)
const innovationTrackRef = ref(null)
const prefersReducedMotion = ref(false)

let scrollRafId = 0

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v))
}

function easeOut(t) {
  return 1 - Math.pow(1 - t, 3)
}

function pose(p, i, reduced) {
  const enter = i === 0 ? 1 : clamp(p - (i - 1), 0, 1)
  const depth = clamp(p - i, 0, 3)
  if (reduced) {
    return {
      y: 0,
      scale: 1,
      rx: 0,
      rz: 0,
      shade: Math.min(depth, 1) * 0.45,
      opacity: enter >= 1 ? 1 : enter,
    }
  }
  const e = easeOut(enter)
  return {
    y: (1 - e) * 125 - depth * 3.2,
    scale: (1 - depth * 0.065) * (0.9 + 0.1 * e),
    rx: (1 - e) * 20 - depth * 8,
    rz: (1 - e) * (i % 2 ? 4.5 : -4.5),
    shade: Math.min(depth, 2) * 0.3,
    opacity: depth > 2.6 ? clamp((3 - depth) / 0.4, 0, 1) : 1,
  }
}

const topCardIndex = computed(() =>
  Math.min(INNOVATION_CARDS.length - 1, Math.round(tiltProgress.value)),
)

const cardPoses = computed(() =>
  INNOVATION_CARDS.map((_, i) => pose(tiltProgress.value, i, prefersReducedMotion.value)),
)

const cardStyles = computed(() =>
  cardPoses.value.map((s, i) => ({
    transform: `translate3d(0,${s.y.toFixed(3)}%,0) perspective(1400px) rotateX(${s.rx.toFixed(3)}deg) rotateZ(${s.rz.toFixed(3)}deg) scale(${s.scale.toFixed(4)})`,
    opacity: s.opacity,
    zIndex: i + 1,
    pointerEvents: i === topCardIndex.value ? 'auto' : 'none',
  })),
)

const cardShades = computed(() => cardPoses.value.map((s) => s.shade))

function updateScrollEffects() {
  scrollRafId = 0
  if (typeof window === 'undefined') return

  if (!prefersReducedMotion.value) {
    heroParallaxY.value = Math.min(48, Math.max(0, window.scrollY * 0.14))
  }

  const track = innovationTrackRef.value
  if (!track || window.innerWidth < 1024) return

  const rect = track.getBoundingClientRect()
  const scrollableSpan = Math.max(1, rect.height - window.innerHeight)
  const raw = clamp(-rect.top / scrollableSpan, 0, 1)
  tiltProgress.value = raw * (INNOVATION_CARDS.length - 1)
}

function onWindowScroll() {
  if (scrollRafId) return
  scrollRafId = window.requestAnimationFrame(updateScrollEffects)
}

function scrollToCard(idx) {
  const track = innovationTrackRef.value
  if (!track || typeof window === 'undefined') return
  const total = INNOVATION_CARDS.length
  const clampedIdx = clamp(idx, 0, total - 1)
  const rect = track.getBoundingClientRect()
  const trackTop = window.scrollY + rect.top
  const scrollableSpan = Math.max(1, rect.height - window.innerHeight)
  const targetTop = trackTop + (clampedIdx / (total - 1)) * scrollableSpan
  window.scrollTo({
    top: targetTop,
    behavior: prefersReducedMotion.value ? 'auto' : 'smooth',
  })
}

function handleCheckVillage() {
  const q = villageCheckQuery.value.trim()
  router.push({
    name: 'information',
    query: q ? { tab: 'desa', q } : { tab: 'desa' },
  })
}

function handleCheckMyGps() {
  router.push({
    name: 'information',
    query: { tab: 'desa', gps: '1' },
  })
}

async function handleInstallPwa() {
  pwaInstallHint.value = ''
  if (canInstall.value) {
    await promptInstall()
    return
  }
  if (isIosSafari.value) {
    pwaInstallHint.value =
      'Di Safari iPhone/iPad: ketuk tombol Bagikan (ikon panah atas) lalu pilih "Tambah ke Layar Utama".'
    return
  }
  pwaInstallHint.value =
    'Klik ikon pasang aplikasi di bilah alamat browser (Chrome / Edge / Safari) atau pilih "Tambahkan ke Layar Utama" di menu browser Anda.'
}

function onPwaCtaPointerMove(event) {
  if (prefersReducedMotion.value || !pwaCtaCardRef.value) return
  const rect = pwaCtaCardRef.value.getBoundingClientRect()
  pendingPointerX = event.clientX - rect.left
  pendingPointerY = event.clientY - rect.top
  if (spotlightRafId) return
  spotlightRafId = window.requestAnimationFrame(() => {
    spotlightRafId = 0
    if (!pwaCtaCardRef.value) return
    pwaCtaCardRef.value.style.setProperty('--mx', `${pendingPointerX.toFixed(1)}px`)
    pwaCtaCardRef.value.style.setProperty('--my', `${pendingPointerY.toFixed(1)}px`)
  })
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    document.documentElement.classList.add('landing-scroll-snap')
    prefersReducedMotion.value =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    updateScrollEffects()
    window.addEventListener('scroll', onWindowScroll, { passive: true })
    window.addEventListener('resize', onWindowScroll, { passive: true })
  }

  observeMonitoring(document.querySelector('[data-monitoring-reveal]'))

  if (
    typeof window === 'undefined' ||
    prefersReducedMotion.value ||
    !('IntersectionObserver' in window)
  ) {
    pwaRevealed.value = true
  } else if (pwaSectionRef.value) {
    pwaObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          pwaRevealed.value = true
          pwaObserver?.disconnect()
          pwaObserver = null
        }
      },
      { threshold: 0.2 },
    )
    pwaObserver.observe(pwaSectionRef.value)
  }
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    document.documentElement.classList.remove('landing-scroll-snap')
    window.removeEventListener('scroll', onWindowScroll)
    window.removeEventListener('resize', onWindowScroll)
  }
  if (scrollRafId && typeof window !== 'undefined') {
    window.cancelAnimationFrame(scrollRafId)
    scrollRafId = 0
  }
  if (spotlightRafId && typeof window !== 'undefined') {
    window.cancelAnimationFrame(spotlightRafId)
    spotlightRafId = 0
  }
  if (pwaObserver) {
    pwaObserver.disconnect()
    pwaObserver = null
  }
})
</script>

<template>
  <div class="w-full bg-[#FAFAF9] font-sans text-zinc-900">
    <!-- ==================== 1. HERO FULL-VIEWPORT (100dvh) EDITORIAL MAGMA SPACE ==================== -->
    <section
      class="relative w-full min-h-[100dvh] md:h-[100dvh] overflow-hidden bg-[#FAFAF9] flex flex-col lg:snap-start"
    >
      <!-- Foto Gunung Api Bromo-Semeru Full-Screen + Scrim Lembut Searah Kiri-Atas -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <img
          src="/images/main/bromo.jpg"
          alt=""
          fetchpriority="high"
          class="absolute inset-0 w-full h-full object-cover object-bottom will-change-transform motion-reduce:transform-none"
          :style="{ transform: `translate3d(0, ${heroParallaxY.toFixed(1)}px, 0) scale(1.04)` }"
        />
        <div
          class="absolute inset-0 bg-gradient-to-br from-[#FAFAF9]/88 via-[#FAFAF9]/45 to-transparent"
        />
        <div
          class="absolute inset-0 bg-gradient-to-b from-[#FAFAF9]/70 via-transparent to-transparent"
        />
      </div>

      <!-- Konten Hero Kiri-Atas -->
      <div
        class="relative z-10 w-full max-w-7xl mx-auto flex flex-col items-start px-6 lg:px-8 pt-32 md:pt-36 lg:pt-40 pb-12"
      >
        <!-- Headline Editorial 2 Baris -->
        <h1
          class="hero-stagger font-display text-left text-3xl sm:text-4xl md:text-5xl lg:text-[54px] font-bold leading-[1.06] tracking-tight max-w-3xl text-balance"
          style="animation-delay: 0ms"
        >
          <span class="text-[#B45309]">Magma Spaces,</span>
          <br class="hidden sm:block" />
          <span class="text-[#18181B]">Pantau, Pelajari, Evakuasi.</span>
        </h1>

        <!-- 2 Tombol CTA (Ukuran Standar Hero) -->
        <div
          class="hero-stagger mt-7 flex flex-wrap items-center gap-3.5"
          style="animation-delay: 100ms"
        >
          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-2.5 px-6 py-2.5 rounded-full bg-[#FEBC2C] hover:brightness-95 text-[#18181B] text-sm font-bold shadow-sm transition"
            @click="router.push({ name: 'information' })"
          >
            <EduIcon name="map" class="text-[18px]" />
            <span>Buka Peta Langsung</span>
          </button>
          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-2.5 px-6 py-2.5 rounded-full bg-white/90 backdrop-blur-md border border-[#E7E5E4] hover:bg-white text-[#18181B] text-sm font-bold shadow-xs transition hover:-translate-y-0.5"
            @click="router.push({ name: 'education-simulation' })"
          >
            <EduIcon name="view_in_ar" class="text-[18px] text-[#9A3412]" />
            <span>Coba Simulasi 3D</span>
          </button>
        </div>

        <!-- Baris Tipografi Inline Ringkas -->
        <div class="hero-stagger mt-5 md:mt-6" style="animation-delay: 200ms">
          <p class="font-mono text-[11px] uppercase tracking-[0.22em] text-[#57534E] mb-2.5">
            CAKUPAN PEMANTAUAN
          </p>
          <div
            class="inline-flex flex-wrap items-center gap-x-8 md:gap-x-10 gap-y-2.5 bg-[#FAFAF9]/60 backdrop-blur-[2px] rounded-xl px-4 py-2.5 border border-[#E7E5E4]/65"
          >
            <div v-for="stat in HERO_STATS" :key="stat.label" class="flex items-baseline">
              <span class="font-mono text-lg md:text-xl font-bold text-[#18181B] tabular-nums">
                {{ stat.value }}
              </span>
              <span class="font-sans text-xs md:text-sm font-medium text-[#57534E] ml-1.5">
                {{ stat.label }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 2. SECTION DATA TERPADU / MONITORING (GRID ASIMETRIS 2:1:1) ==================== -->
    <section
      data-monitoring-reveal
      class="relative w-full min-h-[100dvh] lg:h-[100dvh] bg-[#FAFAF9] border-t border-stone-200/70 flex flex-col justify-center overflow-hidden pt-20 pb-8 lg:pt-28 lg:pb-8 lg:snap-start"
    >
      <div class="w-full max-w-7xl mx-auto px-6 lg:px-8 flex flex-col flex-1 min-h-0 gap-6 lg:gap-7">
        <!-- Header Split Horizontal Ringkas -->
        <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 lg:gap-8 shrink-0">
          <div class="space-y-1.5">
            <span
              class="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-zinc-700 uppercase"
            >
              <EduIcon name="sensors" class="text-[15px] text-[#B45309]" />
              <span>Monitoring</span>
            </span>
            <h2
              class="font-display text-2xl sm:text-3xl lg:text-[38px] font-bold leading-[1.08] tracking-tight text-balance"
            >
              <span class="text-[#18181B]">Pemantauan dan Analisis Risiko</span>
              <br class="hidden sm:block" />
              <span class="text-[#B45309]">Bencana Geologi.</span>
            </h2>
          </div>

          <div class="lg:max-w-md flex flex-col lg:items-end">
            <p class="text-xs sm:text-sm text-[#57534E] leading-relaxed lg:text-right text-pretty">
              Data visual gunung api, gerakan tanah, dan gempa bumi resmi PVMBG untuk mitigasi
              lebih dini.
            </p>
          </div>
        </div>

        <!-- Grid Asimetris 2 : 1 : 1 Dinamis (Kartu yang di-hover melebar 2×) -->
        <div
          class="grid grid-cols-1 md:grid-cols-2 lg:flex lg:flex-row gap-4 lg:gap-5 flex-1 min-h-0"
          @mouseleave="hoveredMonitoringIndex = 0"
        >
          <RouterLink
            v-for="(card, idx) in MONITORING_CARDS"
            :key="card.code"
            :to="{ name: card.routeName }"
            class="group relative flex flex-col h-full min-h-[300px] lg:min-h-0 lg:min-w-0 rounded-2xl overflow-hidden bg-white border border-[#E7E5E4] hover:border-[#FEBC2C] transition-[flex-grow,border-color,opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-[0_1px_2px_rgba(24,24,27,0.03)] motion-reduce:transition-none motion-reduce:opacity-100 motion-reduce:translate-y-0"
            :class="[
              card.spanClass,
              hoveredMonitoringIndex === idx ? 'lg:flex-[2_1_0%]' : 'lg:flex-[1_1_0%]',
              monitoringRevealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6',
            ]"
            :style="{ transitionDelay: monitoringRevealed ? '0ms' : `${idx * 100}ms` }"
            @mouseenter="hoveredMonitoringIndex = idx"
            @focusin="hoveredMonitoringIndex = idx"
          >
            <!-- Area Foto Atas (Bersih saat diam; Zoom & Hover Overlay saat hover/focus) -->
            <div class="relative flex-1 min-h-0 overflow-hidden bg-stone-100">
              <img
                :src="card.image"
                :alt="card.title"
                loading="lazy"
                decoding="async"
                class="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                :class="card.imgPosClass"
              />
              <div
                class="absolute inset-x-0 bottom-0 p-4 pt-12 bg-gradient-to-t from-[#18181B]/90 via-[#18181B]/55 to-transparent flex flex-col items-start gap-2.5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] max-lg:opacity-100 max-lg:translate-y-0 lg:opacity-0 lg:translate-y-2 lg:group-hover:opacity-100 lg:group-hover:translate-y-0 lg:group-focus-within:opacity-100 lg:group-focus-within:translate-y-0 motion-reduce:transition-none"
              >
                <p class="text-xs text-stone-100 leading-relaxed line-clamp-2">
                  {{ card.desc }}
                </p>
                <span
                  class="inline-flex items-center gap-1.5 min-h-8 px-3.5 py-1.5 rounded-full bg-[#FEBC2C] text-[#18181B] text-xs font-bold shadow-sm"
                >
                  <span>Pelajari</span>
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </span>
              </div>
            </div>

            <!-- Caption Strip Bawah Permanen -->
            <div
              class="shrink-0 min-h-[76px] lg:h-[82px] px-4 py-3.5 bg-white border-t border-[#E7E5E4] flex flex-col justify-center gap-1"
            >
              <span
                class="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#92400E] tabular-nums truncate"
              >
                {{ card.meta }}
              </span>
              <h3
                class="font-display text-[15px] xl:text-[17px] font-bold text-[#18181B] leading-snug tracking-tight group-hover:text-[#B45309] transition-colors truncate"
              >
                {{ card.title }}
              </h3>
            </div>
          </RouterLink>
        </div>
      </div>
    </section>

    <!-- ==================== 3. TILT STACK SCROLL SHOWCASE (01 → 04) + CEK ZONA ==================== -->
    <section
      ref="innovationTrackRef"
      class="relative lg:h-[350svh] w-full border-t border-stone-200/80 bg-[#FAFAF9] lg:snap-start"
    >
      <div
        class="lg:sticky lg:top-0 lg:h-[100dvh] flex flex-col justify-center py-14 pb-20 lg:py-0 lg:pt-24 lg:pb-6"
      >
        <div class="mx-auto max-w-7xl w-full px-4 sm:px-8 flex flex-col gap-5">
          <!-- Header & Indikator Rail (01 / 04) -->
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div class="space-y-1.5">
              <span
                class="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-zinc-700 uppercase"
              >
                <EduIcon name="bolt" class="text-[15px] text-[#B45309]" />
                <span>Inovasi untuk Kemanusiaan</span>
              </span>
              <h2
                class="font-heading text-2xl font-extrabold leading-tight tracking-tight text-zinc-900 sm:text-3xl"
              >
                Langkah Nyata. <span class="text-[#B45309]">Mitigasi Tepat.</span>
              </h2>
            </div>

            <!-- Step Rail Desktop (01 — 04) -->
            <div class="hidden lg:flex items-center shrink-0">
              <div
                class="flex items-center gap-1.5 rounded-full border border-stone-200/90 bg-white p-1.5 shadow-2xs"
              >
                <button
                  v-for="(item, idx) in INNOVATION_CARDS"
                  :key="item.code"
                  type="button"
                  :aria-label="`Gulir ke ${item.title}`"
                  class="cursor-pointer rounded-full px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums transition-colors"
                  :class="
                    topCardIndex === idx
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'text-stone-400 hover:text-zinc-800'
                  "
                  @click="scrollToCard(idx)"
                >
                  {{ item.code }}
                </button>
              </div>
            </div>
          </div>

          <!-- Panggung Utama 12 Kolom -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <!-- Desktop: TiltStackScroll 3D Deck (lg:col-span-8) -->
            <div class="hidden lg:block lg:col-span-8">
              <div class="relative w-full h-[min(58vh,470px)]">
                <article
                  v-for="(card, idx) in INNOVATION_CARDS"
                  :key="card.code"
                  class="group absolute inset-0 rounded-[28px] overflow-hidden bg-white border border-stone-200/90 shadow-[0_24px_60px_-15px_rgba(24,24,27,0.14)] origin-center will-change-transform motion-reduce:transform-none"
                  :style="cardStyles[idx]"
                >
                  <LightweightDemoVideo
                    :src="card.video"
                    :poster="card.poster"
                    :alt="card.title"
                    :active="idx === topCardIndex"
                    aspect-class="w-full h-full"
                  />

                  <!-- Depth Shade Overlay saat kartu surut ke belakang -->
                  <div
                    class="pointer-events-none absolute inset-0 bg-[#18181B]"
                    :style="{ opacity: cardShades[idx] }"
                    aria-hidden="true"
                  />

                  <!-- Pill Kiri-Atas Minimal -->
                  <div
                    class="pointer-events-none absolute top-4 left-4 z-10 inline-flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-md border border-stone-200/80 px-3 py-1.5 shadow-xs"
                  >
                    <span class="font-mono text-[11px] font-bold tabular-nums text-[#B45309]">
                      {{ card.code }}
                    </span>
                    <span class="h-3 w-px bg-stone-300" aria-hidden="true" />
                    <span class="font-mono text-[10px] font-semibold tracking-wider text-zinc-700">
                      {{ card.tag }}
                    </span>
                  </div>

                  <!-- Scrim Bawah + Judul + Hover-Reveal Deskripsi & CTA -->
                  <div
                    class="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-zinc-950/85 via-zinc-950/35 to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-95"
                    aria-hidden="true"
                  />
                  <div
                    class="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-4 p-6"
                  >
                    <div class="min-w-0 flex-1">
                      <h3
                        class="font-heading text-2xl font-extrabold tracking-tight text-white"
                      >
                        {{ card.title }}
                      </h3>
                      <p
                        class="max-h-0 overflow-hidden text-sm text-stone-200 opacity-0 translate-y-1 transition-all duration-300 group-hover:mt-1 group-hover:max-h-14 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:mt-1 group-focus-within:max-h-14 group-focus-within:opacity-100 group-focus-within:translate-y-0"
                      >
                        {{ card.desc }}
                      </p>
                    </div>
                    <RouterLink
                      :to="{ name: card.routeName }"
                      class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FEBC2C] px-4 py-2 text-xs font-bold text-zinc-950 shadow-sm transition-all duration-200 hover:bg-[#FFF500] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEBC2C]"
                    >
                      <span>{{ card.cta }}</span>
                      <EduIcon name="arrow_forward" class="text-[15px]" />
                    </RouterLink>
                  </div>
                </article>
              </div>
            </div>

            <!-- Mobile (< lg): Daftar Kartu Vertikal Ringkas -->
            <div class="lg:hidden space-y-4">
              <article
                v-for="card in INNOVATION_CARDS"
                :key="card.code"
                class="overflow-hidden rounded-[24px] border border-stone-200/90 bg-white shadow-xs"
              >
                <div class="relative aspect-[16/10] w-full overflow-hidden bg-stone-100">
                  <LightweightDemoVideo
                    :src="card.video"
                    :poster="card.poster"
                    :alt="card.title"
                    :active="true"
                    aspect-class="w-full h-full"
                  />
                  <div
                    class="pointer-events-none absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 font-mono text-[10px] font-bold text-[#92400E] shadow-xs tabular-nums"
                  >
                    <span>{{ card.code }}</span>
                    <span>·</span>
                    <span>{{ card.tag }}</span>
                  </div>
                </div>
                <div class="flex items-center justify-between gap-3 p-4">
                  <div class="min-w-0">
                    <h3 class="font-heading text-base font-extrabold text-zinc-900">
                      {{ card.title }}
                    </h3>
                    <p class="mt-0.5 text-xs text-[#57534E]">
                      {{ card.desc }}
                    </p>
                  </div>
                  <RouterLink
                    :to="{ name: card.routeName }"
                    class="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FEBC2C] px-3.5 py-2 text-[11px] font-bold text-zinc-950"
                  >
                    <span>{{ card.cta }}</span>
                    <EduIcon name="arrow_forward" class="text-[14px]" />
                  </RouterLink>
                </div>
              </article>
            </div>

            <!-- Kolom Kanan: Kartu Cek Desa (#FEBC2C) Proporsional -->
            <div class="lg:col-span-4">
              <div
                class="rounded-[28px] bg-[#FEBC2C] border border-[#EAB308]/60 p-6 shadow-xs text-zinc-900"
              >
                <span
                  class="inline-block font-mono text-[10px] font-bold tracking-wider uppercase text-[#92400E]"
                >
                  Cek Lokasi Faktual
                </span>
                <h3
                  class="mt-1.5 font-heading text-balance text-xl font-extrabold leading-snug text-zinc-900"
                >
                  Cek Zona Bahaya Lokasimu.
                </h3>
                <p class="mt-2 text-xs leading-relaxed text-zinc-900/80">
                  Periksa jarak desa Anda ke puncak gunung api dan zona KRB resmi.
                </p>

                <form class="mt-4 flex items-center gap-2" @submit.prevent="handleCheckVillage">
                  <input
                    v-model="villageCheckQuery"
                    type="text"
                    placeholder="Cari desa atau kecamatan..."
                    class="h-10 min-w-0 flex-1 rounded-xl border border-zinc-900/20 bg-white px-3.5 text-xs text-zinc-900 placeholder:text-stone-500 focus:border-zinc-900 focus:outline-none"
                  />
                  <button
                    type="submit"
                    class="h-10 shrink-0 cursor-pointer rounded-full bg-[#18181B] px-5 text-xs font-bold text-white transition hover:bg-zinc-800"
                  >
                    Cek
                  </button>
                </form>

                <button
                  type="button"
                  class="mt-3 flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white/85 px-3.5 text-xs font-bold text-zinc-900 transition hover:bg-white"
                  @click="handleCheckMyGps"
                >
                  <EduIcon name="my_location" class="text-[15px]" />
                  <span>Cek Otomatis Pakai GPS Saya</span>
                </button>

                <p class="mt-4 border-t border-zinc-900/10 pt-3 font-mono text-[10px] text-zinc-900/75">
                  Sumber: MAGMA Indonesia, PVMBG
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 4. FULL-BLEED DARK PWA SECTION (100DVH) ==================== -->
    <section
      ref="pwaSectionRef"
      class="relative w-full min-h-[100dvh] lg:min-h-[100dvh] bg-[#0D0E10] text-white flex flex-col justify-center overflow-hidden pt-24 pb-12 lg:pt-28 lg:pb-14 lg:snap-start"
    >
      <!-- Garis transisi halus & ambient glow atas -->
      <div
        class="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#FEBC2C]/35 to-transparent"
        aria-hidden="true"
      />
      <div
        class="pwa-ambient-glow pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        aria-hidden="true"
      />

      <div
        class="relative z-10 w-full max-w-4xl mx-auto px-6 lg:px-8 flex flex-col items-center justify-center gap-7 lg:gap-9"
      >
        <!-- Header Tengah Minimalis + Denyut Cincin Sinyal Offline -->
        <div class="flex flex-col items-center text-center gap-3">
          <div
            class="pwa-reveal-item relative w-12 h-12 mb-1 flex items-center justify-center"
            :class="pwaRevealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'"
            style="transition-delay: 0ms"
          >
            <span
              class="pwa-signal-ring pointer-events-none absolute inset-0 rounded-2xl border border-[#FEBC2C]/30"
              aria-hidden="true"
            />
            <span
              class="pwa-signal-ring pwa-signal-ring-delay pointer-events-none absolute inset-0 rounded-2xl border border-[#FEBC2C]/30"
              aria-hidden="true"
            />
            <div
              class="relative w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/10 text-[#FEBC2C] flex items-center justify-center backdrop-blur-sm"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <rect x="6" y="2" width="12" height="20" rx="2.5" />
                <path d="M12 18h.01" />
                <path d="M9.5 8.5a3.5 3.5 0 0 1 5 0" />
              </svg>
            </div>
          </div>

          <h2
            class="pwa-reveal-item font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.1] text-white text-balance"
            :class="pwaRevealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'"
            style="transition-delay: 90ms"
          >
            Pasang MAGMA SPACE
          </h2>

          <p
            class="pwa-reveal-item text-sm sm:text-[15px] text-zinc-400 leading-relaxed max-w-xl text-pretty"
            :class="pwaRevealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'"
            style="transition-delay: 160ms"
          >
            Akses peta, simulasi 3D, dan evakuasi langsung dari layar utama—tetap siap saat sinyal
            terputus.
          </p>
        </div>

        <!-- Grid 2x2 Fitur Ringkas (Tanpa Bingkai Kartu Berat) -->
        <div
          class="w-full grid grid-cols-1 sm:grid-cols-2 gap-x-10 lg:gap-x-14 gap-y-5 lg:gap-y-7"
        >
          <div
            v-for="benefit in PWA_BENEFITS"
            :key="benefit.key"
            class="pwa-reveal-item group flex items-start gap-4"
            :class="pwaRevealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'"
            :style="{ transitionDelay: benefit.delay }"
          >
            <div
              class="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 text-[#FEBC2C] shrink-0 flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:border-[#FEBC2C]/45 group-hover:bg-[#FEBC2C]/10"
            >
              <svg
                v-if="benefit.key === 'offline'"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="transition-transform duration-300 group-hover:scale-105"
                aria-hidden="true"
              >
                <path d="M2 2l20 20" />
                <path d="M8.5 16.5a5 5 0 0 1 7 0" />
                <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
                <path d="M19 12.859a10 10 0 0 0-2.007-1.523" />
                <path d="M2 8.82a15 15 0 0 1 4.177-2.643" />
                <path d="M22 8.82a15 15 0 0 0-11.288-3.764" />
                <path d="M12 20h.01" />
              </svg>
              <svg
                v-else-if="benefit.key === 'bolt'"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="transition-transform duration-300 group-hover:scale-105"
                aria-hidden="true"
              >
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
              </svg>
              <svg
                v-else-if="benefit.key === 'devices'"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="transition-transform duration-300 group-hover:scale-105"
                aria-hidden="true"
              >
                <rect x="2" y="4" width="14" height="10" rx="2" />
                <path d="M6 18h6" />
                <rect x="16" y="10" width="6" height="10" rx="1.5" />
              </svg>
              <svg
                v-else
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="transition-transform duration-300 group-hover:scale-105"
                aria-hidden="true"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="M12 8v4" />
                <path d="M12 16h.01" />
              </svg>
            </div>

            <div class="min-w-0">
              <h3
                class="font-display text-[15px] font-bold text-white leading-snug transition-colors duration-300 group-hover:text-[#FEBC2C]"
              >
                {{ benefit.title }}
              </h3>
              <p class="text-[13px] text-zinc-400 leading-relaxed mt-1">
                {{ benefit.desc }}
              </p>
            </div>
          </div>
        </div>

        <!-- Kotak Instalasi Bawah + Pointer Spotlight & Tombol Sheen -->
        <div
          ref="pwaCtaCardRef"
          class="pwa-reveal-item group/cta relative overflow-hidden w-full rounded-2xl bg-white/[0.03] border border-white/10 px-6 py-5 lg:px-8 lg:py-6 text-center flex flex-col items-center gap-3.5 transition-colors duration-300 hover:border-white/20"
          :class="pwaRevealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'"
          style="transition-delay: 440ms"
          @pointermove="onPwaCtaPointerMove"
        >
          <div
            class="pwa-cta-spotlight pointer-events-none absolute inset-0 opacity-0 md:group-hover/cta:opacity-100 transition-opacity duration-300"
            :style="{
              background:
                'radial-gradient(360px circle at var(--mx, 50%) var(--my, 50%), rgba(254,188,44,0.10), transparent 65%)',
            }"
            aria-hidden="true"
          />

          <div class="relative z-10 flex flex-col items-center gap-3 w-full">
            <h3 class="font-display text-lg lg:text-xl font-bold text-white leading-tight">
              Siap Kapan Saja di Perangkat Anda
            </h3>

            <p class="text-xs sm:text-sm text-zinc-400 text-pretty">
              Gratis tanpa Play Store atau App Store · Mendukung Android, iOS, Windows, dan macOS.
            </p>

            <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
              <div
                v-if="isStandalone"
                class="inline-flex items-center gap-2 min-h-10 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-5 py-2.5 text-xs sm:text-sm font-bold text-emerald-300"
              >
                <EduIcon name="check_circle" class="text-[18px]" />
                <span>Aplikasi Sudah Terpasang di Perangkat Ini</span>
              </div>
              <button
                v-else
                type="button"
                class="group relative overflow-hidden inline-flex cursor-pointer items-center justify-center gap-2 min-h-10 px-5 py-2.5 rounded-full bg-[#FEBC2C] hover:brightness-95 text-[#18181B] text-xs sm:text-sm font-bold transition-all duration-300 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#FEBC2C] focus-visible:outline-offset-2"
                @click="handleInstallPwa"
              >
                <span
                  class="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/40 to-transparent skew-x-[-20deg]"
                  aria-hidden="true"
                />
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="transition-transform duration-300 group-hover:translate-y-0.5"
                  aria-hidden="true"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Pasang Aplikasi Sekarang</span>
              </button>

              <RouterLink
                :to="{ name: 'evacuation' }"
                class="group inline-flex items-center justify-center gap-2 min-h-10 px-5 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-white/30 text-white text-xs sm:text-sm font-semibold transition-all duration-300 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#FEBC2C] focus-visible:outline-offset-2"
              >
                <span>Panduan Evakuasi</span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="transition-transform duration-300 group-hover:translate-x-0.5"
                  aria-hidden="true"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </RouterLink>
            </div>

            <p
              v-if="pwaInstallHint"
              class="max-w-xl rounded-xl border border-[#FEBC2C]/30 bg-white/8 px-4 py-2 text-xs leading-relaxed text-amber-200"
            >
              {{ pwaInstallHint }}
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 5. FOOTER BERSIH 4 KOLOM ==================== -->
    <footer class="border-t border-zinc-200/80 bg-white lg:snap-end">
      <div class="mx-auto max-w-7xl px-4 pt-14 pb-10 sm:px-8 lg:pt-16 lg:pb-12">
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
                  class="inline-flex min-h-8 items-center cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'home' })"
                >
                  Beranda
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 items-center cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'information' })"
                >
                  Peta &amp; Pantauan
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 items-center cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'evacuation' })"
                >
                  Rute Evakuasi &amp; Posko
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 items-center cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'about' })"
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
                  class="inline-flex min-h-8 items-center cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'education-simulation' })"
                >
                  Simulasi Multi-Bahaya 3D
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 items-center cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'education-glossary' })"
                >
                  Glosarium Geologi 3D
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 items-center cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'education-bag' })"
                >
                  Tas Siaga Bencana 3D
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex min-h-8 items-center cursor-pointer hover:text-zinc-900"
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
          <p>Bukan kanal peringatan resmi PVMBG • Selalu ikuti arahan petugas BPBD setempat.</p>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
@keyframes heroEnter {
  from {
    opacity: 0;
    transform: translate3d(0, 16px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

.hero-stagger {
  animation: heroEnter 600ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.fade-stage-enter-active,
.fade-stage-leave-active {
  transition:
    opacity 220ms ease,
    transform 220ms ease;
}

.fade-stage-enter-from,
.fade-stage-leave-to {
  opacity: 0;
  transform: translate3d(0, 4px, 0);
}

.pwa-reveal-item {
  transition:
    opacity 700ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 700ms cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes pwaAmbientBreath {
  0%,
  100% {
    opacity: 0.65;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.06);
  }
}

.pwa-ambient-glow {
  background: radial-gradient(
    ellipse 55% 60% at 50% 0%,
    rgba(254, 188, 44, 0.09) 0%,
    transparent 72%
  );
  transform-origin: top center;
  animation: pwaAmbientBreath 7s ease-in-out infinite;
}

@keyframes pwaSignalPulse {
  0% {
    opacity: 0.55;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: scale(1.75);
  }
}

.pwa-signal-ring {
  animation: pwaSignalPulse 3.2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

.pwa-signal-ring-delay {
  animation-delay: 1.6s;
}

@media (min-width: 1024px) {
  :global(html.landing-scroll-snap) {
    scroll-snap-type: y proximity;
  }
}

@media (prefers-reduced-motion: reduce) {
  :global(html.landing-scroll-snap) {
    scroll-snap-type: none;
  }
  .hero-stagger {
    animation: none;
  }
  .fade-stage-enter-active,
  .fade-stage-leave-active {
    transition: none;
  }
  .pwa-reveal-item,
  .pwa-ambient-glow,
  .pwa-signal-ring,
  .pwa-cta-spotlight {
    opacity: 1 !important;
    transform: none !important;
    transition: none !important;
    animation: none !important;
  }
  .pwa-signal-ring,
  .pwa-cta-spotlight {
    display: none;
  }
}
</style>
