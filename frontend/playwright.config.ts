import { defineConfig, devices } from '@playwright/test';

// Browser-Tests auf Tablet-Breite mit Touch, hell und dunkel (Entscheidung 0127).
// Getestet wird der gebaute Stand über `vite preview`: näher an dem, was ausgeliefert wird.
// Mit `VITE_NUR_LV=1` läuft die öffentliche Ausgabe (Entscheidung neu-oeffentlich-nur-lv): nur
// `*.oeffentlich.spec.ts`, auf eigenem Port, damit nie ein Server der anderen Ausgabe antwortet.
const NUR_LV = process.env.VITE_NUR_LV === '1';
const PORT = NUR_LV ? 4174 : 4173;
const OEFFENTLICH = '**/*.oeffentlich.spec.ts';

const tablet = {
  ...devices['Desktop Chrome'],
  viewport: { width: 1024, height: 768 },
  hasTouch: true,
  isMobile: false,
};

export default defineConfig({
  testDir: './e2e',
  ...(NUR_LV ? { testMatch: OEFFENTLICH } : { testIgnore: OEFFENTLICH }),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'tablet-hell', use: { ...tablet, colorScheme: 'light' } },
    { name: 'tablet-dunkel', use: { ...tablet, colorScheme: 'dark' } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/doc/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
