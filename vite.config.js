import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Baca env termasuk MAGMA_BEARER_TOKEN (tanpa prefix VITE_ agar tidak bocor ke bundle browser)
  const env = loadEnv(mode, process.cwd(), '')
  const magmaTarget = env.VITE_MAGMA_API_BASE || 'https://vsi.esdm.go.id/data'
  const evacTarget = env.VITE_EVAC_API_PROXY_TARGET || 'http://127.0.0.1:4000'
  const bearerToken = env.MAGMA_BEARER_TOKEN || ''

  return {
    plugins: [
      vue(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        // Registrasi SW ditunda secara manual setelah render awal & browser idle di usePwaOfflineSync.js
        injectRegister: false,
        // Matikan generasi Service Worker di mode dev agar server Vite tetap ringan
        devOptions: {
          enabled: false,
        },
        includeAssets: [
          'magma-space-logomark.ico',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
        ],
        manifest: {
          name: 'MAGMA SPACE — Sistem Informasi & Edukasi Kebencanaan',
          short_name: 'MAGMA SPACE',
          description:
            'Platform informasi kebencanaan geologi, simulasi 3D, glosarium, dan kesiapsiagaan warga berbasis MAGMA PVMBG.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#f8fafc',
          theme_color: '#0f172a',
          lang: 'id',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          // Precache HANYA app shell ringan; gambar besar & JSON di-cache bertahap via runtimeCaching
          globPatterns: ['**/*.{js,css,html,ico,woff2}'],
          globIgnores: ['**/images/**', '**/*.map'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          runtimeCaching: [
            {
              // 1. Google Fonts & Material Symbols (1 tahun)
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'geopulse-google-fonts-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // 2. Gambar lokal (logo, ikon, aset edukasi) di-cache bertahap saat diakses
              urlPattern: ({ sameOrigin, url }) =>
                sameOrigin && /\.(?:png|jpg|jpeg|webp|svg)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'geopulse-local-images-v1',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // 3. Data JSON lokal di-cache bertahap dengan StaleWhileRevalidate
              urlPattern: ({ sameOrigin, url }) =>
                sameOrigin && /\.json$/i.test(url.pathname) && !url.pathname.startsWith('/api/'),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'geopulse-local-json-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // 4. Gambar Laporan & Peta PVMBG (foto kawah, longsor, peta episenter gempa)
              urlPattern: /^https:\/\/(?:magma\.vsi\.esdm\.go\.id\/.*|vsi\.esdm\.go\.id\/data\/api\/files\/.*)/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'geopulse-pvmbg-media-v1',
                expiration: {
                  maxEntries: 150,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // 5. Endpoint API Data MAGMA (/api/** selain /api/v1/** evakuasi privat)
              urlPattern: ({ url }) =>
                (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/v1/')) ||
                (url.hostname === 'vsi.esdm.go.id' && url.pathname.includes('/api/')),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'geopulse-magma-api-v1',
                networkTimeoutSeconds: 5,
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    esbuild: {
      drop: ['debugger'],
    },
    build: {
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return
            if (id.includes('/three/') || id.includes('/gsap/')) {
              return 'vendor-3d'
            }
            if (id.includes('/firebase/') || id.includes('/@firebase/')) {
              return 'vendor-firebase'
            }
            if (id.includes('/leaflet/')) {
              return 'vendor-leaflet'
            }
            if (
              id.includes('/vue/') ||
              id.includes('/@vue/') ||
              id.includes('/vue-router/') ||
              id.includes('/pinia/')
            ) {
              return 'vendor-vue'
            }
          },
        },
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: {
        // Backend Evakuasi Fastify (API_SPEC.md): /api/v1/* & /health
        '/api/v1': {
          target: evacTarget,
          changeOrigin: true,
          secure: false,
        },
        '/api': {
          target: magmaTarget,
          changeOrigin: true,
          secure: true,
          configure(proxy) {
            proxy.on('proxyReq', (proxyReq, req) => {
              // Endpoint publik (/api/public/*) dan WMS tidak membutuhkan Bearer token
              const isPublic = req.url?.startsWith('/api/public')
              if (!isPublic && bearerToken) {
                proxyReq.setHeader('Authorization', `Bearer ${bearerToken}`)
              }
              proxyReq.setHeader('Accept', 'application/json')
            })
          },
        },
      },
    },
  }
})
