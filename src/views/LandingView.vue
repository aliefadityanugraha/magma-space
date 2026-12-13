<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import EduIcon from '@/features/education/components/EduIcon.vue'
import { useInformationStore } from '@/features/information/store/useInformationStore'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'

const router = useRouter()
const infoStore = useInformationStore()
const { isOnline, canInstall, isIosSafari, isStandalone, promptInstall } = usePwaOfflineSync()

const heroAlertInput = ref('')
const heroAlertFeedback = ref('')
const villageCheckQuery = ref('')
const pwaInstallHint = ref('')
const innovationStart = ref(0)

const PWA_PLATFORMS = [
  { label: 'Android', icon: 'android' },
  { label: 'iOS', icon: 'phone_iphone' },
  { label: 'Windows', icon: 'desktop_windows' },
  { label: 'macOS', icon: 'laptop_mac' },
]

const PWA_BENEFITS = [
  {
    icon: 'cloud_off',
    title: 'Siap Tanpa Sinyal (Offline-First)',
    desc: 'Peta cache, kontak darurat 112, panduan keselamatan & checklist tas siaga tetap terbuka saat jaringan terputus.',
  },
  {
    icon: 'bolt',
    title: 'Ringan & Auto-Update',
    desc: 'Tanpa perlu unduh puluhan MB dari toko aplikasi—langsung terpasang di layar utama dan selalu terbarui otomatis.',
  },
  {
    icon: 'devices',
    title: 'Satu Aplikasi untuk Semua Layar',
    desc: 'Tampilan layar penuh (standalone) layaknya aplikasi native di smartphone Android, iPhone, tablet, hingga laptop.',
  },
]

const INNOVATION_CARDS = [
  {
    tag: 'Pemetaan',
    title: 'Peta Interaktif',
    desc: 'Pantau radius bahaya gunung api, gempa bumi dan potensi tsunami secara langsung.',
    cta: 'Buka Peta',
    image: '/gif/INFORMATION.gif',
    routeName: 'information',
  },
  {
    tag: 'Edukasi',
    title: 'Glosarium 3D',
    desc: 'Pahami struktur lempeng tektonik, tipe letusan, dan istilah geologi melalui visual interaktif.',
    cta: 'Jelajahi Materi',
    image: '/gif/3DSIMULASI.gif',
    routeName: 'education-glossary',
  },
  {
    tag: 'Keselamatan',
    title: 'Jalur Evakuasi',
    desc: 'Temukan rute penyelamatan tercepat dan lokasi posko pengungsian terdekat dari posisi Anda.',
    cta: 'Cek Rute Aman',
    image: '/gif/EVAKUASI.gif',
    routeName: 'evacuation',
  },
  {
    tag: 'Kesiapsiagaan',
    title: 'Tas Siaga 3D',
    desc: 'Checklist interaktif 3D Tas Siaga Bencana 72 jam serta kumpulan video & artikel resmi PVMBG.',
    cta: 'Buka Checklist',
    image: '/gif/TASSIAGA.gif',
    routeName: 'education-bag',
  },
]

const visibleInnovationCards = computed(() => {
  const total = INNOVATION_CARDS.length
  return [0, 1, 2].map((offset) => INNOVATION_CARDS[(innovationStart.value + offset) % total])
})

const innovationPaused = ref(false)
let innovationAutoTimer = null

function startInnovationAutoScroll() {
  stopInnovationAutoScroll()
  innovationAutoTimer = window.setInterval(() => {
    if (!innovationPaused.value) {
      shiftInnovationCards(1)
    }
  }, 4500)
}

function stopInnovationAutoScroll() {
  if (innovationAutoTimer) {
    window.clearInterval(innovationAutoTimer)
    innovationAutoTimer = null
  }
}

function shiftInnovationCards(delta) {
  const total = INNOVATION_CARDS.length
  innovationStart.value = (innovationStart.value + delta + total) % total
}

function handleManualShiftInnovation(delta) {
  shiftInnovationCards(delta)
  startInnovationAutoScroll()
}

onMounted(() => {
  startInnovationAutoScroll()
})

onBeforeUnmount(() => {
  stopInnovationAutoScroll()
})

const HERO_STATS = [
  { value: '127+', label: 'Gunung Api', icon: 'volcano' },
  { value: '24/7', label: 'Pantauan Real-time', icon: 'schedule' },
  { value: '500+', label: 'Sensor Seismik', icon: 'sensors' },
  { value: '38', label: 'Provinsi', icon: 'map' },
]

const OFFICIAL_PARTNERS = [
  { name: 'PVMBG', sub: 'Pusat Vulkanologi' },
  { name: 'Badan Geologi', sub: 'Kementerian ESDM' },
  { name: 'MAGMA Indonesia', sub: 'Open API v2' },
  { name: 'BMKG', sub: 'Meteorologi & Geofisika' },
  { name: 'BNPB', sub: 'Penanggulangan Bencana' },
  { name: 'BPBD', sub: 'Tanggap Daerah' },
]

const MONITORING_CARDS = [
  {
    title: 'Pemantauan Gunung Api',
    desc: 'Status Level I–IV, radius bahaya resmi, visual kawah/CCTV, dan data kegempaan vulkanik PVMBG.',
    icon: 'volcano',
    routeName: 'information',
    image: '/images/main/gunung.jpg',
    tag: 'VAR & VONA',
  },
  {
    title: 'Laporan Pemeriksaan Gerakan Tanah',
    desc: 'Peta kerentanan longsor, simulasi lereng 3D interaktif, dan rekomendasi teknis mitigasi wilayah.',
    icon: 'graphic_eq',
    routeName: 'education-simulation',
    image: '/images/main/letusan.jpg',
    tag: 'Gerakan Tanah',
  },
  {
    title: 'Analisis Geologi Gempa Bumi & Tsunami',
    desc: 'Kajian episenter, kedalaman hiposenter, potensi tsunami pesisir, serta rute evakuasi tercepat.',
    icon: 'directions_run',
    routeName: 'evacuation',
    image: '/images/main/tanah.jpg',
    tag: 'Gempa & Evakuasi',
  },
]

// Live / cached data dari useInformationStore (fallback aman saat offline)
const featuredVolcano = computed(() => {
  const list = Array.isArray(infoStore.volcanoes) ? infoStore.volcanoes : []
  if (!list.length) {
    return {
      name: 'Gunung Merapi',
      province: 'DI Yogyakarta & Jawa Tengah',
      level: 3,
      levelText: 'Level III Siaga',
      badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
    }
  }
  const sorted = [...list].sort(
    (a, b) => Number(b.ga_status || b.level || 1) - Number(a.ga_status || a.level || 1),
  )
  const top = sorted[0]
  const lv = Number(top.ga_status || top.level || 3)
  const rawName = String(top.ga_nama_gapi || top.name || 'Merapi')
  const name = /^gunung\b/i.test(rawName) ? rawName : `Gunung ${rawName}`
  const levelMap = {
    4: { text: 'Level IV Awas', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
    3: { text: 'Level III Siaga', cls: 'bg-orange-100 text-orange-800 border-orange-200' },
    2: { text: 'Level II Waspada', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
    1: { text: 'Level I Normal', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  }
  const meta = levelMap[lv] || levelMap[3]
  return {
    name,
    province: top.ga_prov_gapi || top.province || 'Indonesia',
    level: lv,
    levelText: meta.text,
    badgeClass: meta.cls,
  }
})

const latestQuake = computed(() => {
  const list = Array.isArray(infoStore.earthquakes) ? infoStore.earthquakes : []
  const q = list[0]
  if (!q) {
    return {
      magnitude: 'M 4.2',
      depth: 'Kedalaman 10 km',
      location: 'Wilayah Indonesia',
      tsunamiPotential: false,
    }
  }
  return {
    magnitude: q.magnitude ? `M ${q.magnitude}` : 'M 4.2',
    depth: q.depthKm ? `Kedalaman ${q.depthKm} km` : 'Kedalaman dangkal',
    location: q.area || q.lokasi || q.title || 'Wilayah Indonesia',
    tsunamiPotential: Boolean(q.tsunamiPotential),
  }
})

function handleActivateAlert() {
  const q = heroAlertInput.value.trim()
  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'default'
  ) {
    Notification.requestPermission().catch(() => {})
  }
  if (q) {
    heroAlertFeedback.value = `Peringatan untuk wilayah "${q}" disiapkan. Mengarahkan ke Peta...`
    window.setTimeout(() => {
      router.push({ name: 'information' })
    }, 650)
    return
  }
  heroAlertFeedback.value = 'Notifikasi peringatan dini aktif di perangkat ini.'
  window.setTimeout(() => {
    heroAlertFeedback.value = ''
  }, 4000)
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
</script>

<template>
  <div class="w-full bg-stone-50 font-sans text-zinc-900">
    <!-- ==================== 1. HERO SECTION (FULL-BLEED BACKGROUND) ==================== -->
    <section
      class="relative -mt-[74px] w-full overflow-hidden bg-white pt-[104px] pb-14 sm:pt-[120px] sm:pb-20"
    >
      <!-- Visual Backdrop Lanskap Gunung Bromo Full-Width + Gradasi Putih Lembut -->
      <div class="pointer-events-none absolute inset-0" aria-hidden="true">
        <img
          src="/images/main/bromo.jpg"
          alt=""
          fetchpriority="high"
          class="h-full w-full object-cover object-center"
        />
        <div
          class="absolute inset-0 bg-gradient-to-r from-white/95 via-white/80 to-white/15 lg:from-white/95 lg:via-white/78 lg:to-transparent"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-white via-transparent to-white/30" />
      </div>

      <div class="relative z-10 mx-auto max-w-7xl px-4 sm:px-8">
        <div class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <!-- Kolom Kiri: Headline, Deskripsi, 2 CTA Utama, 4 Statistik -->
          <div class="space-y-6 lg:col-span-7">
            <h1
              class="font-heading text-4xl font-extrabold tracking-tight leading-[1.08] sm:text-5xl lg:text-[3.5rem]"
            >
              <span class="block text-[#FEBC2C]">Magma Spaces,</span>
              <span class="block text-zinc-900">Pantau, Pelajari, Evakuasi.</span>
            </h1>

            <p class="max-w-xl text-sm leading-relaxed text-stone-600 sm:text-base">
              Platform pemantauan terpadu aktivitas gunung api, gempa bumi, tsunami, dan gerakan
              tanah berbasis data resmi PVMBG &amp; MAGMA Indonesia—lengkap dengan simulasi 3D dan
              koordinasi rute evakuasi siap tanpa sinyal.
            </p>

            <!-- 2 Tombol Aksi Utama (CTA) -->
            <div class="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#FEBC2C] px-6 py-3 text-xs font-extrabold text-zinc-900 shadow-sm transition hover:-translate-y-0.5 hover:brightness-95 sm:text-sm"
                @click="router.push({ name: 'information' })"
              >
                <EduIcon name="map" class="text-[18px]" />
                <span>Buka Peta Langsung</span>
              </button>
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-2 rounded-full border border-stone-200/90 bg-white/90 px-5 py-3 text-xs font-bold text-zinc-800 shadow-xs backdrop-blur-md transition hover:-translate-y-0.5 hover:border-zinc-300 hover:bg-white sm:text-sm"
                @click="router.push({ name: 'education-simulation' })"
              >
                <EduIcon name="view_in_ar" class="text-[18px] text-[#D99600]" />
                <span>Coba Simulasi 3D</span>
              </button>
            </div>

            <p v-if="heroAlertFeedback" class="text-xs font-semibold text-emerald-700">
              {{ heroAlertFeedback }}
            </p>

            <!-- 4 Kartu Statistik Melayang -->
            <div class="grid grid-cols-2 gap-3 pt-1 sm:gap-4 lg:grid-cols-4">
              <div
                v-for="stat in HERO_STATS"
                :key="stat.label"
                class="rounded-2xl border border-zinc-100/90 bg-white/90 p-3.5 shadow-xs backdrop-blur-md transition hover:-translate-y-0.5 hover:shadow-sm"
              >
                <p class="font-heading text-2xl font-extrabold tracking-tight text-zinc-900">
                  {{ stat.value }}
                </p>
                <p class="mt-0.5 text-[11px] font-medium text-stone-500">
                  {{ stat.label }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 2. SECTION MONITORING (LATAR PUTIH BERSIH) ==================== -->
    <section class="w-full bg-white py-12 sm:py-16">
      <div class="mx-auto max-w-7xl px-4 sm:px-8">
        <div class="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div class="max-w-2xl space-y-3">
            <span
              class="inline-flex items-center gap-1.5 rounded-full bg-[#FEBC2C]/18 px-3.5 py-1 text-[11px] font-bold tracking-widest text-[#B57600] uppercase"
            >
              <EduIcon name="radar" class="text-[14px]" />
              <span>MONITORING</span>
            </span>
            <h2
              class="font-heading text-3xl font-extrabold tracking-tight text-zinc-900 sm:text-4xl"
            >
              Pemantauan dan Analisis Risiko
              <span class="text-[#FEBC2C]">Bencana Geologi.</span>
            </h2>
            <p class="text-sm leading-relaxed text-stone-500 sm:text-base">
              Akses cepat data pengamatan vulkanologi, gerakan tanah, dan gempa bumi yang disajikan
              secara visual agar masyarakat dan relawan dapat mengambil keputusan mitigasi lebih
              dini.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FEBC2C] px-5 py-2.5 text-sm font-bold text-zinc-900 shadow-xs transition hover:brightness-95"
              @click="router.push({ name: 'information' })"
            >
              <EduIcon name="map" class="text-[18px]" />
              <span>Lihat Peta</span>
            </button>
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-stone-200 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-800 transition hover:bg-stone-100"
              @click="router.push({ name: 'education-simulation' })"
            >
              <span>Pelajari Lebih Lanjut</span>
            </button>
          </div>
        </div>

        <!-- 3 Kartu Visual Tinggi -->
        <div class="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          <button
            v-for="card in MONITORING_CARDS"
            :key="card.title"
            type="button"
            class="group relative flex min-h-[290px] cursor-pointer flex-col justify-between overflow-hidden rounded-3xl bg-zinc-900 p-6 text-left text-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
            @click="router.push({ name: card.routeName })"
          >
            <!-- Foto Latar + Gradasi Gelap agar Teks Kontras -->
            <img
              :src="card.image"
              alt=""
              loading="lazy"
              decoding="async"
              class="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
            />
            <div
              class="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/50 to-zinc-950/15"
              aria-hidden="true"
            />

            <div class="relative z-10 flex items-center justify-between">
              <span
                class="flex h-12 w-12 items-center justify-center rounded-full bg-white text-zinc-900 shadow-sm"
              >
                <EduIcon :name="card.icon" class="text-[22px]" />
              </span>
              <span
                class="rounded-full bg-black/35 px-3 py-1 text-[11px] font-semibold text-white/95 backdrop-blur-xs"
              >
                {{ card.tag }}
              </span>
            </div>

            <div class="relative z-10 mt-12 space-y-2">
              <h3 class="font-heading text-xl font-bold leading-snug text-white">
                {{ card.title }}
              </h3>
              <p class="text-xs leading-relaxed text-white/85 sm:text-[13px]">
                {{ card.desc }}
              </p>
              <span class="inline-flex items-center gap-1 pt-2 text-xs font-bold text-[#FEBC2C]">
                <span>Jelajahi</span>
                <EduIcon
                  name="arrow_forward"
                  class="text-[15px] transition-transform group-hover:translate-x-1"
                />
              </span>
            </div>
          </button>
        </div>
      </div>
    </section>

    <!-- ==================== 4. INOVASI UNTUK KEMANUSIAAN ==================== -->
    <section class="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
      <!-- Top Bar: Badge Kiri + Tombol Panah Kanan -->
      <div class="flex items-center justify-between gap-4">
        <span
          class="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 py-1.5 text-[11px] font-bold tracking-wider text-zinc-700 uppercase shadow-2xs"
        >
          <EduIcon name="auto_awesome" class="text-[14px] text-zinc-600" />
          <span>Inovasi untuk Kemanusiaan</span>
        </span>

        <div class="flex items-center gap-2">
          <button
            type="button"
            aria-label="Kartu sebelumnya"
            class="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-2xs transition hover:border-zinc-300 hover:bg-stone-50"
            @click="handleManualShiftInnovation(-1)"
          >
            <EduIcon name="arrow_back" class="text-[18px]" />
          </button>
          <button
            type="button"
            aria-label="Kartu berikutnya"
            class="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-2xs transition hover:border-zinc-300 hover:bg-stone-50"
            @click="handleManualShiftInnovation(1)"
          >
            <EduIcon name="arrow_forward" class="text-[18px]" />
          </button>
        </div>
      </div>

      <!-- Main Row: 3 Kartu Putih Bergambar (Auto-Scroll 4 Kartu) + 1 Kolom Kanan (Judul + Kartu Kuning) -->
      <div
        class="mt-6 grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4"
        @mouseenter="innovationPaused = true"
        @mouseleave="innovationPaused = false"
        @focusin="innovationPaused = true"
        @focusout="innovationPaused = false"
      >
        <div
          v-for="card in visibleInnovationCards"
          :key="card.title"
          class="group flex flex-col justify-between rounded-3xl border border-zinc-100 bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#FEBC2C]/60 hover:shadow-md"
        >
          <div>
            <!-- Thumbnail Image + Badge Putih di Kiri Bawah -->
            <div class="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-stone-100">
              <img
                :src="card.image"
                :alt="card.title"
                loading="lazy"
                decoding="async"
                class="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
              />
              <span
                class="absolute bottom-2.5 left-2.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-zinc-800 shadow-xs backdrop-blur-xs"
              >
                {{ card.tag }}
              </span>
            </div>

            <h3 class="font-heading mt-4 text-lg font-extrabold tracking-tight text-zinc-900">
              {{ card.title }}
            </h3>
            <p class="mt-1.5 text-xs leading-relaxed text-stone-500 sm:text-[13px]">
              {{ card.desc }}
            </p>
          </div>

          <button
            type="button"
            class="mt-6 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#FEBC2C] hover:text-[#D99600]"
            @click="router.push({ name: card.routeName })"
          >
            <span>{{ card.cta }}</span>
            <EduIcon
              name="arrow_forward"
              class="text-[15px] transition-transform group-hover:translate-x-1"
            />
          </button>
        </div>

        <!-- Kolom 4 Kanan: Judul "Langkah Nyata. Mitigasi Tepat." + Kartu Kuning CTA -->
        <div class="flex flex-col justify-between gap-5">
          <div class="pt-1">
            <h2
              class="font-heading text-2xl font-extrabold leading-tight tracking-tight text-zinc-900 sm:text-[26px]"
            >
              Langkah Nyata.<br />Mitigasi Tepat.
            </h2>
            <p class="mt-2.5 text-xs leading-relaxed text-stone-500 sm:text-[13px]">
              Akses perangkat pemantauan publik untuk mengurangi risiko bencana geologi di
              lingkungan Anda.
            </p>
          </div>

          <div class="rounded-3xl bg-[#FFF500]/90 p-5 text-zinc-900 shadow-xs">
            <h3 class="font-heading text-lg font-extrabold leading-snug text-zinc-900">
              Cek Zona Bahaya Lokasimu.
            </h3>
            <p class="mt-2 text-xs leading-relaxed text-zinc-800/85">
              Periksa apakah desa atau lokasi Anda saat ini berada dalam radius bahaya gunung api,
              gempa, atau gerakan tanah.
            </p>

            <form
              class="mt-4 flex items-center gap-1 rounded-full bg-white p-1 shadow-2xs"
              @submit.prevent="handleCheckVillage"
            >
              <input
                v-model="villageCheckQuery"
                type="text"
                placeholder="Cari desa atau kecamatan..."
                class="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-xs text-zinc-900 placeholder:text-stone-400 focus:outline-none"
              />
              <button
                type="submit"
                class="shrink-0 cursor-pointer rounded-full bg-[#FEBC2C] px-4 py-1.5 text-xs font-bold text-zinc-900 transition hover:brightness-95"
              >
                Cek
              </button>
            </form>

            <button
              type="button"
              class="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-zinc-900/10 px-3 py-2 text-[11px] font-bold text-zinc-900 transition hover:bg-zinc-900/15"
              @click="handleCheckMyGps"
            >
              <EduIcon name="my_location" class="text-[15px]" />
              <span>Cek Otomatis Pakai GPS Saya</span>
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 5. PROMOSI INSTALL PWA (READY ALL PLATFORM) ==================== -->
    <section class="w-full border-t border-zinc-100 bg-white py-12 sm:py-16">
      <div class="mx-auto max-w-7xl px-4 sm:px-8">
        <div
          class="relative overflow-hidden rounded-3xl bg-zinc-900 p-6 text-white shadow-lg sm:p-10 lg:p-12"
        >
          <!-- Aksen Cahaya Hangat Halus -->
          <div
            class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_88%_18%,rgba(254,188,44,0.28),transparent_52%),radial-gradient(circle_at_12%_90%,rgba(255,245,0,0.12),transparent_45%)]"
            aria-hidden="true"
          />

          <div class="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            <!-- Kolom Kiri: Headline, Deskripsi, CTA Pasang, Badge All Platform -->
            <div class="space-y-5 lg:col-span-7">
              <span
                class="inline-flex items-center gap-1.5 rounded-full border border-[#FEBC2C]/35 bg-[#FEBC2C]/15 px-3.5 py-1 text-[11px] font-bold tracking-wider text-[#FEBC2C] uppercase"
              >
                <EduIcon name="install_mobile" class="text-[14px]" />
                <span>Ready All Platform • PWA Offline-First</span>
              </span>

              <h2
                class="font-heading text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl"
              >
                Pasang MAGMA SPACE
                <span class="block text-[#FEBC2C]">di Semua Perangkat Anda.</span>
              </h2>

              <p class="max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-[15px]">
                Akses peta gunung api, simulasi 3D, checklist tas siaga, dan rute evakuasi langsung
                dari layar utama—ringan tanpa perlu Play Store atau App Store, tetap siap dipakai
                saat sinyal terputus.
              </p>

              <!-- Tombol Pasang / Status Terpasang -->
              <div class="flex flex-wrap items-center gap-3 pt-1">
                <div
                  v-if="isStandalone"
                  class="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-5 py-2.5 text-xs font-bold text-emerald-300 sm:text-sm"
                >
                  <EduIcon name="check_circle" class="text-[18px]" />
                  <span>Aplikasi Sudah Terpasang di Perangkat Ini</span>
                </div>
                <button
                  v-else
                  type="button"
                  class="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#FEBC2C] px-6 py-3 text-xs font-extrabold text-zinc-900 shadow-sm transition hover:-translate-y-0.5 hover:brightness-95 sm:text-sm"
                  @click="handleInstallPwa"
                >
                  <EduIcon name="download" class="text-[18px]" />
                  <span>Pasang Aplikasi Sekarang</span>
                </button>
              </div>

              <p
                v-if="pwaInstallHint"
                class="max-w-xl rounded-2xl border border-[#FEBC2C]/30 bg-white/8 px-4 py-2.5 text-xs leading-relaxed text-amber-200"
              >
                {{ pwaInstallHint }}
              </p>

              <!-- Badge Platform Didukung -->
              <div class="flex flex-wrap items-center gap-2 pt-2">
                <span
                  v-for="plat in PWA_PLATFORMS"
                  :key="plat.label"
                  class="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/6 px-3 py-1.5 text-[11px] font-semibold text-zinc-200"
                >
                  <EduIcon :name="plat.icon" class="text-[15px] text-[#FEBC2C]" />
                  <span>{{ plat.label }}</span>
                </span>
              </div>
            </div>

            <!-- Kolom Kanan: 3 Keunggulan Ringkas PWA -->
            <div class="space-y-3 lg:col-span-5">
              <div
                v-for="benefit in PWA_BENEFITS"
                :key="benefit.title"
                class="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md"
              >
                <span
                  class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEBC2C]/18 text-[#FEBC2C]"
                >
                  <EduIcon :name="benefit.icon" class="text-[20px]" />
                </span>
                <div>
                  <h3 class="font-heading text-sm font-bold text-white">{{ benefit.title }}</h3>
                  <p class="mt-1 text-xs leading-relaxed text-zinc-300/90">{{ benefit.desc }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 6. FOOTER BERSIH 4 KOLOM ==================== -->
    <footer class="border-t border-zinc-100 bg-white">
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
                  class="cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'home' })"
                >
                  Beranda
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'information' })"
                >
                  Peta &amp; Pantauan
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'evacuation' })"
                >
                  Rute Evakuasi &amp; Posko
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
                  class="cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'education-simulation' })"
                >
                  Simulasi Multi-Bahaya 3D
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'education-glossary' })"
                >
                  Glosarium Geologi 3D
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="cursor-pointer hover:text-zinc-900"
                  @click="router.push({ name: 'education-bag' })"
                >
                  Tas Siaga Bencana 3D
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="cursor-pointer hover:text-zinc-900"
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
          class="mt-8 flex flex-col items-center justify-between gap-2 border-t border-zinc-100 pt-6 text-[11px] text-stone-400 sm:flex-row"
        >
          <p>&copy; 2026 MAGMA SPACE Indonesia. Seluruh hak cipta dilindungi.</p>
          <p>Bukan kanal peringatan resmi PVMBG • Selalu ikuti arahan petugas BPBD setempat.</p>
        </div>
      </div>
    </footer>
  </div>
</template>
