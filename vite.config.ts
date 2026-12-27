import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/obra-app/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'ObraApp',
        short_name: 'ObraApp',
        description: 'Огледи и оферти за ремонти',
        lang: 'bg',
        display: 'standalone',
        background_color: '#f3f5f7',
        theme_color: '#2c3e50',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // PDF модулът с шрифтовете е голям, но трябва да работи и без интернет.
      workbox: { maximumFileSizeToCacheInBytes: 6_000_000 },
    }),
  ],
})
