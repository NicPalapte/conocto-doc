# DOC-0127 – Browser-Tests mit Playwright

- **Status:** vorgeschlagen
- **Datum:** 2026-12-04
- **Betrifft:** `frontend/package.json` (neue Abhängigkeit `@playwright/test`, Skript `e2e`),
  `frontend/playwright.config.ts`, `frontend/e2e/`, `.github/workflows/ci.yml` (Job `e2e`)
- **Anlass:** Owner, 2026-12-04: „Ja bitte lege das für Doc einmal an, BIM brauchen wir
  erstmal nicht.“

## Worum geht's

- Bisher gab es nur Vitest-Tests in einem nachgebauten Browser (jsdom). Ob die App im echten
  Browser auf dem Tablet bedienbar ist, prüfte niemand automatisch.
- Nutzer sind Kalkulatoren, Bauleiter und Poliere, oft am Tablet mit dem Finger.

## Entscheidung

- **Playwright** (Werkzeug, das einen echten Browser fernsteuert) kommt als Entwickler-
  Abhängigkeit in `frontend/`. Tests liegen unter `frontend/e2e/*.spec.ts`, Start mit
  `npm run e2e`.
- **Maßstab ist das Tablet:** 1024 × 768, Touch an, je ein Lauf hell und dunkel. Nur Chromium.
- Getestet wird der gebaute Stand (`vite preview`), nicht der Entwicklungs-Server.
- **CI:** eigener Job `e2e`. Er blockiert nur bei rotem Test. Den Bericht gibt es nur bei
  Fehler als Artefakt, 7 Tage.
- Keine Bildvergleiche (`toHaveScreenshot`): sie wackeln mit Schriften und Betriebssystem.
  Screenshots nur bei Fehler.
- Erster Test: Demo öffnen, Position über die Suche antippen, ihre Karte erscheint.

## Verworfen

- **Cypress:** kein echtes Touch, langsamer in der CI, zweites Test-Werkzeug neben Vitest.
- **Nur das Playwright-Plugin der Claude-Sitzung, ohne Test im Repo:** prüft nur, wenn jemand
  daran denkt, und nicht in der CI.
- **Auch für conocto-bim:** Owner: „BIM brauchen wir erstmal nicht“.

## Folgen

- Die CI braucht etwa eine Minute länger (Browser laden, App bauen).
- Neue Abläufe bekommen künftig einen E2E-Test am Tablet. Test für „Vom Kern verworfen“ folgt,
  sobald doc #264 auf `main` ist.
