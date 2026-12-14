import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/mudawama/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'مُداومة — متابع عاداتك',
        short_name: 'مُداومة',
        description: 'متابع عادات وعبادات يومي: الصلوات الخمس، الأذكار، ورد القرآن، وعاداتك الخاصة.',
        lang: 'ar',
        dir: 'rtl',
        start_url: '/mudawama/',
        scope: '/mudawama/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#08090b',
        theme_color: '#08090b',
        categories: ['productivity', 'lifestyle'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        navigateFallback: '/mudawama/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-webfonts', expiration: { maxEntries: 20, maxAgeSeconds: 31536000 } }
          },
          {
            // صفحات المصحف نفسها: بتتحفظ أول ما تفتح، وبيفضل يقراها أوفلاين
            urlPattern: /^https:\/\/github\.com\/bdsanxz\/quran-images-registry\/releases\/download\/qcf-v2-1\.0\.0\/.*\.webp$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mushaf-pages-v1',
              expiration: { maxEntries: 700 },
              cacheableResponse: { statuses: [0, 200] }
            }
          },
          {
            // صناديق الكلمات والآيات لكل صفحة
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/gh\/bdsanxz\/quran-images-registry@main\/editions\/qcf-v2\/boxes\/.*\.json$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mushaf-boxes-v1',
              expiration: { maxEntries: 700 },
              cacheableResponse: { statuses: [0, 200] }
            }
          }
        ]
      }
    })
  ]
});
