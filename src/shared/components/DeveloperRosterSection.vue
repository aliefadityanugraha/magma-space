<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

const TEAM_MEMBERS = [
  {
    id: '01',
    name: 'Nama Pengembang Pertama',
    role: 'Frontend & GIS Architect',
    badge: 'Peta & GIS',
    affiliation: 'Universitas / Kota Asal 1',
    focus: 'Peta interaktif multi-bahaya, integrasi layer PVMBG, dan Cek Desa.',
    tags: ['Leaflet GIS', 'Layer PVMBG', 'Cek Desa'],
    photo: '/images/team/nohover-rizal.jpg',
    hoverPhoto: '/images/team/rizal.jpg',
    github: 'https://github.com/username-pengembang-1',
    linkedin: 'https://linkedin.com/in/username-pengembang-1',
  },
  {
    id: '02',
    name: 'Nama Pengembang Kedua',
    role: '3D & Simulation Engineer',
    badge: 'Simulasi 3D',
    affiliation: 'Universitas / Kota Asal 2',
    focus: 'Diorama geologi 3D interaktif, glosarium 3D, dan Tas Siaga 72 Jam.',
    tags: ['Three.js', 'Glosarium 3D', 'Tas Siaga'],
    photo: '/images/team/anggota-2.jpg',
    github: 'https://github.com/username-pengembang-2',
    linkedin: 'https://linkedin.com/in/username-pengembang-2',
  },
  {
    id: '03',
    name: 'Nama Pengembang Ketiga',
    role: 'Data & Mitigation Researcher',
    badge: 'Data & Evakuasi',
    affiliation: 'Universitas / Kota Asal 3',
    focus: 'Kurasi 180 istilah geologi, alur evakuasi, dan kepatuhan data publik.',
    tags: ['180 Istilah', 'Rute Evakuasi', 'Offline PWA'],
    photo: '/images/team/anggota-3.jpg',
    github: 'https://github.com/username-pengembang-3',
    linkedin: 'https://linkedin.com/in/username-pengembang-3',
  },
]

const failedPhotos = ref({})
const failedHoverPhotos = ref({})
const activeMemberId = ref(TEAM_MEMBERS[0].id)

let memberScrollRaf = 0
let memberScrollLockUntil = 0

function updateActiveMemberOnScroll() {
  memberScrollRaf = 0
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (Date.now() < memberScrollLockUntil) return

  const viewportCenter = window.innerHeight * 0.5
  let closestId = activeMemberId.value
  let minDistance = Number.POSITIVE_INFINITY

  for (const m of TEAM_MEMBERS) {
    const el = document.getElementById(`tim-anggota-${m.id}`)
    if (!el) continue
    const rect = el.getBoundingClientRect()
    const elCenter = rect.top + rect.height * 0.5
    const dist = Math.abs(elCenter - viewportCenter)
    if (dist < minDistance) {
      minDistance = dist
      closestId = m.id
    }
  }

  activeMemberId.value = closestId
}

function onMemberScroll() {
  if (memberScrollRaf) return
  memberScrollRaf = window.requestAnimationFrame(updateActiveMemberOnScroll)
}

function scrollToMember(id) {
  if (typeof document === 'undefined') return
  const el = document.getElementById(`tim-anggota-${id}`)
  if (!el) return
  activeMemberId.value = id
  memberScrollLockUntil = Date.now() + 650
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

onMounted(() => {
  if (typeof window === 'undefined') return
  updateActiveMemberOnScroll()
  window.addEventListener('scroll', onMemberScroll, { passive: true })
  window.addEventListener('resize', onMemberScroll, { passive: true })
})

onBeforeUnmount(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener('scroll', onMemberScroll)
  window.removeEventListener('resize', onMemberScroll)
  if (memberScrollRaf) {
    window.cancelAnimationFrame(memberScrollRaf)
    memberScrollRaf = 0
  }
})

function markPhotoFailed(id) {
  failedPhotos.value = { ...failedPhotos.value, [id]: true }
}

function markHoverPhotoFailed(id) {
  failedHoverPhotos.value = { ...failedHoverPhotos.value, [id]: true }
}

function getInitials(fullName) {
  return String(fullName || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
}

function buildSeismicPath(name) {
  let seed = 0
  for (let i = 0; i < name.length; i += 1) {
    seed = (seed * 31 + name.charCodeAt(i)) % 997
  }

  const points = ['M 0 14', 'L 26 14']
  let x = 26
  let peakX = 148
  let peakY = 4
  let minY = 14

  for (let step = 0; step < 26; step += 1) {
    x += 10
    const hash = (seed + step * 53) % 23
    let amp = 0
    if (step >= 4 && step <= 7) {
      amp = ((hash % 4) + 2) * (step % 2 === 0 ? -1 : 1)
    } else if (step >= 11 && step <= 16) {
      amp = ((hash % 7) + 4) * (step % 2 === 0 ? -1 : 1)
    } else {
      amp = (hash % 2) * (step % 2 === 0 ? -1 : 1)
    }
    const y = 14 + amp
    if (y < minY) {
      minY = y
      peakX = x
      peakY = y
    }
    points.push(`L ${x} ${y}`)
  }
  points.push('L 320 14')
  return {
    path: points.join(' '),
    peakX,
    peakY,
  }
}
</script>

<template>
  <section
    id="tim-pengembang"
    class="flex flex-col justify-center bg-[#FAFAF9] py-14 lg:min-h-[100dvh] lg:py-20"
  >
    <div class="mx-auto w-full max-w-[84rem] px-4 sm:px-8">
      <div class="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        <!-- Kolom Kiri (Sticky menyesuaikan 1 layar): Judul, Info Tim & Navigasi Profil -->
        <div class="space-y-4 lg:sticky lg:top-24 lg:col-span-4">
          <div class="space-y-2">
            <span
              class="inline-flex items-center rounded-full border border-amber-200 bg-[#FEF3C7] px-3 py-1 font-mono text-[11px] font-bold tracking-wider text-[#92400E] uppercase tabular-nums"
            >
              TIM PENGEMBANG
            </span>
            <h2
              class="font-heading text-balance text-2xl font-extrabold tracking-tight text-[#18181B] sm:text-3xl xl:text-4xl"
            >
              Tim di Balik MAGMA SPACE
            </h2>
            <p class="text-pretty text-xs leading-relaxed text-[#57534E] sm:text-sm">
              Tiga pengembang di balik platform literasi dan visualisasi kebencanaan geologi Peta
              Siaga.
            </p>
          </div>

          <div
            class="divide-y divide-[#E7E5E4] overflow-hidden rounded-2xl border border-zinc-100 bg-white text-xs shadow-xs"
          >
            <div class="flex items-center justify-between px-4 py-2.5">
              <span class="font-mono text-[#57534E] tabular-nums">PERSONEL</span>
              <span class="font-semibold text-[#18181B] tabular-nums">03 Pengembang</span>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5">
              <span class="font-mono text-[#57534E] tabular-nums">EDISI</span>
              <span class="font-semibold text-[#92400E] tabular-nums">MAGMA Hackathon 2026</span>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5">
              <span class="font-mono text-[#57534E] tabular-nums">FOKUS</span>
              <span class="font-semibold text-[#18181B]">GIS · Simulasi 3D · Mitigasi</span>
            </div>
          </div>

          <!-- Navigasi Cepat Per Profil (Mengikuti Scroll Secara Real-Time) -->
          <div class="hidden space-y-1.5 pt-1 lg:block">
            <p class="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
              PROFIL TIM ({{ activeMemberId }}/03)
            </p>
            <div class="space-y-1.5">
              <button
                v-for="m in TEAM_MEMBERS"
                :key="m.id"
                type="button"
                class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200"
                :class="
                  activeMemberId === m.id
                    ? 'translate-x-1 border-[#FEBC2C] bg-[#FFFDF7] shadow-2xs'
                    : 'border-zinc-100 bg-white hover:border-amber-200 hover:bg-stone-50'
                "
                @click="scrollToMember(m.id)"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <span
                    class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold transition-colors tabular-nums"
                    :class="
                      activeMemberId === m.id
                        ? 'bg-[#FEBC2C] text-[#18181B]'
                        : 'bg-[#F5F4F0] text-[#57534E]'
                    "
                  >
                    {{ m.id }}
                  </span>
                  <div class="min-w-0">
                    <p class="truncate text-xs font-bold text-[#18181B]">{{ m.name }}</p>
                    <p class="truncate text-[11px] text-[#57534E]">{{ m.badge }}</p>
                  </div>
                </div>
                <span
                  class="h-2 w-2 shrink-0 rounded-full transition-colors"
                  :class="activeMemberId === m.id ? 'bg-[#FEBC2C]' : 'bg-stone-200'"
                />
              </button>
            </div>
          </div>
        </div>

        <!-- Kolom Kanan: 1 Layar 1 Profil dengan Foto Potret 4:5 Besar Seimbang dengan Kolom Kiri -->
        <div class="space-y-8 lg:col-span-8 lg:space-y-0">
          <div
            v-for="member in TEAM_MEMBERS"
            :id="`tim-anggota-${member.id}`"
            :key="member.id"
            :data-member-id="member.id"
            class="flex items-center lg:min-h-[calc(100dvh-7rem)] lg:py-4"
          >
            <article
              class="group member-topo-card flex w-full flex-col gap-5 rounded-3xl border border-zinc-100 bg-white p-4 shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:border-[#FEBC2C] hover:shadow-md md:flex-row md:items-center md:gap-7 md:p-6"
            >
              <!-- Bingkai Foto Potret 4:5 Besar & Sejajar Tinggi Kolom Kiri -->
              <div
                class="relative mx-auto aspect-[4/5] w-64 shrink-0 overflow-hidden rounded-2xl border border-[#E7E5E4] bg-[#F5F4F0] shadow-xs transition-colors group-hover:border-[#FEBC2C] sm:w-72 md:mx-0 md:w-72 lg:w-[325px] xl:w-[365px]"
              >
                <template v-if="member.photo && !failedPhotos[member.id]">
                  <img
                    :src="member.photo"
                    :alt="`Foto ${member.name}`"
                    class="h-full w-full object-cover object-top transition-opacity duration-300"
                    :class="
                      member.hoverPhoto
                        ? ''
                        : 'grayscale contrast-110 brightness-95 group-hover:grayscale-0 group-hover:contrast-100 group-hover:brightness-100'
                    "
                    @error="markPhotoFailed(member.id)"
                  />
                  <img
                    v-if="member.hoverPhoto && !failedHoverPhotos[member.id]"
                    :src="member.hoverPhoto"
                    :alt="`Foto ${member.name}`"
                    class="pointer-events-none absolute inset-0 h-full w-full object-cover object-top opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    @error="markHoverPhotoFailed(member.id)"
                  />
                  <span
                    v-if="!member.hoverPhoto"
                    class="pointer-events-none absolute inset-0 bg-[#B45309]/15 mix-blend-multiply transition-opacity duration-300 group-hover:opacity-0"
                    aria-hidden="true"
                  />
                </template>

                <div
                  v-else
                  class="relative flex h-full w-full flex-col items-center justify-center bg-[#FEF3C7]/60 text-[#92400E]"
                >
                  <svg
                    viewBox="0 0 120 150"
                    class="absolute inset-0 h-full w-full opacity-40"
                    aria-hidden="true"
                  >
                    <circle cx="60" cy="75" r="24" fill="none" stroke="#B45309" stroke-width="1" />
                    <circle
                      cx="60"
                      cy="75"
                      r="40"
                      fill="none"
                      stroke="#B45309"
                      stroke-width="1"
                      stroke-dasharray="3 3"
                    />
                    <circle cx="60" cy="75" r="56" fill="none" stroke="#B45309" stroke-width="1" />
                  </svg>
                  <span class="relative font-mono text-xl font-bold tracking-wider text-[#92400E]">
                    {{ getInitials(member.name) }}
                  </span>
                </div>

                <!-- Lapisan Garis Kontur Elevasi SVG + Badge ELV -->
                <svg
                  v-if="!member.hoverPhoto"
                  viewBox="0 0 120 150"
                  class="pointer-events-none absolute inset-0 h-full w-full opacity-60 transition-opacity duration-300 group-hover:opacity-35"
                  aria-hidden="true"
                >
                  <path
                    d="M-12 34 Q 26 18, 54 42 T 132 28"
                    fill="none"
                    stroke="#FFFFFF"
                    stroke-width="0.9"
                    stroke-opacity="0.8"
                  />
                  <path
                    d="M-10 52 Q 30 34, 60 58 T 134 46"
                    fill="none"
                    stroke="#FFFFFF"
                    stroke-width="0.8"
                    stroke-dasharray="3 2"
                    stroke-opacity="0.7"
                  />
                  <path
                    d="M-8 118 Q 34 98, 72 122 T 132 108"
                    fill="none"
                    stroke="#92400E"
                    stroke-width="1"
                    stroke-opacity="0.6"
                  />
                  <path
                    d="M-6 134 Q 38 114, 78 138 T 134 126"
                    fill="none"
                    stroke="#92400E"
                    stroke-width="0.9"
                    stroke-opacity="0.5"
                  />
                </svg>
                <span
                  class="pointer-events-none absolute bottom-2 left-2 rounded-md bg-[#18181B]/85 px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider text-[#FEBC2C] tabular-nums"
                >
                  ELV.{{ member.id }}
                </span>
              </div>

              <!-- Detail Anggota -->
              <div class="min-w-0 flex-1 space-y-2.5">
                <!-- Baris 1: Nomor + Peran + Badge Bidang -->
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span
                      class="inline-flex h-5 items-center rounded-md bg-[#18181B] px-1.5 font-mono text-[10px] font-bold text-[#FEBC2C] tabular-nums"
                    >
                      {{ member.id }}
                    </span>
                    <span
                      class="font-mono text-[11px] font-bold tracking-wide text-[#92400E] uppercase"
                    >
                      {{ member.role }}
                    </span>
                  </div>
                  <span
                    class="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]"
                  >
                    <span class="h-1.5 w-1.5 rounded-full bg-[#B45309]" />
                    <span>{{ member.badge }}</span>
                  </span>
                </div>

                <!-- Baris 2: Nama & Afiliasi -->
                <div>
                  <h3
                    class="font-heading text-balance text-lg leading-snug font-extrabold text-[#18181B] sm:text-xl"
                  >
                    {{ member.name }}
                  </h3>
                  <p
                    class="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E]"
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      class="shrink-0 text-[#B45309]"
                      aria-hidden="true"
                    >
                      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    <span>{{ member.affiliation }}</span>
                  </p>
                </div>

                <!-- Baris 3: Jejak Gelombang Seismik P/S-Wave Penuh -->
                <div
                  class="flex items-center gap-3 rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] px-3 py-1.5"
                >
                  <span
                    class="shrink-0 font-mono text-[10px] font-bold text-[#92400E] tabular-nums"
                  >
                    P/S WAVE
                  </span>
                  <svg
                    viewBox="0 0 320 26"
                    preserveAspectRatio="none"
                    class="h-4 min-w-0 flex-1 overflow-visible text-[#B45309]"
                    aria-hidden="true"
                  >
                    <line
                      x1="0"
                      y1="14"
                      x2="320"
                      y2="14"
                      stroke="#18181B"
                      stroke-opacity="0.16"
                      stroke-width="1"
                      stroke-dasharray="2 3"
                    />
                    <path
                      :d="buildSeismicPath(member.name).path"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.6"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                    <circle
                      :cx="buildSeismicPath(member.name).peakX"
                      :cy="buildSeismicPath(member.name).peakY"
                      r="5"
                      fill="#FEBC2C"
                      opacity="0.35"
                      class="seismic-peak-ring"
                    />
                    <circle
                      :cx="buildSeismicPath(member.name).peakX"
                      :cy="buildSeismicPath(member.name).peakY"
                      r="2.4"
                      fill="#92400E"
                    />
                  </svg>
                </div>

                <!-- Baris 4: Deskripsi Fokus -->
                <p class="text-pretty text-xs leading-relaxed text-[#57534E] sm:text-[13px]">
                  {{ member.focus }}
                </p>

                <!-- Baris 5: Tag Keahlian & Tautan Sosial -->
                <div class="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span
                      v-for="tag in member.tags"
                      :key="tag"
                      class="rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] px-2 py-0.5 text-[11px] font-semibold text-[#57534E]"
                    >
                      {{ tag }}
                    </span>
                  </div>

                  <div class="flex shrink-0 items-center gap-2">
                    <a
                      :href="member.github"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-xs font-semibold text-zinc-800 transition-colors hover:border-[#FEBC2C] hover:bg-[#FEF3C7]/40"
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path
                          d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"
                        />
                        <path d="M9 18c-4.51 2-5-2-7-2" />
                      </svg>
                      <span>GitHub</span>
                    </a>
                    <a
                      :href="member.linkedin"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-xs font-semibold text-zinc-800 transition-colors hover:border-[#FEBC2C] hover:bg-[#FEF3C7]/40"
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path
                          d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"
                        />
                        <rect width="4" height="12" x="2" y="9" />
                        <circle cx="4" cy="4" r="2" />
                      </svg>
                      <span>LinkedIn</span>
                    </a>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.member-topo-card {
  background-image:
    radial-gradient(ellipse 52% 85% at 96% 18%, rgba(254, 188, 44, 0.1) 0%, transparent 72%),
    repeating-radial-gradient(
      circle at 96% 18%,
      transparent 0 18px,
      rgba(180, 83, 9, 0.05) 18px 19px
    );
}

.seismic-peak-ring {
  transform-box: fill-box;
  transform-origin: center;
  transition:
    transform 240ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 240ms ease;
}

.group:hover .seismic-peak-ring {
  transform: scale(1.45);
  opacity: 0.45;
}

@media (prefers-reduced-motion: reduce) {
  .seismic-peak-ring {
    transition: none;
  }
}
</style>
