<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useInformationStore } from '@/features/information/store/useInformationStore'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'
import EduIcon from '@/features/education/components/EduIcon.vue'
import StatusTickerBar from '@/features/information/components/StatusTickerBar.vue'
import { isRouteNavigating, prefetchRouteByName } from '@/app/router'

const route = useRoute()
const router = useRouter()
const store = useInformationStore()
const { canInstall, isIosSafari, isStandalone, promptInstall } = usePwaOfflineSync()

const mobileMenuOpen = ref(false)
const navWrapRef = ref(null)
const openMenu = ref(null) // 'education' | null
const isScrolledPastTop = ref(false)

const isLandingPage = computed(() => route.name === 'home')
const isTransparentLanding = computed(() => route.path === '/' && !isScrolledPastTop.value)

function onWindowScroll() {
  isScrolledPastTop.value = typeof window !== 'undefined' && window.scrollY > 20
}

const EDUCATION_MENUS = [
  { name: 'education-simulation', label: 'Simulasi 3D', icon: 'volcano' },
  { name: 'education-glossary', label: 'Glosarium 3D', icon: 'menu_book' },
  { name: 'education-bag', label: 'Tas Siaga', icon: 'backpack' },
  { name: 'education-media', label: 'Video & Artikel', icon: 'video_library' },
]

function navigateTo(routeName) {
  openMenu.value = null
  mobileMenuOpen.value = false
  router.push({ name: routeName })
}

function toggleMenu(key) {
  openMenu.value = openMenu.value === key ? null : key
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
  onWindowScroll()
  window.addEventListener('scroll', onWindowScroll, { passive: true })
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKeyDown)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onWindowScroll)
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <!-- Indikator progres tipis saat chunk halaman sedang dimuat -->
  <div
    v-if="isRouteNavigating"
    class="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2.5px] overflow-hidden bg-[#FEBC2C]/25"
    aria-hidden="true"
  >
    <div class="h-full w-1/2 animate-pulse bg-[#FEBC2C]" />
  </div>

  <!-- Global Floating Pill Navbar (fixed overlay transparan; menyatu tanpa jarak dengan ticker di /informasi) -->
  <div
    class="pointer-events-none fixed inset-x-0 top-0 z-50 w-full bg-transparent px-3 pt-2.5 sm:px-6 sm:pt-3"
  >
    <div
      class="pointer-events-auto mx-auto max-w-7xl border font-sans text-zinc-900 transition-colors duration-200"
      :class="[
        route.name === 'information' ? 'rounded-[20px] sm:rounded-[24px]' : 'rounded-full',
        isTransparentLanding
          ? 'border-transparent bg-transparent shadow-none'
          : 'border-zinc-200/80 bg-[#FAFAF9]/90 shadow-md backdrop-blur-md',
      ]"
    >
      <header
        class="flex items-center justify-between gap-2 px-3.5 py-2 sm:gap-3 sm:px-6"
        :class="route.name === 'information' ? 'rounded-t-[19px] sm:rounded-t-[23px]' : ''"
      >
        <!-- Left: Brand Logo -->
        <button
          type="button"
          class="flex shrink-0 cursor-pointer items-center rounded-full px-1 py-0.5 text-left focus-visible:outline-2 focus-visible:outline-[#FEBC2C]"
          aria-label="Beranda MAGMA SPACE"
          @click="navigateTo('home')"
        >
          <img
            src="/magma-space-logo.png"
            alt="MAGMA SPACE"
            class="h-8 w-auto shrink-0 object-contain sm:h-10"
          />
        </button>

        <!-- Center: Desktop Navigation -->
        <nav
          ref="navWrapRef"
          aria-label="Navigasi utama"
          class="hidden items-center gap-1 text-[13px] font-medium text-stone-600 md:flex"
        >
          <button
            type="button"
            class="cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 transition-colors lg:px-3.5"
            :class="
              route.name === 'information'
                ? 'bg-[#FEBC2C]/15 font-semibold text-zinc-900'
                : 'hover:bg-stone-100 hover:text-zinc-900'
            "
            @mouseenter="prefetchRouteByName('information')"
            @focus="prefetchRouteByName('information')"
            @click="navigateTo('information')"
          >
            Peta &amp; Pantauan
          </button>

          <!-- Dropdown Edukasi -->
          <div class="relative">
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 transition-colors lg:px-3.5"
              :class="
                route.meta?.pillar === 'education'
                  ? 'bg-[#FEBC2C]/15 font-semibold text-zinc-900'
                  : 'hover:bg-stone-100 hover:text-zinc-900'
              "
              :aria-expanded="openMenu === 'education'"
              @click="toggleMenu('education')"
            >
              <span>Edukasi</span>
              <EduIcon
                name="expand_more"
                class="text-[16px] opacity-75 transition-transform duration-150"
                :class="{ 'rotate-180': openMenu === 'education' }"
              />
            </button>

            <div
              v-if="openMenu === 'education'"
              class="absolute left-0 top-11 z-50 w-56 rounded-2xl border border-zinc-100 bg-white/95 p-1.5 shadow-lg backdrop-blur-md"
            >
              <button
                v-for="item in EDUCATION_MENUS"
                :key="item.name"
                type="button"
                class="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] transition-colors"
                :class="
                  route.name === item.name
                    ? 'bg-[#FEBC2C]/15 font-semibold text-zinc-900'
                    : 'font-medium text-zinc-700 hover:bg-stone-50'
                "
                @mouseenter="prefetchRouteByName(item.name)"
                @focus="prefetchRouteByName(item.name)"
                @click="navigateTo(item.name)"
              >
                <span class="inline-flex items-center gap-2">
                  <EduIcon
                    :name="item.icon"
                    class="text-[17px]"
                    :class="route.name === item.name ? 'text-[#D99600]' : 'text-stone-400'"
                  />
                  <span>{{ item.label }}</span>
                </span>
                <EduIcon
                  v-if="route.name === item.name"
                  name="check"
                  class="text-[16px] text-[#D99600]"
                />
              </button>
            </div>
          </div>

          <button
            type="button"
            class="cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 transition-colors lg:px-3.5"
            :class="
              route.meta?.pillar === 'evacuation'
                ? 'bg-[#FEBC2C]/15 font-semibold text-zinc-900'
                : 'hover:bg-stone-100 hover:text-zinc-900'
            "
            @mouseenter="prefetchRouteByName('evacuation')"
            @focus="prefetchRouteByName('evacuation')"
            @click="navigateTo('evacuation')"
          >
            Evakuasi
          </button>
        </nav>

        <!-- Right: Install PWA + Info 112 + CTA Lapor / Darurat (#FFF500) + Mobile Toggle -->
        <div class="flex shrink-0 items-center gap-1.5">
          <button
            v-if="(canInstall || isIosSafari) && !isStandalone"
            type="button"
            class="hidden cursor-pointer items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-stone-50 lg:inline-flex"
            @click="promptInstall"
          >
            <EduIcon name="install_mobile" class="text-[16px] text-[#D99600]" />
            <span>Pasang</span>
          </button>

          <button
            type="button"
            title="Kontak Darurat 112 & Info Sumber Data"
            aria-label="Buka Kontak Darurat 112 dan Info Sumber Data"
            class="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 transition hover:bg-stone-50 sm:px-3"
            @click="store.openAboutModal()"
          >
            <EduIcon name="call" class="text-[15px] text-rose-600" />
            <span class="font-mono font-bold tabular-nums">112</span>
          </button>

          <button
            type="button"
            class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#FFF500] px-3.5 text-xs font-bold text-zinc-900 shadow-xs transition hover:brightness-95 sm:px-4"
            @mouseenter="prefetchRouteByName('evacuation')"
            @focus="prefetchRouteByName('evacuation')"
            @click="navigateTo('evacuation')"
          >
            <EduIcon name="emergency_share" class="text-[16px]" />
            <span class="hidden sm:inline">Lapor / Darurat</span>
            <span class="sm:hidden">Darurat</span>
          </button>

          <!-- Mobile Menu Toggle -->
          <button
            type="button"
            class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-stone-200 bg-white text-zinc-800 transition hover:bg-stone-50 md:hidden"
            aria-label="Buka menu navigasi"
            :aria-expanded="mobileMenuOpen"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <EduIcon :name="mobileMenuOpen ? 'close' : 'menu'" class="text-[20px]" />
          </button>
        </div>
      </header>

      <!-- Banner Informasi Terkini menyatu tanpa jarak tepat di bawah header navbar (/informasi) -->
      <StatusTickerBar
        v-if="route.name === 'information'"
        class="rounded-b-[19px] border-t border-b-0 border-[#E7D8C9]/80 bg-[#F7EFE6]/95 sm:rounded-b-[23px]"
      />
    </div>

    <!-- Backdrop penutup Mobile Drawer -->
    <div
      v-if="mobileMenuOpen"
      class="pointer-events-auto fixed inset-0 z-[55] bg-slate-900/20 backdrop-blur-[1px] md:hidden"
      @click="mobileMenuOpen = false"
    />

    <!-- Mobile Slide-Down Drawer (wajib pointer-events-auto karena parent wrapper pointer-events-none) -->
    <div
      v-if="mobileMenuOpen"
      class="pointer-events-auto fixed inset-x-3 top-[72px] z-[60] space-y-2.5 rounded-3xl border border-zinc-100 bg-white/95 p-3.5 text-[13px] shadow-xl backdrop-blur-md md:hidden"
    >
      <button
        type="button"
        class="flex min-h-[42px] w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-2 font-semibold transition"
        :class="
          route.name === 'information'
            ? 'bg-[#FEBC2C]/20 text-zinc-900'
            : 'bg-stone-50 text-zinc-700'
        "
        @mouseenter="prefetchRouteByName('information')"
        @focus="prefetchRouteByName('information')"
        @click="navigateTo('information')"
      >
        <EduIcon name="map" class="text-[18px] text-[#D99600]" />
        <span>Peta &amp; Pantauan</span>
      </button>

      <div class="border-t border-zinc-100 pt-2 space-y-1">
        <div class="px-2 text-[11px] font-bold tracking-wider text-stone-400 uppercase">
          Edukasi
        </div>
        <button
          v-for="item in EDUCATION_MENUS"
          :key="'m-' + item.name"
          type="button"
          class="flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left transition"
          :class="
            route.name === item.name
              ? 'bg-[#FEBC2C]/20 font-semibold text-zinc-900'
              : 'font-medium text-zinc-800 hover:bg-stone-50'
          "
          @click="navigateTo(item.name)"
        >
          <span class="inline-flex items-center gap-2">
            <EduIcon :name="item.icon" class="text-[18px] text-[#D99600]" />
            <span>{{ item.label }}</span>
          </span>
          <EduIcon
            :name="route.name === item.name ? 'check' : 'chevron_right'"
            class="text-[18px]"
            :class="route.name === item.name ? 'text-[#D99600]' : 'text-stone-400'"
          />
        </button>
      </div>

      <div class="border-t border-zinc-100 pt-2">
        <button
          type="button"
          class="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FFF500] px-4 py-2 text-xs font-bold text-zinc-900 transition hover:brightness-95"
          @mouseenter="prefetchRouteByName('evacuation')"
          @focus="prefetchRouteByName('evacuation')"
          @click="navigateTo('evacuation')"
        >
          <EduIcon name="emergency_share" class="text-[18px]" />
          <span>Lapor / Evakuasi Darurat</span>
        </button>
      </div>
    </div>
  </div>

  <!-- Mobile Bottom Navigation (< 768px) with iOS Safe-Area Inset -->
  <nav
    v-if="!isLandingPage"
    aria-label="Navigasi bawah mobile"
    class="fixed inset-x-0 bottom-0 z-40 grid min-h-[56px] grid-cols-3 border-t border-zinc-100 bg-white/95 pb-[env(safe-area-inset-bottom)] text-[11.5px] font-semibold text-stone-500 backdrop-blur-md md:hidden"
  >
    <button
      type="button"
      class="flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 transition-colors"
      :class="route.name === 'information' ? 'text-zinc-900' : 'text-stone-500 hover:text-zinc-900'"
      @click="navigateTo('information')"
    >
      <EduIcon
        name="map"
        :filled="route.name === 'information'"
        class="text-[20px]"
        :class="route.name === 'information' ? 'text-[#D99600]' : ''"
      />
      <span>Peta</span>
    </button>
    <button
      type="button"
      class="flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 transition-colors"
      :class="
        route.meta?.pillar === 'education' ? 'text-zinc-900' : 'text-stone-500 hover:text-zinc-900'
      "
      @click="navigateTo('education-simulation')"
    >
      <EduIcon
        name="school"
        :filled="route.meta?.pillar === 'education'"
        class="text-[20px]"
        :class="route.meta?.pillar === 'education' ? 'text-[#D99600]' : ''"
      />
      <span>Edukasi</span>
    </button>
    <button
      type="button"
      class="flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 transition-colors"
      :class="
        route.meta?.pillar === 'evacuation' ? 'text-zinc-900' : 'text-stone-500 hover:text-zinc-900'
      "
      @click="navigateTo('evacuation')"
    >
      <EduIcon
        name="directions_run"
        :filled="route.meta?.pillar === 'evacuation'"
        class="text-[20px]"
        :class="route.meta?.pillar === 'evacuation' ? 'text-[#D99600]' : ''"
      />
      <span>Evakuasi</span>
    </button>
  </nav>
</template>
