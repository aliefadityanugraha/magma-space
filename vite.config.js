import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Baca env termasuk MAGMA_BEARER_TOKEN (tanpa prefix VITE_ agar tidak bocor ke bundle browser)
  const env = loadEnv(mode, process.cwd(), '')
  const magmaTarget = env.VITE_MAGMA_API_BASE || 'https://vsi.esdm.go.id/data'
  const bearerToken = env.MAGMA_BEARER_TOKEN || ''

  return {
    plugins: [vue(), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      host: '[IP_ADDRESS]',
      port: 5173,
      strictPort: true,
      proxy: {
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
