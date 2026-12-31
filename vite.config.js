import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

const base = process.env.BASE_PATH || '/';
const fake = !!process.env.VITE_FAKE; // mode test hors ligne
const demo = !!process.env.VITE_DEMO; // démo 100 % navigateur
const single = !!process.env.SINGLE; // un seul fichier .html
const r = (f) => new URL(f, import.meta.url).pathname;

export default defineConfig({
  base,
  build: { target: ['es2019', 'chrome79', 'safari13'] },
  resolve: demo ? { alias: { 'firebase/app': r('./demo/app.js'), 'firebase/auth': r('./demo/auth.js'), 'firebase/database': r('./demo/database.js') } } : fake ? { alias: { 'firebase/app': r('./test/fake/app.js'), 'firebase/auth': r('./test/fake/auth.js'), 'firebase/database': r('./test/fake/database.js') } } : {},
  plugins: [
    react(),
    single && viteSingleFile(),
    !fake && !demo && VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'dispatcher.', short_name: 'dispatcher.', lang: 'fr',
        description: 'Dispatch de courses pour groupes de chauffeurs taxi et VTC',
        theme_color: '#f1f3f5', background_color: '#f1f3f5', display: 'standalone', orientation: 'portrait',
        start_url: base, scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { navigateFallback: 'index.html', navigateFallbackDenylist: [/\/demo\//], globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'], runtimeCaching: [] }
    })
  ]
});
