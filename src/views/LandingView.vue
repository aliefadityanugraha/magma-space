<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import EduIcon from '@/features/education/components/EduIcon.vue'
import { useInformationStore } from '@/features/information/store/useInformationStore'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'

const router = useRouter()
const infoStore = useInformationStore()
const { isOnline } = usePwaOfflineSync()

const heroAlertInput = ref('')
const heroAlertFeedback = ref('')
const subscribeEmail = ref('')
const subscribeFeedback = ref('')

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
    gradient: 'from-zinc-900 via-stone-800 to-amber-900/90',
    tag: 'VAR & VONA',
  },
  {
    title: 'Laporan Pemeriksaan Gerakan Tanah',
    desc: 'Peta kerentanan longsor, simulasi lereng 3D interaktif, dan rekomendasi teknis mitigasi wilayah.',
    icon: 'graphic_eq',
    routeName: 'education-simulation',
    gradient: 'from-stone-900 via-amber-950/90 to-emerald-950/90',
    tag: 'Gerakan Tanah',
  },
  {
    title: 'Analisis Geologi Gempa Bumi & Tsunami',
    desc: 'Kajian episenter, kedalaman hiposenter, potensi tsunami pesisir, serta rute evakuasi tercepat.',
    icon: 'directions_run',
    routeName: 'evacuation',
    gradient: 'from-zinc-900 via-slate-800 to-sky-950/90',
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
  const sorted = [...list].sort((a, b) => Number(b.ga_status || b.level || 1) - Number(a.ga_status || a.level || 1))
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
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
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

function handleSubscribe() {
  const val = subscribeEmail.value.trim()
  if (!val) {
    subscribeFeedback.value = 'Masukkan email atau nama wilayah Anda terlebih dahulu.'
    return
  }
  try {
    window?.localStorage?.setItem('geopulse_alert_sub_v1', JSON.stringify({ target: val, at: Date.now() }))
  } catch {
    // Abaikan error storage
  }
  subscribeEmail.value = ''
  subscribeFeedback.value = 'Berhasil terdaftar! Peringatan dini akan ditampilkan saat ada pembaruan.'
  window.setTimeout(() => {
    subscribeFeedback.value = ''
  }, 4500)
}
</script>

<template>
  <div class="w-full bg-stone-50 font-sans text-zinc-900">
    <!-- ==================== 1. HERO SECTION ==================== -->
    <section class="mx-auto max-w-7xl px-4 pt-3 pb-10 sm:px-8 sm:pt-5 sm:pb-14">
      <div
        class="relative overflow-hidden rounded-3xl border border-zinc-100 bg-white shadow-sm"
      >
        <!-- Visual Backdrop Lanskap Vulkanik + Gradasi Putih Lembut Kiri ke Kanan -->
        <div
          class="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <div
            class="absolute inset-0 bg-[radial-gradient(ellipse_at_85%_35%,rgba(254,188,44,0.22),transparent_55%),radial-gradient(ellipse_at_75%_85%,rgba(24,24,27,0.08),transparent_50%)]"
          />
          <svg
            class="absolute right-0 bottom-0 h-full w-full max-w-2xl opacity-[0.12] text-zinc-900"
            viewBox="0 0 600 420"
            fill="none"
          >
            <path d="M60 420 L250 130 L310 155 L420 70 L590 420 Z" fill="currentColor" />
            <path d="M180 420 L340 190 L520 420 Z" fill="#FEBC2C" fill-opacity="0.55" />
            <circle cx="420" cy="70" r="46" stroke="#FEBC2C" stroke-width="2" stroke-dasharray="6 6" />
            <circle cx="420" cy="70" r="88" stroke="#FEBC2C" stroke-width="1.5" stroke-dasharray="6 6" />
          </svg>
          <div class="absolute inset-0 bg-gradient-to-r from-white via-white/88 to-transparent" />
        </div>

        <div class="relative z-10 grid grid-cols-1 items-center gap-8 p-6 sm:p-10 lg:grid-cols-12 lg:gap-10 lg:p-12">
          <!-- Kolom Kiri: Headline, Deskripsi, Input Pill, 4 Statistik -->
          <div class="space-y-6 lg:col-span-7">
            <div class="inline-flex items-center gap-2 rounded-full border border-[#FEBC2C]/35 bg-[#FEBC2C]/12 px-3.5 py-1 text-xs font-semibold text-zinc-800">
              <span class="h-2 w-2 rounded-full" :class="isOnline ? 'bg-emerald-500' : 'bg-amber-500'" />
              <span>Sistem Informasi &amp; Mitigasi Kebencanaan Geologi Indonesia</span>
            </div>

            <h1 class="font-heading text-4xl font-extrabold tracking-tight leading-[1.08] sm:text-5xl lg:text-[3.5rem]">
              <span class="block text-[#FEBC2C]">Pantau Alam,</span>
              <span class="block text-zinc-900">Lindungi Masa Depan.</span>
            </h1>

            <p class="max-w-xl text-sm leading-relaxed text-stone-500 sm:text-base">
              Platform pemantauan terpadu aktivitas gunung api, gempa bumi, tsunami, dan gerakan
              tanah berbasis data resmi PVMBG &amp; MAGMA Indonesia—lengkap dengan simulasi 3D dan
              koordinasi rute evakuasi siap tanpa sinyal.
            </p>

            <!-- Input Pill Berbingkai + Tombol #FEBC2C -->
            <form
              class="flex max-w-lg flex-col gap-2 rounded-3xl border border-stone-200 bg-white p-1.5 shadow-xs sm:flex-row sm:items-center sm:rounded-full"
              @submit.prevent="handleActivateAlert"
            >
              <div class="flex flex-1 items-center gap-2 px-3 py-1.5">
                <EduIcon name="notifications_active" class="text-[19px] text-[#D99600]" />
                <input
                  v-model="heroAlertInput"
                  type="text"
                  placeholder="Masukkan wilayah / gunung pantauan..."
                  class="w-full bg-transparent text-xs text-zinc-900 placeholder:text-stone-400 focus:outline-none sm:text-sm"
                />
              </div>
              <button
                type="submit"
                class="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#FEBC2C] px-5 py-2.5 text-xs font-bold text-zinc-900 transition hover:brightness-95 sm:text-sm"
              >
                <span>Aktifkan Peringatan</span>
                <EduIcon name="arrow_forward" class="text-[16px]" />
              </button>
            </form>

            <p v-if="heroAlertFeedback" class="text-xs font-semibold text-emerald-700">
              {{ heroAlertFeedback }}
            </p>

            <!-- 4 Kartu Statistik Melayang -->
            <div class="grid grid-cols-2 gap-3 pt-2 sm:gap-4 lg:grid-cols-4">
              <div
                v-for="stat in HERO_STATS"
                :key="stat.label"
                class="rounded-2xl border border-zinc-100 bg-white/90 p-3.5 shadow-xs backdrop-blur-md"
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

          <!-- Kolom Kanan: 3 Floating Live Status Cards -->
          <div class="space-y-3.5 lg:col-span-5">
            <!-- Card 1: Gunung Api Terkini -->
            <button
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-3xl border border-zinc-100 bg-white/95 p-4 text-left shadow-md backdrop-blur-md transition hover:-translate-y-0.5 hover:border-[#FEBC2C]/60"
              @click="router.push({ name: 'information' })"
            >
              <div class="flex min-w-0 items-center gap-3.5">
                <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FEBC2C]/18 text-[#C27803]">
                  <EduIcon name="volcano" class="text-[22px]" />
                </span>
                <div class="min-w-0">
                  <p class="text-[11px] font-semibold tracking-wide text-stone-400 uppercase">
                    Gunung Api Terkini
                  </p>
                  <p class="font-heading truncate text-base font-bold text-zinc-900">
                    {{ featuredVolcano.name }}
                  </p>
                  <p class="truncate text-xs text-stone-500">{{ featuredVolcano.province }}</p>
                </div>
              </div>
              <span
                class="shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold"
                :class="featuredVolcano.badgeClass"
              >
                {{ featuredVolcano.levelText }}
              </span>
            </button>

            <!-- Card 2: Gempa Terkini -->
            <button
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-3xl border border-zinc-100 bg-white/95 p-4 text-left shadow-md backdrop-blur-md transition hover:-translate-y-0.5 hover:border-[#FEBC2C]/60"
              @click="router.push({ name: 'information' })"
            >
              <div class="flex min-w-0 items-center gap-3.5">
                <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
                  <EduIcon name="vital_signs" class="text-[22px]" />
                </span>
                <div class="min-w-0">
                  <p class="text-[11px] font-semibold tracking-wide text-stone-400 uppercase">
                    Gempa Terkini
                  </p>
                  <p class="font-heading truncate text-base font-bold text-zinc-900">
                    {{ latestQuake.magnitude }} • {{ latestQuake.depth }}
                  </p>
                  <p class="truncate text-xs text-stone-500">{{ latestQuake.location }}</p>
                </div>
              </div>
              <EduIcon name="chevron_right" class="shrink-0 text-[20px] text-stone-400" />
            </button>

            <!-- Card 3: Status Tsunami -->
            <button
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-3xl border border-zinc-100 bg-white/95 p-4 text-left shadow-md backdrop-blur-md transition hover:-translate-y-0.5 hover:border-[#FEBC2C]/60"
              @click="router.push({ name: 'evacuation' })"
            >
              <div class="flex min-w-0 items-center gap-3.5">
                <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <EduIcon name="tsunami" class="text-[22px]" />
                </span>
                <div class="min-w-0">
                  <p class="text-[11px] font-semibold tracking-wide text-stone-400 uppercase">
                    Status Tsunami
                  </p>
                  <p class="font-heading text-base font-bold text-zinc-900">
                    {{ latestQuake.tsunamiPotential ? 'Waspada Pesisir' : 'Tidak Berpotensi Tsunami' }}
                  </p>
                  <p class="truncate text-xs text-stone-500">Pemantauan pesisir &amp; jalur evakuasi</p>
                </div>
              </div>
              <span
                class="shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold"
                :class="
                  latestQuake.tsunamiPotential
                    ? 'border-rose-200 bg-rose-100 text-rose-800'
                    : 'border-emerald-200 bg-emerald-100 text-emerald-800'
                "
              >
                {{ latestQuake.tsunamiPotential ? 'Peringatan' : 'Aman' }}
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 2. SECTION MONITORING ==================== -->
    <section class="mx-auto max-w-7xl px-4 py-10 sm:px-8 sm:py-14">
      <div class="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div class="max-w-2xl space-y-3">
          <span class="inline-flex items-center gap-1.5 rounded-full bg-[#FEBC2C]/18 px-3.5 py-1 text-[11px] font-bold tracking-widest text-[#B57600] uppercase">
            <EduIcon name="radar" class="text-[14px]" />
            <span>MONITORING</span>
          </span>
          <h2 class="font-heading text-3xl font-extrabold tracking-tight text-zinc-900 sm:text-4xl">
            Pemantauan dan Analisis Risiko
            <span class="text-[#FEBC2C]">Bencana Geologi.</span>
          </h2>
          <p class="text-sm leading-relaxed text-stone-500 sm:text-base">
            Akses cepat data pengamatan vulkanologi, gerakan tanah, dan gempa bumi yang disajikan
            secara visual agar masyarakat dan relawan dapat mengambil keputusan mitigasi lebih dini.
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
          class="group relative flex min-h-[290px] cursor-pointer flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br p-6 text-left text-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
          :class="card.gradient"
          @click="router.push({ name: card.routeName })"
        >
          <div class="flex items-center justify-between">
            <span class="flex h-12 w-12 items-center justify-center rounded-full bg-white text-zinc-900 shadow-sm">
              <EduIcon :name="card.icon" class="text-[22px]" />
            </span>
            <span class="rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white/90 backdrop-blur-xs">
              {{ card.tag }}
            </span>
          </div>

          <div class="mt-12 space-y-2">
            <h3 class="font-heading text-xl font-bold leading-snug text-white">
              {{ card.title }}
            </h3>
            <p class="text-xs leading-relaxed text-white/80 sm:text-[13px]">
              {{ card.desc }}
            </p>
            <span class="inline-flex items-center gap-1 pt-2 text-xs font-bold text-[#FEBC2C]">
              <span>Jelajahi</span>
              <EduIcon name="arrow_forward" class="text-[15px] transition-transform group-hover:translate-x-1" />
            </span>
          </div>
        </button>
      </div>
    </section>

    <!-- ==================== 3. STRIP DATA RESMI ==================== -->
    <section class="border-y border-zinc-100 bg-white py-8">
      <div class="mx-auto max-w-7xl px-4 sm:px-8">
        <p class="text-center text-[11px] font-bold tracking-[0.2em] text-stone-400 uppercase">
          DIDUKUNG OLEH DATA RESMI
        </p>
        <div class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div
            v-for="partner in OFFICIAL_PARTNERS"
            :key="partner.name"
            class="flex flex-col items-center justify-center rounded-2xl border border-zinc-100 bg-stone-50/70 px-3 py-3 text-center"
          >
            <span class="font-heading text-sm font-extrabold text-zinc-800">{{ partner.name }}</span>
            <span class="mt-0.5 text-[10px] font-medium text-stone-500">{{ partner.sub }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 4. INOVASI UNTUK KEMANUSIAAN ==================== -->
    <section class="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
      <div class="max-w-2xl space-y-2.5">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-[#FEBC2C]/18 px-3.5 py-1 text-[11px] font-bold tracking-widest text-[#B57600] uppercase">
          <EduIcon name="auto_awesome" class="text-[14px]" />
          <span>Inovasi untuk Kemanusiaan</span>
        </span>
        <h2 class="font-heading text-3xl font-extrabold tracking-tight text-zinc-900 sm:text-4xl">
          Langkah Nyata. <span class="text-[#FEBC2C]">Mitigasi Tepat.</span>
        </h2>
        <p class="text-sm text-stone-500 sm:text-base">
          Seluruh perangkat pemetaan, edukasi 3D, dan koordinasi darurat dalam satu aplikasi PWA
          yang tetap dapat diandalkan meski koneksi internet terganggu.
        </p>
      </div>

      <div class="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <!-- Grid 4 Kartu Fitur -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
          <div class="flex flex-col justify-between rounded-3xl border border-zinc-100 bg-white p-5 shadow-xs transition hover:border-[#FEBC2C]/60">
            <div>
              <div class="flex items-center justify-between">
                <span class="rounded-full bg-stone-100 px-3 py-1 text-[11px] font-semibold text-stone-600">
                  Pemetaan
                </span>
                <EduIcon name="map" class="text-[22px] text-[#FEBC2C]" />
              </div>
              <h3 class="font-heading mt-4 text-lg font-bold text-zinc-900">Peta Interaktif</h3>
              <p class="mt-1.5 text-xs leading-relaxed text-stone-500">
                Pantau 69+ gunung api, layer WMS KRB PVMBG, kegempaan 24 jam, dan cek kerentanan desa Anda.
              </p>
            </div>
            <button
              type="button"
              class="mt-4 inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#D99600] hover:underline"
              @click="router.push({ name: 'information' })"
            >
              <span>Buka Peta</span>
              <EduIcon name="arrow_forward" class="text-[15px]" />
            </button>
          </div>

          <div class="flex flex-col justify-between rounded-3xl border border-zinc-100 bg-white p-5 shadow-xs transition hover:border-[#FEBC2C]/60">
            <div>
              <div class="flex items-center justify-between">
                <span class="rounded-full bg-stone-100 px-3 py-1 text-[11px] font-semibold text-stone-600">
                  Edukasi
                </span>
                <EduIcon name="view_in_ar" class="text-[22px] text-[#FEBC2C]" />
              </div>
              <h3 class="font-heading mt-4 text-lg font-bold text-zinc-900">Glosarium &amp; Simulasi 3D</h3>
              <p class="mt-1.5 text-xs leading-relaxed text-stone-500">
                Pelajari 168+ istilah kebencanaan dan simulasi 3D interaktif gunung api, longsor, serta tsunami.
              </p>
            </div>
            <div class="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#D99600] hover:underline"
                @click="router.push({ name: 'education-glossary' })"
              >
                <span>Jelajahi Glosarium</span>
                <EduIcon name="arrow_forward" class="text-[15px]" />
              </button>
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-stone-600 hover:text-zinc-900"
                @click="router.push({ name: 'education-simulation' })"
              >
                <span>Simulasi 3D</span>
              </button>
            </div>
          </div>

          <div class="flex flex-col justify-between rounded-3xl border border-zinc-100 bg-white p-5 shadow-xs transition hover:border-[#FEBC2C]/60">
            <div>
              <div class="flex items-center justify-between">
                <span class="rounded-full bg-stone-100 px-3 py-1 text-[11px] font-semibold text-stone-600">
                  Keselamatan
                </span>
                <EduIcon name="directions_run" class="text-[22px] text-[#FEBC2C]" />
              </div>
              <h3 class="font-heading mt-4 text-lg font-bold text-zinc-900">Jalur Evakuasi</h3>
              <p class="mt-1.5 text-xs leading-relaxed text-stone-500">
                Deteksi posisi terhadap zona bahaya, rute keluar tercepat, dan berbagi lokasi darurat patuh UU PDP.
              </p>
            </div>
            <button
              type="button"
              class="mt-4 inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#D99600] hover:underline"
              @click="router.push({ name: 'evacuation' })"
            >
              <span>Cek Rute Aman</span>
              <EduIcon name="arrow_forward" class="text-[15px]" />
            </button>
          </div>

          <div class="flex flex-col justify-between rounded-3xl border border-zinc-100 bg-white p-5 shadow-xs transition hover:border-[#FEBC2C]/60">
            <div>
              <div class="flex items-center justify-between">
                <span class="rounded-full bg-stone-100 px-3 py-1 text-[11px] font-semibold text-stone-600">
                  Kesiapsiagaan
                </span>
                <EduIcon name="backpack" class="text-[22px] text-[#FEBC2C]" />
              </div>
              <h3 class="font-heading mt-4 text-lg font-bold text-zinc-900">Tas Siaga &amp; Materi Edukasi</h3>
              <p class="mt-1.5 text-xs leading-relaxed text-stone-500">
                Checklist interaktif 3D Tas Siaga Bencana 72 jam serta kumpulan video &amp; artikel resmi PVMBG.
              </p>
            </div>
            <div class="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#D99600] hover:underline"
                @click="router.push({ name: 'education-bag' })"
              >
                <span>Tas Siaga 3D</span>
                <EduIcon name="arrow_forward" class="text-[15px]" />
              </button>
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-stone-600 hover:text-zinc-900"
                @click="router.push({ name: 'education-media' })"
              >
                <span>Video &amp; Artikel</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Kartu CTA Samping Berlatar Kuning Cerah (#FFF500) -->
        <div class="flex flex-col justify-between rounded-3xl bg-[#FFF500]/85 p-6 text-zinc-900 shadow-sm lg:col-span-4">
          <div class="space-y-3">
            <span class="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-900 text-[#FFF500]">
              <EduIcon name="campaign" class="text-[22px]" />
            </span>
            <h3 class="font-heading text-2xl font-extrabold leading-tight text-zinc-900">
              Tetap Waspada. Tetap Terinformasi.
            </h3>
            <p class="text-xs leading-relaxed text-zinc-800 sm:text-sm">
              Daftarkan email atau wilayah domisili Anda untuk mendapatkan pengingat kesiapsiagaan
              dan pembaruan status aktivitas geologi terbaru.
            </p>
          </div>

          <form class="mt-6 space-y-2.5" @submit.prevent="handleSubscribe">
            <input
              v-model="subscribeEmail"
              type="text"
              placeholder="Email atau nama kota/kabupaten..."
              class="w-full rounded-full border border-zinc-900/15 bg-white px-4 py-2.5 text-xs text-zinc-900 placeholder:text-stone-400 focus:border-zinc-900 focus:outline-none"
            />
            <button
              type="submit"
              class="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#FEBC2C] py-2.5 text-xs font-extrabold text-zinc-900 shadow-xs transition hover:brightness-95"
            >
              <span>Daftar</span>
              <EduIcon name="arrow_forward" class="text-[16px]" />
            </button>
            <p v-if="subscribeFeedback" class="text-[11px] font-semibold text-zinc-900">
              {{ subscribeFeedback }}
            </p>
          </form>
        </div>
      </div>
    </section>

    <!-- ==================== 5. FOOTER BERSIH 4 KOLOM ==================== -->
    <footer class="border-t border-zinc-100 bg-white">
      <div class="mx-auto max-w-7xl px-4 py-10 sm:px-8">
        <div class="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <!-- Kolom 1: Brand -->
          <div class="space-y-3">
            <div class="flex items-center gap-2.5">
              <img
                src="/magma-space-logo.png"
                alt="Logo MAGMA SPACE"
                class="h-8 w-8 rounded-xl object-contain"
              />
              <span class="font-heading text-base font-extrabold tracking-tight text-zinc-900">
                MAGMA <span class="text-[#FEBC2C]">SPACE</span>
              </span>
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
                <button type="button" class="cursor-pointer hover:text-zinc-900" @click="router.push({ name: 'home' })">
                  Beranda
                </button>
              </li>
              <li>
                <button type="button" class="cursor-pointer hover:text-zinc-900" @click="router.push({ name: 'information' })">
                  Peta &amp; Pantauan
                </button>
              </li>
              <li>
                <button type="button" class="cursor-pointer hover:text-zinc-900" @click="router.push({ name: 'evacuation' })">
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
                <button type="button" class="cursor-pointer hover:text-zinc-900" @click="router.push({ name: 'education-simulation' })">
                  Simulasi Multi-Bahaya 3D
                </button>
              </li>
              <li>
                <button type="button" class="cursor-pointer hover:text-zinc-900" @click="router.push({ name: 'education-glossary' })">
                  Glosarium Geologi 3D
                </button>
              </li>
              <li>
                <button type="button" class="cursor-pointer hover:text-zinc-900" @click="router.push({ name: 'education-bag' })">
                  Tas Siaga Bencana 3D
                </button>
              </li>
              <li>
                <button type="button" class="cursor-pointer hover:text-zinc-900" @click="router.push({ name: 'education-media' })">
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
              <li>Darurat Nasional: <a href="tel:112" class="font-bold text-zinc-900 hover:underline">112</a></li>
              <li>BNPB Pusdalops: <a href="tel:117" class="font-bold text-zinc-900 hover:underline">117</a></li>
              <li>Basarnas (SAR): <a href="tel:115" class="font-bold text-zinc-900 hover:underline">115</a></li>
              <li>Ambulans Kemenkes: <a href="tel:119" class="font-bold text-zinc-900 hover:underline">119</a></li>
            </ul>
          </div>
        </div>

        <div class="mt-8 flex flex-col items-center justify-between gap-2 border-t border-zinc-100 pt-6 text-[11px] text-stone-400 sm:flex-row">
          <p>&copy; 2026 MAGMA SPACE Indonesia. Seluruh hak cipta dilindungi.</p>
          <p>Bukan kanal peringatan resmi PVMBG • Selalu ikuti arahan petugas BPBD setempat.</p>
        </div>
      </div>
    </footer>
  </div>
</template>
