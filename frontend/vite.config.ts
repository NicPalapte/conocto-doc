/// <reference types="vitest/config" />
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { thirdPartyLicenses } from './build/thirdPartyLicenses.ts';

// Versionsnummer aus der package.json — eine Quelle. Stünde sie zusätzlich im
// Code, wäre die Anzeige irgendwann eine andere als die des Pakets.
const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string };

// Die gepflegten Tabellen liegen einmal, unter docs/domain/reference/ — die App
// liest sie dort zur Build-Zeit (Rohtext, kein Fetch). Eine Kopie im Frontend
// gibt es nicht mehr: sie lief zweimal still auseinander.
const REFERENCE = fileURLToPath(new URL('../docs/domain/reference', import.meta.url));

// Der neutrale Kern liegt neben der App (packages/core, Entscheidung 0054). Die
// App liest ihn als Quelltext — kein eigener Build, kein eigenes `npm ci`.
const CORE = fileURLToPath(new URL('../packages/core', import.meta.url));

/**
 * Der Viewer liegt unter `doc/` und zusätzlich in der Wurzel (Entscheidung
 * neu-oeffentlich-nur-lv), in jedem Build – Arbeitsversion, PR-Vorschau, Release. Die Seite
 * verweist nur auf absolute Pfade (`<base>assets/…`), passt also unverändert an beide
 * Stellen. Der Dev-Server leitet die Wurzel auf `doc/` um, damit `/?demo=…` lokal geht.
 */
function viewerInRoot(): Plugin {
  return {
    name: 'conocto-viewer-in-root',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (url !== '/' && !url.startsWith('/?')) return next();
        res.statusCode = 302;
        res.setHeader('Location', `/doc/${url.slice(1)}`);
        res.end();
      });
    },
    writeBundle(options) {
      const dir = options.dir;
      if (dir === undefined) return;
      copyFileSync(join(dir, 'doc', 'index.html'), join(dir, 'index.html'));
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  resolve: { alias: { '@reference': REFERENCE, '@core': `${CORE}/src/index.ts` } },
  plugins: [
    react(),
    thirdPartyLicenses(fileURLToPath(new URL('.', import.meta.url))),
    viewerInRoot(),
  ],
  // Der Viewer unter doc/ (doc/index.html), in der Wurzel als Kopie (viewerInRoot).
  // uebernahme.html nimmt beim Umzug auf doc.conocto.app die Daten der alten Adresse an
  // (Entscheidung 0121).
  build: {
    rolldownOptions: {
      input: {
        doc: fileURLToPath(new URL('./doc/index.html', import.meta.url)),
        uebernahme: fileURLToPath(new URL('./uebernahme.html', import.meta.url)),
      },
    },
  },
  // Bau-Stand für „Fehler melden" (WP-P): in GitHub Actions steht der Commit
  // in GITHUB_SHA, lokal gibt es keinen — dann „dev". Bewusst kein Aufruf von
  // `git`: der Build darf nicht daran scheitern, dass es kein Repo gibt.
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_ID__: JSON.stringify((process.env.GITHUB_SHA ?? 'dev').slice(0, 7)),
    // Bau-Tag, damit der Stand auch ohne GitHub etwas aussagt. Nur das Datum:
    // eine Uhrzeit wäre ohne Zeitzone irreführend und hilft niemandem weiter.
    __BUILD_TIME__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  server: {
    // Bind to all interfaces: Docker port-mapping (see .devcontainer/docker-compose.yml)
    // can't reach a listener bound to 127.0.0.1-only inside the container.
    host: true,
    // Der Dev-Server liefert sonst nichts außerhalb von frontend/ aus.
    fs: { allow: ['.', REFERENCE, CORE] },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}', '../packages/core/tests/**/*.test.ts'],
  },
});
