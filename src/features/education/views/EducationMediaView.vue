<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import EduIcon from '../components/EduIcon.vue'
import curatedMedia from '../data/educationMediaItems.json'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'

const BOOKMARK_KEY = 'geopulse_edu_bookmarks_v1'

const TYPE_TABS = [
  { key: 'all', label: 'Semua', icon: 'apps' },
  { key: 'video', label: 'Video Edukasi', icon: 'play_circle' },
  { key: 'article', label: 'Artikel & Kajian', icon: 'article' },
  { key: 'saved', label: 'Tersimpan', icon: 'bookmark' },
]

const CATEGORIES = [
  'Semua',
  'Gunung Api',
  'Gempa & Tsunami',
  'Gerakan Tanah',
  'Kesiapsiagaan Warga',
]

const CATEGORY_STYLE = {
  'Gunung Api': {
    icon: 'volcano',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    gradient: 'from-orange-100 via-amber-50 to-slate-100 text-orange-700',
  },
  'Gempa & Tsunami': {
    icon: 'tsunami',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    gradient: 'from-sky-100 via-cyan-50 to-slate-100 text-sky-700',
  },
  'Gerakan Tanah': {
    icon: 'landslide',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    gradient: 'from-amber-100 via-yellow-50 to-slate-100 text-amber-700',
  },
  'Kesiapsiagaan Warga': {
    icon: 'backpack',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    gradient: 'from-emerald-100 via-teal-50 to-slate-100 text-emerald-700',
  },
}

const { isOnline } = usePwaOfflineSync()

const activeType = ref('all')
const activeCategory = ref('Semua')
const searchQuery = ref('')
const activeModalItem = ref(null)
const failedThumbIds = ref({})

function loadBookmarks() {
  try {
    const raw = window?.localStorage?.getItem(BOOKMARK_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const savedIds = ref(loadBookmarks())

watch(
  savedIds,
  (ids) => {
    try {
      window?.localStorage?.setItem(BOOKMARK_KEY, JSON.stringify(ids))
    } catch {
      // Abaikan quota/private mode
    }
  },
  { deep: true },
)

const allItems = computed(() => (Array.isArray(curatedMedia) ? curatedMedia : []))

const savedSet = computed(() => new Set(savedIds.value))

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return allItems.value.filter((item) => {
    if (activeType.value === 'video' && item.type !== 'video') return false
    if (activeType.value === 'article' && item.type !== 'article') return false
    if (activeType.value === 'saved' && !savedSet.value.has(item.id)) return false
    if (activeCategory.value !== 'Semua' && item.category !== activeCategory.value) return false
    if (!q) return true
    return (
      item.title?.toLowerCase().includes(q) ||
      item.summary?.toLowerCase().includes(q) ||
      item.category?.toLowerCase().includes(q) ||
      item.source?.toLowerCase().includes(q)
    )
  })
})

function getThumbUrl(item) {
  if (failedThumbIds.value[item.id]) return ''
  if (item.thumbnail) return item.thumbnail
  if (item.youtubeId) return `https://i.ytimg.com/vi/${item.youtubeId}/hqdefault.jpg`
  return ''
}

function markThumbFailed(id) {
  failedThumbIds.value = { ...failedThumbIds.value, [id]: true }
}

function getCategoryStyle(category) {
  return CATEGORY_STYLE[category] || CATEGORY_STYLE['Kesiapsiagaan Warga']
}

function toggleBookmark(id) {
  if (!id) return
  if (savedSet.value.has(id)) {
    savedIds.value = savedIds.value.filter((item) => item !== id)
  } else {
    savedIds.value = [...savedIds.value, id]
  }
}

function openModal(item) {
  activeModalItem.value = item
}

function closeModal() {
  activeModalItem.value = null
}

function handleKeydown(e) {
  if (e.key === 'Escape' && activeModalItem.value) {
    closeModal()
  }
}

function formatPublishedDate(raw) {
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return String(raw)
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="mx-auto w-full max-w-7xl px-4 pt-4 pb-16 font-sans text-zinc-900 sm:px-6 sm:pt-6">
    <!-- 1. HEADER EDITORIAL & PENCARIAN -->
    <header class="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div class="max-w-2xl space-y-2.5">
        <div
          class="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3.5 py-1 text-[11px] font-bold tracking-wider text-zinc-700 uppercase shadow-2xs"
        >
          <span
            class="h-2 w-2 rounded-full"
            :class="isOnline ? 'bg-emerald-500' : 'bg-amber-500'"
          />
          <span>{{
            isOnline ? 'Edukasi Mitigasi • Offline-Ready' : 'Mode Luring • Materi Tersimpan'
          }}</span>
        </div>

        <h1 class="font-heading text-3xl font-extrabold tracking-tight text-zinc-900 sm:text-4xl">
          Video &amp; Artikel <span class="text-[#FEBC2C]">Edukasi Mitigasi.</span>
        </h1>
        <p class="text-xs leading-relaxed text-stone-500 sm:text-sm">
          Panduan visual resmi PVMBG &amp; MAGMA Indonesia yang ringkas, ringan, dan tetap dapat
          dibaca meski tanpa koneksi internet.
        </p>
      </div>

      <!-- Pencarian Pill -->
      <div class="relative w-full lg:w-80">
        <EduIcon
          name="search"
          class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[18px] text-[#374151]"
        />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Cari judul atau topik mitigasi..."
          aria-label="Cari materi edukasi"
          class="min-h-9 w-full rounded-xl border border-[#78716C] bg-white py-2 pr-9 pl-10 text-xs text-zinc-900 shadow-2xs placeholder:text-stone-500 focus:border-[#FEBC2C] focus:outline-none sm:text-sm"
        />
        <button
          v-if="searchQuery"
          type="button"
          aria-label="Hapus pencarian"
          class="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-zinc-800"
          @click="searchQuery = ''"
        >
          <EduIcon name="close" class="text-[15px]" />
        </button>
      </div>
    </header>

    <!-- 2. TOOLBAR FILTER TERPADU (Segmented Tabs + Category Chips) -->
    <div
      class="mt-7 flex flex-col gap-3 border-y border-zinc-100 py-3.5 lg:flex-row lg:items-center lg:justify-between"
    >
      <!-- Segmented Tipe Konten -->
      <div
        class="inline-flex w-fit flex-wrap items-center gap-1 rounded-full bg-stone-100 p-1"
        role="tablist"
        aria-label="Filter tipe materi"
      >
        <button
          v-for="tab in TYPE_TABS"
          :key="tab.key"
          type="button"
          role="tab"
          :aria-selected="activeType === tab.key"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition"
          :class="
            activeType === tab.key
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-stone-500 hover:text-zinc-900'
          "
          @click="activeType = tab.key"
        >
          <EduIcon
            :name="tab.icon"
            class="text-[15px]"
            :class="activeType === tab.key ? 'text-[#D99600]' : ''"
          />
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.key === 'saved' && savedIds.length"
            class="rounded-full bg-[#FEBC2C]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#9A6300]"
          >
            {{ savedIds.length }}
          </span>
        </button>
      </div>

      <!-- Chip Kategori Bencana -->
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          v-for="cat in CATEGORIES"
          :key="cat"
          type="button"
          class="cursor-pointer rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition"
          :class="
            activeCategory === cat
              ? 'bg-zinc-900 text-white shadow-2xs'
              : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:text-zinc-900'
          "
          @click="activeCategory = cat"
        >
          {{ cat }}
        </button>
      </div>
    </div>

    <!-- 3. GRID KARTU EDITORIAL RESPONSIF -->
    <div
      v-if="!filteredItems.length"
      class="mt-10 rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center"
    >
      <EduIcon name="video_library" class="text-[40px] text-stone-300" />
      <p class="font-heading mt-3 text-base font-bold text-zinc-800">
        Belum ada materi yang sesuai filter
      </p>
      <p class="mt-1 text-xs text-stone-500">
        Coba ubah kata kunci pencarian, kategori bencana, atau tab tipe konten.
      </p>
    </div>

    <div v-else class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <article
        v-for="item in filteredItems"
        :key="item.id"
        class="group flex flex-col rounded-3xl border border-zinc-100 bg-white p-3.5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#FEBC2C]/60 hover:shadow-md"
      >
        <!-- Thumbnail Inset 16:9 -->
        <div
          class="relative aspect-video w-full cursor-pointer overflow-hidden rounded-2xl bg-stone-100"
          @click="openModal(item)"
        >
          <img
            v-if="getThumbUrl(item)"
            :src="getThumbUrl(item)"
            :alt="item.title"
            loading="lazy"
            decoding="async"
            class="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            @error="markThumbFailed(item.id)"
          />
          <div
            v-else
            class="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-4"
            :class="getCategoryStyle(item.category).gradient"
          >
            <EduIcon :name="getCategoryStyle(item.category).icon" class="text-[42px] opacity-85" />
            <span class="mt-1.5 text-[11px] font-bold tracking-wide uppercase opacity-75">
              {{ item.category }}
            </span>
          </div>

          <!-- Play overlay bersih untuk video -->
          <div
            v-if="item.type === 'video'"
            class="absolute inset-0 flex items-center justify-center bg-zinc-950/15 transition group-hover:bg-zinc-950/25"
          >
            <span
              class="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-zinc-900 shadow-lg transition group-hover:scale-110 group-hover:bg-[#FEBC2C]"
            >
              <EduIcon name="play_arrow" :filled="true" class="text-[28px]" />
            </span>
          </div>

          <!-- Badge Kategori Frosted Putih di Kiri Bawah (selaras kartu Beranda) -->
          <span
            class="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10.5px] font-bold text-zinc-800 shadow-xs backdrop-blur-xs"
          >
            <EduIcon
              :name="getCategoryStyle(item.category).icon"
              class="text-[13px] text-[#D99600]"
            />
            <span>{{ item.category }}</span>
          </span>

          <!-- Tombol Bookmark Luring -->
          <button
            type="button"
            class="absolute top-2.5 right-2.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/95 shadow-xs backdrop-blur-xs transition hover:scale-105"
            :class="savedSet.has(item.id) ? 'text-[#D99600]' : 'text-stone-500 hover:text-zinc-900'"
            :aria-label="
              savedSet.has(item.id) ? 'Hapus dari tersimpan' : 'Simpan untuk dibaca luring'
            "
            @click.stop="toggleBookmark(item.id)"
          >
            <EduIcon
              :name="savedSet.has(item.id) ? 'bookmark' : 'bookmark_border'"
              :filled="savedSet.has(item.id)"
              class="text-[18px]"
            />
          </button>
        </div>

        <!-- Isi Kartu Bersih -->
        <div class="flex flex-1 flex-col px-1 pt-3.5 pb-1">
          <div class="flex items-center gap-1.5 text-[11px] font-medium text-stone-400">
            <span class="font-bold text-zinc-700">
              {{ item.type === 'video' ? 'Video' : 'Artikel' }}
            </span>
            <span>•</span>
            <span class="truncate">{{ item.source }}</span>
          </div>

          <h2
            class="font-heading mt-1.5 line-clamp-2 cursor-pointer text-[15px] font-extrabold leading-snug text-zinc-900 transition group-hover:text-[#B57600]"
            @click="openModal(item)"
          >
            {{ item.title }}
          </h2>

          <p class="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-stone-500">
            {{ item.summary }}
          </p>

          <div class="mt-4 flex items-center justify-between pt-2">
            <span class="text-[11px] font-medium text-stone-400">
              {{ formatPublishedDate(item.publishedAt) }}
            </span>
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#D99600] transition hover:text-[#B57600]"
              @click="openModal(item)"
            >
              <span>{{ item.type === 'video' ? 'Tonton' : 'Baca Materi' }}</span>
              <EduIcon
                name="arrow_forward"
                class="text-[15px] transition-transform group-hover:translate-x-0.5"
              />
            </button>
          </div>
        </div>
      </article>
    </div>

    <!-- 4. FULL-SCREEN READER OVERLAY (Tanpa Pindah Halaman / Route Baru) -->
    <div
      v-if="activeModalItem"
      class="fixed inset-0 z-[70] flex h-[100dvh] w-full flex-col bg-stone-50"
      role="dialog"
      aria-modal="true"
      :aria-label="activeModalItem.title"
    >
      <!-- Sticky Top Header Bar -->
      <div class="shrink-0 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md">
        <div
          class="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8"
        >
          <div class="flex min-w-0 items-center gap-3">
            <button
              type="button"
              class="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-xs font-bold text-zinc-800 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
              aria-label="Kembali ke daftar materi"
              @click="closeModal"
            >
              <EduIcon name="arrow_back" class="text-[17px]" />
              <span class="hidden sm:inline">Kembali</span>
            </button>

            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span
                  class="inline-flex items-center gap-1 rounded-full bg-[#FEBC2C]/18 px-2.5 py-0.5 text-[10px] font-bold text-[#9A6300]"
                >
                  <EduIcon
                    :name="getCategoryStyle(activeModalItem.category).icon"
                    class="text-[12px]"
                  />
                  <span>{{ activeModalItem.category }}</span>
                </span>
                <span class="truncate text-[11px] font-medium text-stone-500">
                  {{ activeModalItem.source }} • {{ activeModalItem.durationOrReadTime }}
                </span>
              </div>
              <h2
                class="font-heading mt-0.5 truncate text-sm font-extrabold text-zinc-900 sm:text-lg"
              >
                {{ activeModalItem.title }}
              </h2>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition"
              :class="
                savedSet.has(activeModalItem.id)
                  ? 'border-[#FEBC2C] bg-[#FEBC2C]/15 text-[#9A6300]'
                  : 'border-stone-200 bg-white text-zinc-700 hover:bg-stone-50'
              "
              aria-label="Simpan materi"
              @click="toggleBookmark(activeModalItem.id)"
            >
              <EduIcon
                :name="savedSet.has(activeModalItem.id) ? 'bookmark' : 'bookmark_border'"
                :filled="savedSet.has(activeModalItem.id)"
                class="text-[17px]"
              />
              <span class="hidden sm:inline">
                {{ savedSet.has(activeModalItem.id) ? 'Tersimpan' : 'Simpan' }}
              </span>
            </button>
          </div>
        </div>
      </div>

      <!-- Konten Scrollable Full-Page -->
      <div class="min-h-0 flex-1 overflow-y-auto">
        <div class="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-8">
          <div class="space-y-6 rounded-3xl border border-zinc-100 bg-white p-5 shadow-xs sm:p-8">
            <h1 class="font-heading text-xl font-extrabold leading-snug text-zinc-900 sm:text-2xl">
              {{ activeModalItem.title }}
            </h1>
            <!-- Pemutar Video Lazy Iframe (khusus tipe video) -->
            <div v-if="activeModalItem.type === 'video' && activeModalItem.youtubeId">
              <div
                v-if="isOnline"
                class="aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900"
              >
                <iframe
                  :src="`https://www.youtube-nocookie.com/embed/${activeModalItem.youtubeId}?autoplay=1&rel=0`"
                  :title="activeModalItem.title"
                  class="h-full w-full"
                  allow="
                    accelerometer;
                    autoplay;
                    clipboard-write;
                    encrypted-media;
                    gyroscope;
                    picture-in-picture;
                  "
                  allowfullscreen
                />
              </div>

              <!-- Fallback ramah saat offline -->
              <div
                v-else
                class="flex flex-col items-center justify-center rounded-xl border border-amber-200 bg-amber-50/80 p-6 text-center"
              >
                <EduIcon name="cloud_off" class="text-[32px] text-amber-600" />
                <p class="mt-2 text-sm font-bold text-amber-900">
                  Pemutar Video Membutuhkan Koneksi Internet
                </p>
                <p class="mt-1 max-w-md text-xs leading-relaxed text-amber-800">
                  Anda sedang dalam Mode Luring. Anda tetap dapat membaca ringkasan materi dan poin
                  langkah keselamatan di bawah ini.
                </p>
              </div>
            </div>

            <!-- Ringkasan / Isi Artikel -->
            <div>
              <p class="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                {{ activeModalItem.body || activeModalItem.summary }}
              </p>
            </div>

            <!-- Tabel Data Terstruktur (jika artikel memiliki tabel, misal Daftar 127 Gunung Api) -->
            <div v-if="activeModalItem.tables?.length" class="space-y-4">
              <div
                v-for="(tbl, tIdx) in activeModalItem.tables"
                :key="`tbl-${tIdx}`"
                class="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <div class="border-b border-slate-200 bg-slate-50 px-3.5 py-2">
                  <h3 class="text-xs font-bold text-slate-800">{{ tbl.title }}</h3>
                </div>
                <div class="max-h-64 overflow-auto">
                  <table class="w-full border-collapse text-left text-xs">
                    <thead class="sticky top-0 bg-slate-100 text-[11px] font-bold text-slate-700">
                      <tr>
                        <th
                          v-for="(col, cIdx) in tbl.columns"
                          :key="`col-${cIdx}`"
                          class="whitespace-nowrap border-b border-slate-200 px-3 py-2"
                        >
                          {{ col }}
                        </th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 text-slate-700">
                      <tr
                        v-for="(row, rIdx) in tbl.rows"
                        :key="`row-${rIdx}`"
                        class="hover:bg-slate-50/80"
                      >
                        <td
                          v-for="(cell, cellIdx) in row"
                          :key="`cell-${cellIdx}`"
                          class="px-3 py-2 align-top"
                          :class="
                            cellIdx === 0
                              ? 'whitespace-nowrap font-semibold text-slate-900'
                              : row.length === 5 && cellIdx === 1
                                ? 'whitespace-nowrap font-semibold text-slate-900'
                                : row.length === 5 && cellIdx >= 2 && cellIdx <= 3
                                  ? 'whitespace-nowrap font-mono text-[11px] text-slate-500'
                                  : 'min-w-[160px] leading-relaxed'
                          "
                        >
                          {{ cell }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <!-- Kotak Poin Penting Keselamatan -->
            <div
              v-if="activeModalItem.keyTakeaways?.length"
              class="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4"
            >
              <h3
                class="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-emerald-900 uppercase"
              >
                <EduIcon name="shield" class="text-[16px] text-emerald-700" />
                <span>Poin Penting Keselamatan</span>
              </h3>
              <ul class="mt-2.5 space-y-2">
                <li
                  v-for="(point, idx) in activeModalItem.keyTakeaways"
                  :key="idx"
                  class="flex items-start gap-2 text-xs leading-relaxed text-slate-800 sm:text-sm"
                >
                  <EduIcon
                    name="check_circle"
                    :filled="true"
                    class="mt-0.5 text-[16px] text-emerald-600"
                  />
                  <span>{{ point }}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <!-- Sticky Footer Bar + Pintasan Langsung -->
      <div class="shrink-0 border-t border-zinc-200/80 bg-white/95 backdrop-blur-md">
        <div
          class="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-8"
        >
          <RouterLink
            v-if="activeModalItem.relatedRoute"
            :to="activeModalItem.relatedRoute"
            class="inline-flex items-center gap-1.5 rounded-full bg-[#FEBC2C] px-5 py-2 text-xs font-extrabold text-zinc-900 shadow-xs transition hover:brightness-95"
            @click="closeModal"
          >
            <EduIcon name="view_in_ar" class="text-[16px]" />
            <span>{{ activeModalItem.relatedLabel || 'Praktikkan di Simulasi 3D' }}</span>
            <EduIcon name="arrow_forward" class="text-[15px]" />
          </RouterLink>

          <button
            type="button"
            class="cursor-pointer rounded-full border border-stone-200 bg-white px-4 py-2 text-xs font-bold text-zinc-700 transition hover:bg-stone-100"
            @click="closeModal"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
