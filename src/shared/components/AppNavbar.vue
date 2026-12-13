<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useInformationStore } from '@/features/information/store/useInformationStore'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'
import EduIcon from '@/features/education/components/EduIcon.vue'

const route = useRoute()
const router = useRouter()
const store = useInformationStore()
const { canInstall, isIosSafari, isStandalone, promptInstall } = usePwaOfflineSync()

const mobileMenuOpen = ref(false)
const navWrapRef = ref(null)
const openMenu = ref(null) // 'education' | 'evacuation' | null

const EDUCATION_MENUS = [
  { name: 'education-glossary', label: 'Glosarium Interaktif', icon: 'menu_book' },
  { name: 'education-simulation', label: 'Simulasi Bencana', icon: 'volcano' },
  { name: 'education-bag', label: 'Tas Siaga Bencana', icon: 'backpack' },
  { name: 'education-media', label: 'Video & Artikel Edukasi', icon: 'video_library' },
]

const EVACUATION_MENUS = [
  { name: 'evacuation', label: 'Rute Evakuasi' },
  { name: 'evacuation-logistics', label: 'Distribusi Logistik' },
]

function goHome() {
  openMenu.value = null
  mobileMenuOpen.value = false
  router.push({ name: 'home' })
}

function goInformation() {
  openMenu.value = null
  mobileMenuOpen.value = false
  router.push({ name: 'information' })
}

function toggleMenu(key) {
  openMenu.value = openMenu.value === key ? null : key
}

function navigateTo(routeName) {
  openMenu.value = null
  mobileMenuOpen.value = false
  router.push({ name: routeName })
}

function onDocClick(e) {
  if (navWrapRef.value && !navWrapRef.value.contains(e.target)) {
    openMenu.value = null
  }
}

function onKeyDown(e) {
  if (e.key === 'Escape') {
    openMenu.value = null
    mobileMenuOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKeyDown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <header
    class="relative h-[52px] md:h-14 shrink-0 z-50 bg-white border-b border-hairline px-3.5 md:px-5 flex items-center justify-between gap-3 font-sans text-ink"
  >
    <!-- Left: Brand + Desktop Navigation -->
    <div class="flex items-center gap-5 min-w-0">
      <button
        type="button"
        class="flex items-center gap-2 shrink-0 text-left cursor-pointer rounded-lg px-1 py-1 focus-visible:outline-2 focus-visible:outline-basalt"
        aria-label="Beranda Peta Siaga"
        @click="goHome"
      >
        <img
          src="/magma-space-logo.png"
          alt="Logo Peta Siaga"
          class="h-8 w-8 rounded-lg object-contain shrink-0"
        />
        <span class="text-[17px] md:text-[18px] font-extrabold tracking-tight text-basalt">
          Peta Siaga
        </span>
      </button>

      <nav
        ref="navWrapRef"
        aria-label="Navigasi utama"
        class="hidden md:flex items-center gap-1 text-[13px] font-semibold text-slatex"
      >
        <button
          type="button"
          class="px-3 py-1.5 rounded-lg transition-colors duration-150 cursor-pointer"
          :class="
            route.name === 'information'
              ? 'bg-basalt-soft text-basalt'
              : 'hover:bg-paper hover:text-ink'
          "
          @click="goInformation"
        >
          Informasi
        </button>

        <!-- Dropdown Edukasi -->
        <div class="relative">
          <button
            type="button"
            class="inline-flex items-center gap-0.5 px-3 py-1.5 rounded-lg transition-colors duration-150 cursor-pointer"
            :class="
              route.meta?.pillar === 'education'
                ? 'bg-basalt-soft text-basalt'
                : 'hover:bg-paper hover:text-ink'
            "
            :aria-expanded="openMenu === 'education'"
            @click="toggleMenu('education')"
          >
            <span>Edukasi</span>
            <span class="ms-icon !text-[16px] opacity-75" aria-hidden="true">expand_more</span>
          </button>
          <div
            v-if="openMenu === 'education'"
            class="absolute left-0 top-11 w-52 bg-white border border-hairline rounded-[14px] shadow-float py-1.5 z-50"
          >
            <button
              v-for="item in EDUCATION_MENUS"
              :key="item.name"
              type="button"
              class="w-full text-left px-3.5 py-2 text-[13px] transition-colors cursor-pointer flex items-center justify-between"
              :class="
                route.name === item.name
                  ? 'bg-basalt-soft text-basalt font-semibold'
                  : 'text-ink hover:bg-paper font-medium'
              "
              @click="navigateTo(item.name)"
            >
              <span>{{ item.label }}</span>
              <span
                v-if="route.name === item.name"
                class="ms-icon !text-[16px] text-basalt"
                aria-hidden="true"
              >
                check
              </span>
            </button>
          </div>
        </div>

        <!-- Dropdown Evakuasi -->
        <div class="relative">
          <button
            type="button"
            class="inline-flex items-center gap-0.5 px-3 py-1.5 rounded-lg transition-colors duration-150 cursor-pointer"
            :class="
              route.meta?.pillar === 'evacuation'
                ? 'bg-basalt-soft text-basalt'
                : 'hover:bg-paper hover:text-ink'
            "
            :aria-expanded="openMenu === 'evacuation'"
            @click="toggleMenu('evacuation')"
          >
            <span>Evakuasi</span>
            <span class="ms-icon !text-[16px] opacity-75" aria-hidden="true">expand_more</span>
          </button>
          <div
            v-if="openMenu === 'evacuation'"
            class="absolute left-0 top-11 w-48 bg-white border border-hairline rounded-[14px] shadow-float py-1.5 z-50"
          >
            <button
              v-for="item in EVACUATION_MENUS"
              :key="item.name"
              type="button"
              class="w-full text-left px-3.5 py-2 text-[13px] transition-colors cursor-pointer flex items-center justify-between"
              :class="
                route.name === item.name
                  ? 'bg-basalt-soft text-basalt font-semibold'
                  : 'text-ink hover:bg-paper font-medium'
              "
              @click="navigateTo(item.name)"
            >
              <span>{{ item.label }}</span>
              <span
                v-if="route.name === item.name"
                class="ms-icon !text-[16px] text-basalt"
                aria-hidden="true"
              >
                check
              </span>
            </button>
          </div>
        </div>
      </nav>
    </div>

    <!-- Right: Emergency Contact + Mobile Menu -->
    <div class="relative flex items-center gap-1.5 shrink-0">
      <!-- Emergency Contact & Data Info Button (Responsive Desktop + Mobile) -->
      <button
        v-if="(canInstall || isIosSafari) && !isStandalone"
        type="button"
        class="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 cursor-pointer"
        @click="promptInstall"
      >
        <EduIcon name="install_mobile" class="text-[16px]" />
        <span>Pasang Aplikasi</span>
      </button>
      <button
        type="button"
        title="Kontak Darurat 112 & Info Sumber Data"
        aria-label="Buka Kontak Darurat 112 dan Info Sumber Data"
        class="h-10 sm:h-9 min-w-[44px] px-2.5 sm:px-3 rounded-full bg-white hover:bg-[#FEF3F2] border border-hairline hover:border-[#FECDCA] text-ink text-xs font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer shrink-0"
        @click="store.openAboutModal()"
      >
        <span class="ms-icon !text-[16px] text-[#B42318] sm:hidden" aria-hidden="true">call</span>
        <span class="ms-icon !text-[16px] text-[#B42318] hidden sm:inline" aria-hidden="true">
          emergency
        </span>
        <span class="sm:hidden font-mono font-bold tabular-nums">112</span>
        <span class="hidden sm:inline">Darurat 112</span>
      </button>

      <!-- Mobile Menu Button (>= 44px touch target) -->
      <button
        type="button"
        class="md:hidden w-11 h-11 rounded-full hover:bg-paper text-ink flex items-center justify-center transition-colors cursor-pointer"
        aria-label="Buka menu navigasi"
        title="Menu"
        :aria-expanded="mobileMenuOpen"
        @click="mobileMenuOpen = !mobileMenuOpen"
      >
        <span class="ms-icon" aria-hidden="true">{{ mobileMenuOpen ? 'close' : 'menu' }}</span>
      </button>
    </div>

    <!-- Mobile Slide-Down Menu -->
    <div
      v-if="mobileMenuOpen"
      class="md:hidden fixed inset-x-3 top-[58px] bg-white border border-hairline rounded-[14px] shadow-float p-3 z-50 space-y-2.5 text-[13px]"
    >
      <div class="space-y-1">
        <div class="text-[12px] font-semibold text-slatex px-2">Edukasi</div>
        <button
          v-for="item in EDUCATION_MENUS"
          :key="'m-' + item.name"
          type="button"
          class="w-full min-h-[44px] text-left px-3 py-2 rounded-lg hover:bg-paper font-medium text-ink flex items-center justify-between cursor-pointer"
          @click="navigateTo(item.name)"
        >
          <span>{{ item.label }}</span>
          <span class="ms-icon !text-[18px] text-slatex" aria-hidden="true">chevron_right</span>
        </button>
      </div>
      <div class="border-t border-hairline pt-2 space-y-1">
        <div class="text-[12px] font-semibold text-slatex px-2">Evakuasi</div>
        <button
          v-for="item in EVACUATION_MENUS"
          :key="'m-' + item.name"
          type="button"
          class="w-full min-h-[44px] text-left px-3 py-2 rounded-lg hover:bg-paper font-medium text-ink flex items-center justify-between cursor-pointer"
          @click="navigateTo(item.name)"
        >
          <span>{{ item.label }}</span>
          <span class="ms-icon !text-[18px] text-slatex" aria-hidden="true">chevron_right</span>
        </button>
      </div>
      <div class="border-t border-hairline pt-2">
        <button
          type="button"
          class="w-full min-h-[44px] text-left px-3 py-2 rounded-lg hover:bg-[#FEF3F2] font-medium text-ink flex items-center gap-2 cursor-pointer"
          @click="mobileMenuOpen = false; store.openAboutModal()"
        >
          <span class="ms-icon !text-[19px] text-[#B42318]" aria-hidden="true">emergency</span>
          <span>Kontak Darurat &amp; Info Data</span>
        </button>
      </div>
    </div>
  </header>

  <!-- Mobile Bottom Navigation (< 768px) with iOS Safe-Area Inset -->
  <nav
    aria-label="Navigasi bawah mobile"
    class="md:hidden fixed bottom-0 inset-x-0 z-40 min-h-[56px] pb-[env(safe-area-inset-bottom)] bg-white border-t border-hairline grid grid-cols-3 text-[12px] font-semibold text-slatex"
  >
    <button
      type="button"
      class="min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
      :class="route.name === 'information' ? 'text-basalt' : 'text-slatex hover:text-ink'"
      @click="goInformation"
    >
      <span class="ms-icon !text-[20px]" aria-hidden="true">map</span>
      <span>Informasi</span>
    </button>
    <button
      type="button"
      class="min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
      :class="route.meta?.pillar === 'education' ? 'text-basalt' : 'text-slatex hover:text-ink'"
      @click="navigateTo('education-glossary')"
    >
      <span class="ms-icon !text-[20px]" aria-hidden="true">school</span>
      <span>Edukasi</span>
    </button>
    <button
      type="button"
      class="min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
      :class="route.meta?.pillar === 'evacuation' ? 'text-basalt' : 'text-slatex hover:text-ink'"
      @click="navigateTo('evacuation')"
    >
      <span class="ms-icon !text-[20px]" aria-hidden="true">directions_run</span>
      <span>Evakuasi</span>
    </button>
  </nav>
</template>
