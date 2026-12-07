# NEU – Beta über Cloudflare, Repo kann privat werden

- **Status:** vorgeschlagen
- **Datum:** 2026-12-07
- **Betrifft:** `.github/workflows/beta-veroeffentlichen.yml` (neu), `.github/workflows/ci.yml`,
  gelöscht: `.github/workflows/deploy-pages.yml`, `.github/workflows/pr-preview.yml`,
  `frontend/public/CNAME`; `frontend/src/lib/usage/count.ts`, `docs/entwicklung.md`,
  `docs/setup/ci-und-agenten.md`, `docs/setup/repo-privat-cloudflare.md` (neu)
- **Ersetzt teilweise:** 0002 und 0007 (Vorschau über `gh-pages`), 0042 (`/preview` auf Zuruf),
  0112 (Beta über GitHub Pages), 0120 (Link „Beta“), 0121 (doc.conocto.app über GitHub Pages)
- **Bleibt:** Release über Tag `v…` (0112), Datenumzug über `uebernahme.html` (0121), zwei
  Ausgaben mit `VITE_NUR_LV=1` (0129)

## Worum geht's

- Nico (07.12.2026): Das Repo soll privat werden. Die Vision (Kern, Prüfweg, Entscheidungen)
  ist sonst für jeden lesbar.
- Nico nutzt ein kostenloses GitHub-Konto. Dort gibt es für private Repos **kein GitHub Pages**
  und keine Regeln für `main` (Rulesets). Die Beta auf doc.conocto.app fiele sonst aus.
- Für private Repos gibt es im Monat Rechenzeit für Workflows im Wert von 12 US-Dollar
  (etwa 2.000 Minuten auf dem Standard-Rechner). Öffentliche Repos zahlen nichts.

## Entscheidung

- **Beta aus Cloudflare Pages:** zweites Cloudflare-Projekt `conocto-beta`.
  - Baut nur den Branch `beta`, mit `VITE_NUR_LV=1`. Eigene Adresse: doc.conocto.app.
  - Gleiche Adresse wie heute ⇒ gleicher Browser-Speicher. Notizen der Tester bleiben.
  - `uebernahme.html` liegt im selben Build und bleibt unter doc.conocto.app erreichbar.
- **Release bleibt ein Tag `v…`:** neuer Workflow `beta-veroeffentlichen.yml` setzt bei jedem
  Tag den Branch `beta` auf genau diesen Stand. Cloudflare baut ihn dann. Von Hand startbar,
  auch für einen älteren Tag (zurück auf eine frühere Beta). Geschrieben wird mit dem
  vorhandenen Bot-Schlüssel: das Workflow-Token darf keine geänderten Workflow-Dateien pushen.
- **Branch `beta` nur durch diesen Workflow.** Nie von Hand committen.
- **Vorschau je Branch statt `/preview`:** das vorhandene Cloudflare-Projekt (Arbeitsversion)
  baut jeden Push auf jeden Branch selbst. Adresse `https://<branch>.conocto.pages.dev/`
  (Branch-Name klein, `/` wird `-`). Geschützt über „Enable access policy“ (Zero Trust).
  Die feste Adresse `conocto.pages.dev` deckt das nicht ab; sie kommt in die Zero-Trust-Regel
  von dev.conocto.app.
  `pr-preview.yml` und `deploy-pages.yml` entfallen, ebenso der Branch `gh-pages` als Quelle.
- **CI spart Minuten:** Lint, Format, Typecheck, Vitest, Build laufen weiter bei jedem PR-Push.
  Die Browser-Tests (Playwright, zwei Läufe) nur noch, wenn der PR „bereit“ ist oder das Label
  `e2e` trägt. Auf `main` und in Entwürfen nicht. Ein neuer Push bricht den alten Lauf desselben
  PRs ab.
- **Merge-Regel ohne Rulesets:** GitHub verhindert einen Merge bei roter CI nicht mehr. Gemergt
  wird nur bei grüner CI. Der Bot (`entscheidungen.yml`) schreibt weiter mit seinem Schlüssel.
- **Nutzungszählung** zählt nie auf `*.pages.dev`. Das ersetzt die Sperre für `/pr-preview/`.
- `frontend/public/CNAME` entfällt: die Domain trägt Cloudflare, nicht mehr eine Datei.

## Verworfen

- **Beta per Workflow zu Cloudflare hochladen (Direct Upload):** braucht einen
  Cloudflare-Schlüssel als Secret und kostet bei jedem Release GitHub-Minuten. Der Branch
  `beta` reicht, Cloudflare baut auf eigene Kosten.
- **Ein Cloudflare-Projekt mit Produktions-Branch `beta`:** Arbeitsversion und Beta brauchen
  verschiedene Schalter (`VITE_NUR_LV`) und verschiedene Adressen. Eine Produktion je Projekt.
- **Beta-Branch von Hand pflegen:** jedes Release bräuchte einen eigenen PR (Grund schon in 0112).
- **Öffentliche Vorschau je Branch im Beta-Projekt:** verdoppelt die Cloudflare-Builds (500 im
  Monat, einer zur Zeit). Bleibt aus; lässt sich mit einem Schalter in Cloudflare einschalten.
  Die öffentliche Ausgabe prüfen die Browser-Tests `*.oeffentlich.spec.ts`.
- **GitHub Pro (4 US-Dollar im Monat):** Pages bliebe privat möglich. Nico will beim
  kostenlosen Konto bleiben.
- **Repo öffentlich lassen:** die Vision bliebe lesbar.

## Was der Owner tun muss

- Einmalig, Schritt für Schritt in `docs/setup/repo-privat-cloudflare.md`: Projekt
  `conocto-beta` anlegen, Release auslösen, Adresse doc.conocto.app umziehen, erst dann das
  Repo privat stellen, dann GitHub Pages aus.
- Ohne diese Schritte bleibt doc.conocto.app beim letzten GitHub-Pages-Stand stehen. Neue
  Releases kommen dort nicht mehr an.
