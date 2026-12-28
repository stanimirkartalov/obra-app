import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Ограничава скриптовете и адресите, до които страницата може да стигне, защото API ключът е в браузъра.
const csp = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "connect-src 'self' https://api.openai.com",
  "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ')

export default defineConfig({
  base: '/obra-app/',
  // Час на публикуването, за да се вижда коя версия е на телефона.
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
  plugins: [
    react(),
    {
      name: 'csp',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
      ],
    },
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
