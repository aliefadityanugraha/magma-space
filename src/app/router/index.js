import { ref } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import informationRoutes from '@/features/information/routes'
import educationRoutes from '@/features/education/routes'
import evacuationRoutes from '@/features/evacuation/routes'

export const isRouteNavigating = ref(false)
const prefetchedRouteNames = new Set()

const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/LandingView.vue'),
    meta: {
      title: 'Beranda — Sistem Informasi, Simulasi 3D & Evakuasi Kebencanaan Geologi',
      description:
        'Pantau status 127+ gunung api aktif, gempa bumi, tsunami, gerakan tanah, simulasi bencana 3D, glosarium geologi, dan rute evakuasi tercepat berbasis data resmi PVMBG / MAGMA Indonesia.',
      keywords:
        'MAGMA SPACE, MAGMA Indonesia, PVMBG, gunung api aktif, peta KRB, simulasi bencana 3D, rute evakuasi',
      ogImage: '/images/main/bromo.jpg',
      pillar: 'home',
      fullWidth: false,
    },
  },
  ...informationRoutes,
  ...educationRoutes,
  ...evacuationRoutes,
  {
    path: '/tentang',
    name: 'about',
    component: () => import('@/features/about/views/AboutView.vue'),
    meta: {
      title: 'Tentang MAGMA SPACE | Peta Siaga',
      description:
        'Profil platform MAGMA SPACE (Peta Siaga), empat pilar fitur kebencanaan geologi berbasis data resmi MAGMA Indonesia PVMBG, prinsip transparansi data, dan tim pengembang.',
      keywords: 'tentang MAGMA SPACE, Peta Siaga, PVMBG, MAGMA Indonesia, tim pengembang',
      ogImage: '/images/main/bromo.jpg',
      pillar: 'about',
      fullWidth: false,
    },
  },
  {
    // Fallback aman agar URL tak dikenal tidak menyebabkan blank screen
    path: '/:pathMatch(.*)*',
    redirect: { name: 'home' },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior() {
    return { top: 0 }
  },
})

/**
 * Prefetch lazy-loaded chunk suatu route (saat hover/focus navbar atau idle)
 * agar perpindahan antar halaman langsung instan tanpa jeda unduh bundle.
 */
export function prefetchRouteByName(routeName) {
  if (!routeName || prefetchedRouteNames.has(routeName)) return
  prefetchedRouteNames.add(routeName)
  try {
    const resolved = router.resolve({ name: routeName })
    resolved.matched.forEach((record) => {
      const comp = record.components?.default
      if (typeof comp === 'function') {
        Promise.resolve(comp()).catch(() => {
          prefetchedRouteNames.delete(routeName)
        })
      }
    })
  } catch {
    prefetchedRouteNames.delete(routeName)
  }
}

const SITE_ORIGIN = 'https://magmaspace.my.id'
const DEFAULT_SEO_DESC =
  'MAGMA SPACE adalah platform pemantauan gunung api aktif, gempa bumi, tsunami, gerakan tanah, simulasi bencana 3D, dan rute evakuasi tercepat berbasis data resmi PVMBG / MAGMA Indonesia.'
const DEFAULT_SEO_KEYWORDS =
  'MAGMA SPACE, MAGMA Indonesia, PVMBG, gunung api aktif Indonesia, peta KRB, gempa bumi, tsunami, gerakan tanah, simulasi bencana 3D, rute evakuasi'

function upsertMeta(selector, attrs) {
  if (typeof document === 'undefined') return
  let el = document.head.querySelector(selector)
  if (!el) {
    el = document.createElement('meta')
    document.head.appendChild(el)
  }
  Object.entries(attrs).forEach(([k, v]) => {
    if (v) el.setAttribute(k, v)
  })
}

function upsertCanonical(href) {
  if (typeof document === 'undefined') return
  let link = document.head.querySelector('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

function applyRouteSeo(to) {
  const baseTitle = 'MAGMA SPACE'
  const fullTitle = to.meta?.title ? `${to.meta.title} — ${baseTitle}` : baseTitle
  const description = to.meta?.description || DEFAULT_SEO_DESC
  const keywords = to.meta?.keywords || DEFAULT_SEO_KEYWORDS
  const canonicalUrl = `${SITE_ORIGIN}${to.path === '/' ? '/' : to.path}`
  const rawImage = to.meta?.ogImage || '/images/main/bromo.jpg'
  const ogImage = rawImage.startsWith('http') ? rawImage : `${SITE_ORIGIN}${rawImage}`

  document.title = fullTitle
  upsertMeta('meta[name="description"]', { name: 'description', content: description })
  upsertMeta('meta[name="keywords"]', { name: 'keywords', content: keywords })
  upsertCanonical(canonicalUrl)

  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: fullTitle })
  upsertMeta('meta[property="og:description"]', {
    property: 'og:description',
    content: description,
  })
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl })
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: ogImage })

  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: fullTitle })
  upsertMeta('meta[name="twitter:description"]', {
    name: 'twitter:description',
    content: description,
  })
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: ogImage })
}

router.beforeEach(() => {
  isRouteNavigating.value = true
})

router.afterEach((to) => {
  isRouteNavigating.value = false
  applyRouteSeo(to)
})

router.onError((error) => {
  isRouteNavigating.value = false
  console.error('[Router Error]', error)
})

// Hangatkan chunk route utama saat browser idle agar klik pertama di navbar terasa instan
if (typeof window !== 'undefined') {
  const warmPrimaryRoutes = () => {
    if (navigator.onLine === false) return
    ;['home', 'information', 'evacuation'].forEach((name) => prefetchRouteByName(name))
  }
  window.setTimeout(() => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(warmPrimaryRoutes, { timeout: 3000 })
    } else {
      warmPrimaryRoutes()
    }
  }, 2500)
}

export default router
