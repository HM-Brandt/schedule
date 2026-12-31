import { defineConfig, devices } from '@playwright/test'

// Puerto propio para no chocar con otros servidores Vite (5173).
const PUERTO = 5180
const BASE_URL = `http://localhost:${PUERTO}`
// Nada escucha en este puerto: lo que se escape de MSW no llega a ningún backend.
const SIN_BACKEND = 'http://127.0.0.1:1'

// https://playwright.dev/docs/test-configuration
export default defineConfig({
  testDir: './e2e',
  // En CI falla si quedó algún `test.only` olvidado.
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'html' : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: 'ancho-ipad.spec.ts',
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1180, height: 820 } },
      testMatch: 'ancho-ipad.spec.ts',
    },
  ],
  webServer: {
    // `--strictPort` hace que Vite falle si el puerto está ocupado en vez de elegir otro.
    command: `npm run dev -- --port ${PUERTO} --strictPort --base /`,
    url: BASE_URL,
    // Un servidor ya arrancado podría no tener las variables de abajo.
    reuseExistingServer: false,
    // Se suma a `process.env` y gana a los archivos `.env*`: la app usa los mocks de MSW y ni la
    // URL de la API ni el proxy apuntan a un backend real.
    env: {
      VITE_USE_MOCKS: 'true',
      VITE_API_URL: '',
      DEV_PROXY_PROD_URL: SIN_BACKEND,
      DEV_PROXY_LOCAL_URL: SIN_BACKEND,
    },
  },
})
