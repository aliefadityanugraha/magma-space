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

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 text-slate-900">
    <!-- 1. HEADER & STATUS OFFLINE-READY -->
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <span
            class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800"
          >
            <EduIcon :name="isOnline ? 'cloud_done' : 'cloud_off'" class="text-[14px]" />
            <span>{{ isOnline ? 'Offline-Ready • Materi Tersimpan' : 'Mode Luring • Ringkasan & Artikel Aktif' }}</span>
          </span>
        </div>
        <h1 class="mt-2.5 flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          <EduIcon name="school" class="text-[28px] text-emerald-700" />
          <span>Video &amp; Artikel Edukasi Mitigasi</span>
        </h1>
        <p class="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
          Kumpulan video panduan evakuasi, infografis kesiapsiagaan, dan kajian resmi PVMBG / BNPB
          yang ringkas, ringan, dan tetap bisa dipelajari secara luring.
        </p>
      </div>

      <!-- Pencarian Judul / Topik -->
      <div class="relative w-full sm:w-72">
        <EduIcon
          name="search"
          class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-400"
        />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Cari judul atau topik mitigasi..."
          aria-label="Cari materi edukasi"
          class="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none sm:text-sm"
        />
        <button
          v-if="searchQuery"
          type="button"
          aria-label="Hapus pencarian"
          class="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          @click="searchQuery = ''"
        >
          <EduIcon name="close" class="text-[15px]" />
        </button>
      </div>
    </header>

    <!-- 2. TAB TIPE KONTEN & CHIP KATEGORI -->
    <div class="mt-6 space-y-3">
      <!-- Tab Tipe Konten -->
      <div
        class="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3"
        role="tablist"
        aria-label="Filter tipe materi"
      >
        <button
          v-for="tab in TYPE_TABS"
          :key="tab.key"
          type="button"
          role="tab"
          :aria-selected="activeType === tab.key"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition"
          :class="
            activeType === tab.key
              ? 'bg-[#FEBC2C] text-zinc-900 shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
          "
          @click="activeType = tab.key"
        >
          <EduIcon :name="tab.icon" class="text-[16px]" />
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.key === 'saved' && savedIds.length"
            class="ml-0.5 rounded-full px-1.5 py-0.5 text-[10px]"
            :class="activeType === 'saved' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'"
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
          class="cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition"
          :class="
            activeCategory === cat
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
          "
          @click="activeCategory = cat"
        >
          {{ cat }}
        </button>
      </div>
    </div>

    <!-- 3. GRID KARTU RESPONSIF -->
    <div
      v-if="!filteredItems.length"
      class="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"
    >
      <EduIcon name="video_library" class="text-[36px] text-slate-300" />
      <p class="mt-2 text-sm font-bold text-slate-700">Belum ada materi yang sesuai filter</p>
      <p class="mt-1 text-xs text-slate-500">
        Coba ubah kata kunci pencarian, kategori bencana, atau tab tipe konten.
      </p>
    </div>

    <div v-else class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <article
        v-for="item in filteredItems"
        :key="item.id"
        class="group flex flex-col overflow-hidden rounded-3xl border border-zinc-100 bg-white shadow-xs transition hover:border-[#FEBC2C]/60 hover:shadow-md"
      >
        <!-- Thumbnail / Facade 16:9 -->
        <div
          class="relative aspect-video w-full cursor-pointer overflow-hidden bg-slate-100"
          @click="openModal(item)"
        >
          <img
            v-if="getThumbUrl(item)"
            :src="getThumbUrl(item)"
            :alt="item.title"
            loading="lazy"
            class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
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

          <!-- Play overlay untuk video -->
          <div
            v-if="item.type === 'video'"
            class="absolute inset-0 flex items-center justify-center bg-slate-900/15 transition group-hover:bg-slate-900/25"
          >
            <span
              class="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-emerald-700 shadow-lg transition group-hover:scale-110"
            >
              <EduIcon name="play_arrow" :filled="true" class="text-[28px]" />
            </span>
          </div>

          <!-- Badge Tipe & Durasi -->
          <span
            class="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-xs"
          >
            <EduIcon :name="item.type === 'video' ? 'play_circle' : 'article'" class="text-[13px]" />
            <span>{{ item.type === 'video' ? 'Video' : 'Artikel' }} • {{ item.durationOrReadTime }}</span>
          </span>

          <!-- Tombol Bookmark Luring -->
          <button
            type="button"
            class="absolute top-2.5 right-2.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/95 shadow-sm transition hover:scale-105"
            :class="savedSet.has(item.id) ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-800'"
            :aria-label="savedSet.has(item.id) ? 'Hapus dari tersimpan' : 'Simpan untuk dibaca luring'"
            @click.stop="toggleBookmark(item.id)"
          >
            <EduIcon
              :name="savedSet.has(item.id) ? 'bookmark' : 'bookmark_border'"
              :filled="savedSet.has(item.id)"
              class="text-[18px]"
            />
          </button>
        </div>

        <!-- Isi Kartu -->
        <div class="flex flex-1 flex-col p-4">
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <span
              class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold"
              :class="getCategoryStyle(item.category).badge"
            >
              <EduIcon :name="getCategoryStyle(item.category).icon" class="text-[12px]" />
              <span>{{ item.category }}</span>
            </span>
            <span class="truncate text-slate-400">{{ item.source }}</span>
          </div>

          <h2
            class="mt-2.5 line-clamp-2 cursor-pointer text-sm font-bold leading-snug text-slate-900 transition group-hover:text-emerald-700 sm:text-[15px]"
            @click="openModal(item)"
          >
            {{ item.title }}
          </h2>

          <p class="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-600">
            {{ item.summary }}
          </p>

          <div class="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <span class="text-[11px] text-slate-400">{{ item.publishedAt }}</span>
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-emerald-700 transition hover:text-emerald-800"
              @click="openModal(item)"
            >
              <span>{{ item.type === 'video' ? 'Tonton & Pelajari' : 'Baca Materi' }}</span>
              <EduIcon name="arrow_forward" class="text-[15px]" />
            </button>
          </div>
        </div>
      </article>
    </div>

    <!-- 4. MODAL PEMUTAR VIDEO (LAZY IFRAME) & PEMBACA ARTIKEL INTERAKTIF -->
    <div
      v-if="activeModalItem"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      :aria-label="activeModalItem.title"
      @click.self="closeModal"
    >
      <div
        class="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <!-- Header Modal -->
        <div class="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-6">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                :class="getCategoryStyle(activeModalItem.category).badge"
              >
                <EduIcon :name="getCategoryStyle(activeModalItem.category).icon" class="text-[12px]" />
                <span>{{ activeModalItem.category }}</span>
              </span>
              <span class="text-[11px] font-medium text-slate-500">
                {{ activeModalItem.source }} • {{ activeModalItem.durationOrReadTime }}
              </span>
            </div>
            <h2 class="mt-1.5 text-base font-extrabold leading-snug text-slate-900 sm:text-lg">
              {{ activeModalItem.title }}
            </h2>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <button
              type="button"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100"
              :class="{ 'border-emerald-200 bg-emerald-50 text-emerald-700': savedSet.has(activeModalItem.id) }"
              aria-label="Simpan materi"
              @click="toggleBookmark(activeModalItem.id)"
            >
              <EduIcon
                :name="savedSet.has(activeModalItem.id) ? 'bookmark' : 'bookmark_border'"
                :filled="savedSet.has(activeModalItem.id)"
                class="text-[18px]"
              />
            </button>
            <button
              type="button"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Tutup modal"
              @click="closeModal"
            >
              <EduIcon name="close" class="text-[20px]" />
            </button>
          </div>
        </div>

        <!-- Konten Scrollable Modal -->
        <div class="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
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
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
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
                    <tr v-for="(row, rIdx) in tbl.rows" :key="`row-${rIdx}`" class="hover:bg-slate-50/80">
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
            <h3 class="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-emerald-900 uppercase">
              <EduIcon name="shield" class="text-[16px] text-emerald-700" />
              <span>Poin Penting Keselamatan</span>
            </h3>
            <ul class="mt-2.5 space-y-2">
              <li
                v-for="(point, idx) in activeModalItem.keyTakeaways"
                :key="idx"
                class="flex items-start gap-2 text-xs leading-relaxed text-slate-800 sm:text-sm"
              >
                <EduIcon name="check_circle" :filled="true" class="mt-0.5 text-[16px] text-emerald-600" />
                <span>{{ point }}</span>
              </li>
            </ul>
          </div>
        </div>

        <!-- Footer Modal + Pintasan Langsung -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-4 py-3 sm:px-6"
        >
          <RouterLink
            v-if="activeModalItem.relatedRoute"
            :to="activeModalItem.relatedRoute"
            class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
            @click="closeModal"
          >
            <EduIcon name="view_in_ar" class="text-[16px]" />
            <span>{{ activeModalItem.relatedLabel || 'Praktikkan di Simulasi 3D' }}</span>
            <EduIcon name="arrow_forward" class="text-[15px]" />
          </RouterLink>

          <button
            type="button"
            class="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            @click="closeModal"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
