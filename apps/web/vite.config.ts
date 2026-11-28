import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * PWA strategy (offline-first for low-connectivity Bangladesh):
 *  - The whole app shell (JS/CSS/fonts/icons) is precached, so the app opens
 *    with zero network after the first visit.
 *  - Course content is NOT cached by the service worker; it lives in IndexedDB
 *    bundles that the learner downloads explicitly (predictable data use).
 *  - Supabase API/auth/functions are network-only: never serve stale auth or
 *    graded results from a cache.
 *  - registerType 'prompt': a new version is announced in-app instead of
 *    silently swapping code under a learner mid-quiz.
 */
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.png', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'DIBASALA — সবার জন্য শেখা',
        short_name: 'DIBASALA',
        description: 'NCTB পাঠ্যক্রম অনুযায়ী অফলাইনেও চলা শেখার অ্যাপ — SSC পাঠ, কুইজ, স্মার্ট রিভিশন ও AI টিউটর।',
        lang: 'bn',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f5f7fb',
        theme_color: '#6c54dd',
        categories: ['education'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,ico,webmanifest}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          { urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co'), handler: 'NetworkOnly' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    target: 'es2019',
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
} as Parameters<typeof defineConfig>[0])
