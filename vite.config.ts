import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  define: { __VERSION__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // El registro se hace en entrada-app.tsx: la página del QR de los pacientes no instala la copia sin conexión
      injectRegister: false,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Consultorio Dental',
        short_name: 'Dental',
        description: 'Turnos por llegada, citas e historial clínico',
        theme_color: '#0d9488',
        background_color: '#f8fafc',
        display: 'standalone',
        start_url: '/',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
    }),
  ],
})
