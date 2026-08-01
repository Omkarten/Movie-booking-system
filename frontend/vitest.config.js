import { defineConfig } from 'vitest/config';

/**
 * Test config for the integration suite in `src/services/api.integration.test.js`.
 *
 * Kept separate from vite.config.js so the React/Tailwind plugins are not loaded
 * for a suite that never renders a component.
 *
 * jsdom, not node, for two reasons:
 *   - the adapter's booking journal uses `window.localStorage`;
 *   - axios and socket.io-client pick their BROWSER transports (XHR / WebSocket)
 *     when those globals exist, which is what the real app exercises.
 *
 * `environmentOptions.jsdom.url` matters: jsdom enforces CORS on XHR, and the
 * backend's CORS_ORIGIN is http://localhost:5173 (see backend/.env). Any other
 * document origin makes every request fail the preflight/response check.
 */
export default defineConfig({
  test: {
    environment: 'jsdom',
    environmentOptions: {
      jsdom: { url: 'http://localhost:5173' },
    },
    globals: true,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // The suite talks to one shared backend; parallel files would race for seats.
    fileParallelism: false,
    env: {
      // In vitest there is no Vite dev proxy, so the relative-mode base URL used
      // by `VITE_API_BASE_URL=""` cannot work. Point the adapter straight at the
      // Express origin (this is also its built-in default).
      VITE_API_BASE_URL: 'http://localhost:4000',
    },
  },
});
