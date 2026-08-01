import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Where the Express backend listens. 4000 is its default.
const BACKEND_ORIGIN = 'http://localhost:4000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // 5173 (Vite's default), not 3000 — on this machine 3000 is taken by a
    // Grafana container. The backend's CORS_ORIGIN default matches this port;
    // change both together if you move it.
    port: 5173,
    strictPort: true,
    proxy: {
      // Only used when VITE_API_BASE_URL is set to "" (relative mode). With the
      // default absolute base URL the browser talks to :4000 directly and CORS
      // handles it; the proxy is the escape hatch for locked-down setups.
      '/api': {
        target: BACKEND_ORIGIN,
        changeOrigin: true,
      },
      // ws: true is required — Socket.IO upgrades to a websocket after the
      // initial polling handshake, and a non-ws proxy would drop the upgrade.
      '/socket.io': {
        target: BACKEND_ORIGIN,
        changeOrigin: true,
        ws: true,
      },
    },
  },
})
