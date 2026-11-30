import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    // `npm run dev:phone`: HTTPS with a self-signed certificate so a phone on the same Wi-Fi can use the camera.
    ...(mode === 'phone' ? [basicSsl()] : []),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'つたえる記録',
        short_name: 'つたえる記録',
        lang: 'ja',
        start_url: '.',
        display: 'standalone',
        background_color: '#f6f5f2',
        theme_color: '#1f6f5c',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      // Cache the app shell only. API responses (personal data) are never cached by the service worker.
      workbox: { globPatterns: ['**/*.{js,css,html,svg}'], runtimeCaching: [] },
    }),
  ],
  test: { include: ['src/**/*.test.ts', 'tests/**/*.test.ts'] },
}));
