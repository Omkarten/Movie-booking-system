import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Where the Express backend listens. 4000 is its default (3000 is this dev
// server), and the backend's default CORS_ORIGIN is http://localhost:3000 —
// hence the fixed port below.
const BACKEND_ORIGIN = 'http://localhost:4000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Must stay 3000: the backend only allows CORS from this origin by default.
    port: 3000,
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
