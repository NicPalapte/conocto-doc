# DOC-0129 – Öffentliche Seite nur als LV-Viewer

- **Status:** vorgeschlagen
- **Datum:** 2026-12-07
- **Betrifft:** `frontend/src/lib/edition.ts` (neu), `frontend/vite.config.ts`,
  `.github/workflows/deploy-pages.yml`, `.github/workflows/pr-preview.yml`,
  `.github/workflows/ci.yml`, `frontend/playwright.config.ts`, gelöscht: `frontend/index.html`,
  `frontend/src/landing/`
- **Ersetzt:** 0092 (Startseite auf conocto.app). **Ändert nur öffentlich:** 0072, 0095, 0097,
  0099, 0103, 0111, 0114, 0126, 0128 (alles mit PDF oder Prüfung aus Conocto:core)
- **Bleibt öffentlich:** 0110 (mehrere LVs)

## Worum geht's

- Nico (07.12.2026): doc.conocto.app soll wie ein schlanker LV-Viewer wirken. Keine Startseite,
  keine Funktionen für mehrere Dokumente, kein Hinweis auf Kern, Unterlagen-Analyse oder KI.
  Die Vision bleibt intern. Die App wird so öffentlich beworben.
- Weitere LVs laden und anzeigen bleibt auch öffentlich (Nico, 07.12., 10:34).
- Die Arbeitsversion dev.conocto.app behält alles.

## Entscheidung

- **Ein Schalter beim Bauen:** `VITE_NUR_LV=1` baut die öffentliche Ausgabe. Gesetzt nur im
  Release (`deploy-pages.yml`) und in der zweiten Preview unter `pr-preview/pr-<nr>/oeffentlich/`.
  Ohne Schalter (Arbeitsversion, CI-Build, `npm run dev`) zeigt die App alles.
- **Ein Modul liest ihn:** `frontend/src/lib/edition.ts` mit `nurLv()` und `paneHidden()`.
  Jeder Einstieg fragt dort nach. Keine Funktion wird gelöscht.
- **Öffentlich fehlt:**
  - PDF laden: Ablage, Logo-Menü, Ziehen auf die App. Der Menüpunkt heißt „LV hinzufügen…“ und
    nimmt nur GAEB. Eine Prüfung aus Conocto:core (`.json`) wird nicht angenommen.
  - Bereich „Dokument“: nicht im Menü „Ansicht“, öffnet sich nie, auch nicht aus einer gemerkten
    Anordnung.
  - Im Graphen PDF-Karten, Linien, Schalter „PDF-Verknüpfungen“ und die Matrix-Achsen
    Dokument/Dokumentart.
  - Auf der Positionskarte Dokumentstellen, Rechenansatz aus dem Plan und Notizen aus PDFs; in
    der Tabelle die Spalten Verknüpfungen, VA-Menge und Herkunft.
  - PDF-Treffer in der Suche, Regeln für PDFs in den Einstellungen.
  - In der Tour das Kapitel „Unterlagen verknüpfen“ und der Schritt „Im Plan messen“; die Frage
    nach Unterlagen am Ende entfällt.
  - Demo: nur das LV, ohne PDFs und ohne die Notizen dazu (die hängen an PDF-Stellen).
- **Gespeichertes bleibt:** PDF-Notizen, Verknüpfungen, Messungen und PDF-Regeln in der
  IndexedDB werden nicht gezeigt, aber beim Speichern unverändert mitgeschrieben. Kein neuer
  Leseweg (0117).
- **Keine Startseite mehr:** `frontend/index.html` und `src/landing/` sind gelöscht. Der Build
  legt den Viewer in die Wurzel und unter `doc/` (Plugin `viewerInRoot`). Damit zeigen
  dev.conocto.app und jede Preview direkt den Viewer; `deploy-pages.yml` kopiert nichts mehr.
- **conocto.app leitet weiter:** Cloudflare-Regel auf doc.conocto.app, außer `/doc/…` (dort
  zieht der Viewer die alten Daten um, 0121). Anleitung: `docs/setup/conocto-app-weiterleitung.md`.
  Bis die Regel steht, leitet der Viewer unter conocto.app selbst weiter (wie bisher unter
  `/doc/`).
- **Prüfen:** Vitest für Schalter an und aus; Playwright läuft in der CI zweimal, einmal mit
  Schalter (`*.oeffentlich.spec.ts`, eigener Port).

## Verworfen

- **Funktionen im öffentlichen Build löschen:** dev bräuchte einen zweiten Code-Stand; Rückweg
  teuer.
- **Zwei Repos oder ein Fork für die öffentliche Seite:** doppelte Pflege, Fingerabdrücke und
  Kern müssten gleich bleiben.
- **Schalter zur Laufzeit (Adresse, Einstellung):** wer ihn kennt, sähe alles. Beim Bauen bleibt
  der Code zwar im Bundle, die Oberfläche aber zu.
- **Startseite behalten, nur Texte kürzen:** Nico will gar keine Startseite.
