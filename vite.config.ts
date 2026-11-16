import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// base './' makes every asset path relative, so the built app works from any folder
// (GitHub Pages serves it from /<repo-name>/, Cloudflare Pages from the root).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      // A new version downloads in the background and takes over on the next open.
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'StudentDash',
        short_name: 'StudentDash',
        description: 'לוח הסטודנט האישי: שיעורים, מטלות ומבחנים',
        lang: 'he',
        dir: 'rtl',
        display: 'standalone',
        background_color: '#0d0e11',
        theme_color: '#0d0e11',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the whole app (code, styles, fonts, icons) so it opens with no network.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
})
