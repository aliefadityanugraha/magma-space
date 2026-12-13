import { createRouter, createWebHistory } from 'vue-router'
import informationRoutes from '@/features/information/routes'
import educationRoutes from '@/features/education/routes'
import evacuationRoutes from '@/features/evacuation/routes'

const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/LandingView.vue'),
    meta: {
      title: 'Beranda — Sistem Informasi & Edukasi Kebencanaan Geologi',
      pillar: 'home',
      fullWidth: false,
    },
  },
  ...informationRoutes,
  ...educationRoutes,
  ...evacuationRoutes,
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

router.afterEach((to) => {
  const baseTitle = 'MAGMA SPACE'
  document.title = to.meta?.title ? `${to.meta.title} — ${baseTitle}` : baseTitle
})

router.onError((error) => {
  console.error('[Router Error]', error)
})

export default router
