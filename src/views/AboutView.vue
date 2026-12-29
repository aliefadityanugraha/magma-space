<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const ECOSYSTEM_PILLARS = [
  {
    code: '01',
    route: '/',
    title: 'Beranda & Cek Zona Lokasi',
    tagline: 'Deteksi GPS atau cari desa untuk mengukur jarak ke gunung api terdekat.',
    bullets: [
      'Pencarian desa/kecamatan dan deteksi GPS otomatis',
      'Pengukuran jarak faktual ke puncak gunung terdekat',
      'Pemeriksaan keterkaitan titik dengan zona KRB resmi',
    ],
    schematicTitle: 'SKEMA 01 | JARAK & ZONA KRB',
    schematicSvg: `
      <svg viewBox="0 0 320 132" class="w-full h-32 text-[#0B5542]" aria-hidden="true">
        <circle cx="96" cy="66" r="48" fill="#0F6E56" fill-opacity="0.06" stroke="currentColor" stroke-width="1.2" stroke-dasharray="4 4"/>
        <circle cx="96" cy="66" r="28" fill="#B45309" fill-opacity="0.12" stroke="#B45309" stroke-width="1.3"/>
        <polygon points="96,54 86,74 106,74" fill="#B45309"/>
        <line x1="96" y1="66" x2="236" y2="48" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 3"/>
        <circle cx="236" cy="48" r="5" fill="#0F6E56"/>
        <circle cx="236" cy="48" r="12" fill="none" stroke="#0F6E56" stroke-width="1.2"/>
        <text x="144" y="46" font-family="JetBrains Mono, monospace" font-size="8.5" fill="currentColor">JARAK FAKTUAL</text>
        <text x="206" y="74" font-family="JetBrains Mono, monospace" font-size="8.5" fill="currentColor">TITIK WARGA</text>
      </svg>
    `,
  },
  {
    code: '02',
    route: '/informasi',
    title: 'Peta & Pantauan Multi-Bahaya',
    tagline:
      'Peta interaktif gunung api Level I sampai IV, gempa, tsunami, longsor, dan laporan VAR.',
    bullets: [
      'Status gunung api Level I-IV dan radius rekomendasi PVMBG',
      'Layer gempa bumi, tsunami, gerakan tanah, dan peta KRB',
      'Profil laporan VAR lengkap serta fitur Cek Desa',
    ],
    schematicTitle: 'SKEMA 02 | PETA & LAPORAN VAR',
    schematicSvg: `
      <svg viewBox="0 0 320 132" class="w-full h-32 text-[#0B5542]" aria-hidden="true">
        <rect x="34" y="18" width="252" height="96" rx="12" fill="#F4F3EF" stroke="currentColor" stroke-width="1.2"/>
        <circle cx="122" cy="66" r="24" fill="#EA580C" fill-opacity="0.14" stroke="#EA580C" stroke-width="1.4" stroke-dasharray="3 3"/>
        <circle cx="122" cy="66" r="6" fill="#EA580C"/>
        <circle cx="216" cy="48" r="5" fill="#0284C7"/>
        <circle cx="216" cy="48" r="12" fill="none" stroke="#0284C7" stroke-width="1.2"/>
        <text x="84" y="102" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#B45309">RADIUS REKOMENDASI</text>
        <text x="190" y="32" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#0369A1">EPISENTER GEMPA</text>
      </svg>
    `,
  },
  {
    code: '03',
    route: '/edukasi',
    title: 'Edukasi Kebencanaan 3D Interaktif',
    tagline: 'Diorama 3D gunung api, longsor, gempa, glosarium 180 istilah, dan Tas Siaga 72 Jam.',
    bullets: [
      'Diorama 3D gunung api, gerakan tanah, serta gempa dan tsunami',
      'Glosarium Geologi 180 istilah dengan 12 objek tur 3D',
      'Panduan interaktif 3D 11 perlengkapan Tas Siaga 72 Jam',
    ],
    schematicTitle: 'SKEMA 03 | DIORAMA & GLOSARIUM 3D',
    schematicSvg: `
      <svg viewBox="0 0 320 132" class="w-full h-32 text-[#0B5542]" aria-hidden="true">
        <polygon points="160,18 76,94 160,114 244,94" fill="#0F6E56" fill-opacity="0.1" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
        <line x1="160" y1="18" x2="160" y2="114" stroke="currentColor" stroke-width="1.2"/>
        <circle cx="160" cy="68" r="11" fill="#D97706" fill-opacity="0.28" stroke="#D97706" stroke-width="1.3"/>
        <text x="206" y="44" font-family="JetBrains Mono, monospace" font-size="8.5" fill="currentColor">180 ISTILAH</text>
        <text x="64" y="48" font-family="JetBrains Mono, monospace" font-size="8.5" fill="currentColor">TUR 3D INTERAKTIF</text>
      </svg>
    `,
  },
  {
    code: '04',
    route: '/evakuasi',
    title: 'Evakuasi & Koordinasi Darurat',
    tagline: 'Rute menuju titik kumpul terverifikasi, panggilan darurat 112, dan dukungan offline.',
    bullets: [
      'Panduan jalur menuju titik kumpul atau luar radius bahaya',
      'Panggilan darurat 112 dan tautan koordinasi keluarga',
      'Dukungan simpan offline saat koneksi seluler terbatas',
    ],
    schematicTitle: 'SKEMA 04 | RUTE TITIK KUMPUL',
    schematicSvg: `
      <svg viewBox="0 0 320 132" class="w-full h-32 text-[#0B5542]" aria-hidden="true">
        <circle cx="84" cy="68" r="38" fill="#DC2626" fill-opacity="0.08" stroke="#DC2626" stroke-width="1.2" stroke-dasharray="3 3"/>
        <path d="M106 68 C142 68, 160 44, 226 44" fill="none" stroke="#0F6E56" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="232,44 222,39 222,49" fill="#0F6E56"/>
        <rect x="234" y="32" width="24" height="24" rx="6" fill="#0F6E56"/>
        <path d="M246 38v12M240 44h12" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
        <text x="196" y="72" font-family="JetBrains Mono, monospace" font-size="8.5" fill="currentColor">TITIK KUMPUL</text>
      </svg>
    `,
  },
]

const TEAM_MEMBERS = [
  {
    id: '01',
    name: 'Alief Aditya Nugraha',
    role: 'Backend, 3D & Data API Engineer',
    affiliation: 'Universitas Dian Nuswantoro · Kediri, Jawa Timur',
    focus:
      'Mengembangkan layanan backend Peta Siaga, integrasi data terbuka PVMBG, serta pemodelan diorama 3D gunung api dan Tas Siaga 72 Jam.',
    github: 'https://github.com/aliefadityanugraha',
    linkedin: 'https://linkedin.com/in/username-anggota-1',
    avatarHue: '#334155',
  },
  {
    id: '02',
    name: 'Tedo Haris Candra',
    role: 'UI/UX Designer & System Architect',
    affiliation: 'Universitas Dian Nuswantoro · Kediri, Jawa Timur',
    focus:
      'Merancang sistem desain antarmuka Peta Siaga, arsitektur informasi responsif, serta alur interaksi modul edukasi dan aksesibilitas.',
    github: 'https://github.com/candratd',
    linkedin: 'https://linkedin.com/in/username-anggota-2',
    avatarHue: '#3F3F46',
  },
  {
    id: '03',
    name: 'Moch. Misbach Hafist Afrizal',
    role: 'GIS Developer & Mitigation Researcher',
    affiliation: 'Universitas Dian Nuswantoro · Kediri, Jawa Timur',
    focus:
      'Mengembangkan peta interaktif multi-bahaya, integrasi layer KRB & Cek Desa, rute evakuasi, serta kurasi 180 istilah geologi dan kepatuhan data publik.',
    github: 'https://github.com/hafistafrizal',
    linkedin: 'https://linkedin.com/in/username-anggota-3',
    avatarHue: '#292524',
  },
]

const activePillarIndex = ref(0)

function buildSeismicPath(name) {
  let seed = 0
  for (let i = 0; i < name.length; i += 1) {
    seed = (seed * 31 + name.charCodeAt(i)) % 997
  }

  const points = ['M 0 10', 'L 22 10']
  let x = 22
  for (let step = 0; step < 16; step += 1) {
    x += 8
    const hash = (seed + step * 53) % 19
    let amp = 0
    if (step >= 3 && step <= 5) {
      amp = ((hash % 4) + 2) * (step % 2 === 0 ? -1 : 1)
    } else if (step >= 8 && step <= 11) {
      amp = ((hash % 6) + 3) * (step % 2 === 0 ? 1 : -1)
    } else {
      amp = (hash % 2) * (step % 2 === 0 ? -1 : 1)
    }
    points.push(`L ${x} ${10 + amp}`)
  }
  points.push('L 190 10')
  return points.join(' ')
}

function buildSamplePortraitSvg(member) {
  return `
    <svg viewBox="0 0 200 250" class="w-full h-full object-cover" aria-hidden="true">
      <defs>
        <linearGradient id="bg-${member.id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#D6D3CB"/>
          <stop offset="100%" stop-color="#B8B3A6"/>
        </linearGradient>
      </defs>
      <rect width="200" height="250" fill="url(#bg-${member.id})"/>
      <path d="M28 250 C34 196, 62 178, 100 178 C138 178, 166 196, 172 250 Z" fill="${member.avatarHue}"/>
      <path d="M82 178 L100 208 L118 178" fill="#F4F3EF"/>
      <rect x="87" y="146" width="26" height="36" rx="10" fill="#D9A78B"/>
      <ellipse cx="100" cy="112" rx="34" ry="42" fill="#E4B69C"/>
      <path d="M66 106 C65 72, 84 60, 102 60 C122 60, 136 74, 134 106 C130 88, 118 82, 100 82 C82 82, 70 88, 66 106 Z" fill="#1F2421"/>
      <circle cx="88" cy="112" r="2.6" fill="#1F2421"/>
      <circle cx="112" cy="112" r="2.6" fill="#1F2421"/>
      <path d="M92 130 Q100 136 108 130" fill="none" stroke="#9A5B47" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `
}

function scrollToSection(id) {
  if (typeof document === 'undefined') return
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<template>
  <div class="min-h-screen bg-[#F4F3EF] pb-16 text-[#181A19] md:pb-0">
    <!-- BAND 1: HERO RINGKAS & SPESIFIKASI PLATFORM -->
    <section class="topo-canvas border-b border-[#E2E0D8] pt-24 sm:pt-28">
      <div class="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <div class="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div class="space-y-4 lg:col-span-7">
            <span
              class="font-mono text-[11px] font-semibold tracking-wider text-[#0B5542] uppercase"
            >
              TENTANG MAGMA SPACE | PETA SIAGA
            </span>

            <h1
              class="text-balance text-3xl leading-[1.15] font-bold tracking-tight text-[#181A19] sm:text-4xl"
            >
              Visualisasi Kebencanaan Geologi Indonesia
            </h1>

            <p class="text-pretty max-w-xl text-sm leading-relaxed text-[#4B5563] sm:text-base">
              Platform web informasi kebencanaan geologi berbasis data terbuka
              <strong>MAGMA Indonesia, PVMBG</strong> untuk membantu warga memantau aktivitas gunung
              api, gempa, tsunami, dan gerakan tanah secara cepat.
            </p>

            <div class="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                class="inline-flex min-h-9 cursor-pointer items-center rounded-xl bg-[#0F6E56] px-4 text-xs font-semibold text-white transition hover:bg-[#0B5542] sm:text-sm"
                @click="scrollToSection('pilar-ekosistem')"
              >
                Lihat Fitur Utama
              </button>
              <button
                type="button"
                class="inline-flex min-h-9 cursor-pointer items-center rounded-xl border border-[#E2E0D8] bg-white px-4 text-xs font-semibold text-[#181A19] transition hover:border-[#0F6E56] sm:text-sm"
                @click="scrollToSection('tim-pengembang')"
              >
                Tim Pengembang
              </button>
            </div>
          </div>

          <aside class="overflow-hidden rounded-2xl border border-[#E2E0D8] bg-white lg:col-span-5">
            <div class="border-b border-[#E2E0D8] bg-[#EAE8E1] px-4 pt-3 pb-2">
              <svg viewBox="0 0 360 76" class="h-18 w-full text-[#0B5542]" aria-hidden="true">
                <line
                  x1="0"
                  y1="22"
                  x2="360"
                  y2="22"
                  stroke="currentColor"
                  stroke-opacity="0.14"
                  stroke-dasharray="3 4"
                />
                <line x1="0" y1="64" x2="360" y2="64" stroke="currentColor" stroke-opacity="0.22" />
                <path
                  d="M24 64 L118 16 L134 22 L148 16 L242 64 Z"
                  fill="#0F6E56"
                  fill-opacity="0.12"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linejoin="round"
                />
                <circle
                  cx="133"
                  cy="18"
                  r="28"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.1"
                  stroke-dasharray="3 3"
                />
                <circle cx="290" cy="50" r="4" fill="#0F6E56" />
                <circle cx="290" cy="50" r="10" fill="none" stroke="#0F6E56" stroke-width="1.2" />
                <line
                  x1="133"
                  y1="18"
                  x2="290"
                  y2="50"
                  stroke="currentColor"
                  stroke-width="1"
                  stroke-dasharray="2 3"
                />
              </svg>
            </div>

            <dl class="divide-y divide-[#E2E0D8] text-xs">
              <div class="flex items-center justify-between gap-3 px-4 py-2.5">
                <dt class="font-mono text-[#4B5563]">SUMBER DATA</dt>
                <dd class="font-semibold text-[#181A19]">MAGMA Indonesia, PVMBG</dd>
              </div>
              <div class="flex items-center justify-between gap-3 px-4 py-2.5">
                <dt class="font-mono text-[#4B5563]">CAKUPAN</dt>
                <dd class="font-semibold text-[#181A19]">Gunung Api, Gempa, Tsunami, Longsor</dd>
              </div>
              <div class="flex items-center justify-between gap-3 px-4 py-2.5">
                <dt class="font-mono text-[#4B5563]">AKSES</dt>
                <dd class="font-semibold text-[#181A19]">Web Responsif &amp; Mode Offline</dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </section>

    <!-- BAND 2: EMPAT PILAR UTAMA — DAFTAR RINGKAS + SKEMA INTERAKTIF -->
    <section id="pilar-ekosistem" class="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6 sm:py-14">
      <div class="space-y-1">
        <span class="font-mono text-[11px] font-semibold tracking-wider text-[#0B5542] uppercase">
          FITUR UTAMA
        </span>
        <h2 class="text-balance text-2xl font-bold tracking-tight text-[#181A19]">
          Empat Pilar Peta Siaga
        </h2>
      </div>

      <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div class="divide-y divide-[#E2E0D8] border-y border-[#E2E0D8] lg:col-span-7">
          <button
            v-for="(item, idx) in ECOSYSTEM_PILLARS"
            :key="item.code"
            type="button"
            class="flex w-full cursor-pointer items-start gap-3.5 px-4 py-4 text-left transition-colors"
            :class="activePillarIndex === idx ? 'bg-white' : 'hover:bg-white/60'"
            @click="activePillarIndex = idx"
          >
            <span
              class="pt-1 font-mono text-xs font-bold"
              :class="activePillarIndex === idx ? 'text-[#0B5542]' : 'text-[#4B5563]'"
            >
              {{ item.code }}
            </span>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-balance text-base font-bold text-[#181A19]">{{ item.title }}</h3>
                <span
                  class="rounded border px-2 py-0.5 font-mono text-[11px]"
                  :class="
                    activePillarIndex === idx
                      ? 'border-[#CBE5DD] bg-[#EAF4F1] font-semibold text-[#0B5542]'
                      : 'border-[#E2E0D8] bg-[#F4F3EF] text-[#4B5563]'
                  "
                >
                  {{ item.route }}
                </span>
              </div>
              <p class="text-pretty text-xs text-[#4B5563] sm:text-sm">
                {{ item.tagline }}
              </p>
            </div>
          </button>
        </div>

        <div
          class="space-y-4 rounded-2xl border border-[#E2E0D8] bg-white p-5 lg:sticky lg:top-24 lg:col-span-5"
        >
          <div class="flex items-center justify-between gap-2 border-b border-[#E2E0D8] pb-2.5">
            <span class="font-mono text-[11px] font-bold text-[#0B5542]">
              {{ ECOSYSTEM_PILLARS[activePillarIndex].schematicTitle }}
            </span>
            <span class="font-mono text-[11px] text-[#4B5563]">
              {{ ECOSYSTEM_PILLARS[activePillarIndex].code }}/04
            </span>
          </div>

          <div
            class="rounded-xl border border-[#E2E0D8] bg-[#F4F3EF] p-2.5"
            v-html="ECOSYSTEM_PILLARS[activePillarIndex].schematicSvg"
          />

          <ul class="space-y-1.5 text-xs text-[#181A19] sm:text-sm">
            <li
              v-for="b in ECOSYSTEM_PILLARS[activePillarIndex].bullets"
              :key="b"
              class="flex items-start gap-2"
            >
              <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F6E56]" />
              <span class="text-pretty">{{ b }}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <!-- BAND 3: PITA GELAP — PRINSIP DATA & BATAS KEWENANGAN PVMBG -->
    <section class="dark-band border-y border-[#E2E0D8] bg-[#102A23] text-[#F4F3EF]">
      <div class="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6 sm:py-12">
        <div
          class="flex flex-col justify-between gap-4 border-b border-white/15 pb-5 sm:flex-row sm:items-center"
        >
          <div class="space-y-1">
            <span
              class="font-mono text-[11px] font-semibold tracking-wider text-[#FCD34D] uppercase"
            >
              BATAS KEWENANGAN RESMI
            </span>
            <p class="text-balance text-lg font-bold text-white sm:text-xl">
              Aplikasi ini bukan kanal peringatan resmi PVMBG.
            </p>
            <p class="text-pretty text-xs text-[#D1DDD8] sm:text-sm">
              Keputusan evakuasi darurat wajib mengikuti arahan resmi PVMBG, Badan Geologi, BNPB,
              dan BPBD setempat.
            </p>
          </div>

          <span
            class="shrink-0 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 font-mono text-xs font-semibold text-[#F4F3EF]"
          >
            Sumber: MAGMA Indonesia, PVMBG
          </span>
        </div>

        <div class="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div class="space-y-1">
            <div class="font-mono text-[11px] font-bold text-[#6EE7B7]">01 | DATA APA ADANYA</div>
            <p class="text-pretty text-xs leading-relaxed text-[#D1DDD8] sm:text-sm">
              Laporan status, kegempaan, dan rekomendasi resmi PVMBG ditampilkan utuh tanpa mengubah
              makna.
            </p>
          </div>

          <div class="space-y-1">
            <div class="font-mono text-[11px] font-bold text-[#6EE7B7]">02 | TANPA PREDIKSI</div>
            <p class="text-pretty text-xs leading-relaxed text-[#D1DDD8] sm:text-sm">
              Tidak membuat prakiraan waktu letusan, sebaran abu di luar laporan resmi, maupun skor
              bahaya.
            </p>
          </div>

          <div class="space-y-1">
            <div class="font-mono text-[11px] font-bold text-[#6EE7B7]">03 | BAHASA FAKTUAL</div>
            <p class="text-pretty text-xs leading-relaxed text-[#D1DDD8] sm:text-sm">
              Menampilkan jarak dan status zona resmi tanpa melabeli lokasi dengan klaim absolut.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- BAND 4: TIM PENGEMBANG — 3 SLOT RINGKAS -->
    <section id="tim-pengembang" class="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div class="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div class="space-y-4 lg:sticky lg:top-24 lg:col-span-4">
          <div class="space-y-1.5">
            <span
              class="font-mono text-[11px] font-semibold tracking-wider text-[#0B5542] uppercase"
            >
              TIM PENGEMBANG
            </span>
            <h2 class="text-balance text-2xl font-bold tracking-tight text-[#181A19]">
              Tim di Balik MAGMA SPACE
            </h2>
            <p class="text-pretty text-xs leading-relaxed text-[#4B5563] sm:text-sm">
              Tiga pengembang di balik platform literasi kebencanaan geologi Peta Siaga.
            </p>
          </div>

          <div class="divide-y divide-[#E2E0D8] border-y border-[#E2E0D8] text-xs">
            <div class="flex items-center justify-between py-2">
              <span class="font-mono text-[#4B5563]">ANGGOTA</span>
              <span class="font-semibold text-[#181A19]">03 Pengembang</span>
            </div>
            <div class="flex items-center justify-between py-2">
              <span class="font-mono text-[#4B5563]">EDISI</span>
              <span class="font-semibold text-[#0B5542]">MAGMA Hackathon 2026</span>
            </div>
          </div>
        </div>

        <div
          class="divide-y divide-[#E2E0D8] rounded-2xl border border-[#E2E0D8] bg-white lg:col-span-8"
        >
          <article
            v-for="member in TEAM_MEMBERS"
            :key="member.id"
            class="group flex items-center gap-4 p-4 transition-colors hover:bg-[#FAF9F6] sm:p-5"
          >
            <div
              class="relative aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-xl border border-[#E2E0D8] bg-[#EAE8E1] transition-colors group-hover:border-[#0F6E56] sm:w-24"
            >
              <div
                class="h-full w-full grayscale contrast-110 brightness-95 transition-all duration-300 group-hover:grayscale-0 group-hover:contrast-100 group-hover:brightness-100"
                v-html="buildSamplePortraitSvg(member)"
              />
              <span
                class="pointer-events-none absolute inset-0 bg-[#0F6E56]/25 mix-blend-multiply transition-opacity duration-300 group-hover:opacity-0"
                aria-hidden="true"
              />
            </div>

            <div class="min-w-0 flex-1 space-y-1.5">
              <div class="font-mono text-[11px] font-bold text-[#0B5542]">
                {{ member.id }} | {{ member.role.toUpperCase() }}
              </div>

              <div>
                <h3 class="text-balance text-base leading-snug font-bold text-[#181A19]">
                  {{ member.name }}
                </h3>
                <p class="font-mono text-[11px] text-[#4B5563]">{{ member.affiliation }}</p>
              </div>

              <svg viewBox="0 0 190 20" class="h-4 w-40 text-[#0B5542]" aria-hidden="true">
                <path
                  :d="buildSeismicPath(member.name)"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>

              <p class="text-pretty text-xs text-[#4B5563] sm:text-sm">
                {{ member.focus }}
              </p>

              <div class="flex flex-wrap items-center gap-2 pt-0.5">
                <a
                  :href="member.github"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#E2E0D8] bg-white px-2.5 text-xs font-semibold text-[#181A19] transition-colors hover:border-[#0F6E56]"
                >
                  <span>GitHub</span>
                </a>
                <a
                  :href="member.linkedin"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#E2E0D8] bg-white px-2.5 text-xs font-semibold text-[#181A19] transition-colors hover:border-[#0F6E56]"
                >
                  <span>LinkedIn</span>
                </a>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- BAND 5: FOOTER -->
    <footer class="border-t border-[#E2E0D8] bg-white">
      <div
        class="mx-auto flex max-w-5xl flex-col items-start justify-between gap-4 px-4 py-7 sm:flex-row sm:items-center sm:px-6"
      >
        <div class="space-y-0.5">
          <div class="text-sm font-bold text-[#181A19]">Peta Siaga | MAGMA SPACE</div>
          <p class="text-xs text-[#4B5563]">
            Sumber: MAGMA Indonesia, PVMBG. Aplikasi ini bukan kanal peringatan resmi PVMBG.
          </p>
        </div>

        <nav
          aria-label="Navigasi Footer"
          class="flex flex-wrap items-center gap-2 text-xs font-semibold"
        >
          <button
            type="button"
            class="inline-flex min-h-8 cursor-pointer items-center px-2.5 text-[#4B5563] hover:text-[#181A19]"
            @click="router.push({ name: 'information' })"
          >
            Informasi
          </button>
          <button
            type="button"
            class="inline-flex min-h-8 cursor-pointer items-center px-2.5 text-[#4B5563] hover:text-[#181A19]"
            @click="router.push({ name: 'education-simulation' })"
          >
            Edukasi
          </button>
          <button
            type="button"
            class="inline-flex min-h-8 cursor-pointer items-center px-2.5 text-[#4B5563] hover:text-[#181A19]"
            @click="router.push({ name: 'evacuation' })"
          >
            Evakuasi
          </button>
          <button
            type="button"
            class="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-[#CBE5DD] bg-[#EAF4F1] px-3 font-bold text-[#0B5542]"
            @click="scrollToSection('tim-pengembang')"
          >
            Tentang MAGMA SPACE
          </button>
        </nav>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.topo-canvas {
  background-image:
    radial-gradient(ellipse 68% 44% at 86% 18%, rgba(15, 110, 86, 0.06) 0%, transparent 70%),
    repeating-radial-gradient(
      circle at 86% 18%,
      transparent 0 26px,
      rgba(11, 85, 66, 0.045) 26px 27px
    );
}

.dark-band *:focus-visible {
  outline: 2px solid #6ee7b7 !important;
  outline-offset: 2px !important;
}
</style>
