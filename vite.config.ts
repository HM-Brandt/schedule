/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { msw } from "msw/vite";
import { defineConfig, loadEnv, type ProxyOptions } from "vite";

export function createDevProxy(env: {
  DEV_PROXY_PROD_URL?: string;
  DEV_PROXY_LOCAL_URL?: string;
}) {
  const proxy: Record<string, ProxyOptions> = {};
  if (env.DEV_PROXY_PROD_URL) {
    proxy["/v1"] = { target: env.DEV_PROXY_PROD_URL, changeOrigin: true };
    proxy["/auth"] = { target: env.DEV_PROXY_PROD_URL, changeOrigin: true };
  }
  if (env.DEV_PROXY_LOCAL_URL) {
    proxy["/v2"] = { target: env.DEV_PROXY_LOCAL_URL, changeOrigin: true };
  }
  return proxy;
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), msw()],
  server: { proxy: createDevProxy(loadEnv(mode, process.cwd(), "")) },
  base: "/jobs-schedule/",
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    // Solo los tests unitarios: sin esto Vitest también tomaría los `e2e/*.spec.ts` de Playwright.
    include: ["src/**/*.test.{ts,tsx}"],
    testTimeout: 15000,
  },
}));
