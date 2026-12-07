# Entwicklung

Technischer Überblick für alle, die am Code arbeiten: Aufbau, Abläufe im Repo, Regeln.
Die Beschreibung für Besucher steht im [`README.md`](../README.md). Die verbindlichen
Regeln für den Coding-Agenten stehen in [`.claude/CLAUDE.md`](../.claude/CLAUDE.md).

## Befehle

```bash
cd frontend
npm install
npm run dev        # App lokal starten
npm test           # Unit-Tests (Vitest)
npm run typecheck  # TypeScript prüfen
npm run build      # statisches Bundle bauen
npm run e2e        # Browser-Tests (Playwright), Tablet-Breite hell und dunkel
```

Vor dem ersten `npm run e2e` einmal den Browser laden: `npx playwright install chromium` (unter Linux `npx playwright install --with-deps chromium`, sonst fehlen Systembibliotheken).
Der Befehl baut die App und startet sie selbst; die Tests liegen unter `frontend/e2e/`.

## Datenschutz im Code

- Die Datei wird per `File.arrayBuffer()` im Browser gelesen; nichts geht an einen Server.
- Nur die zuletzt geöffnete Datei samt Markierungen und Kommentaren bleibt in diesem
  Browser (IndexedDB), löschbar auf der Startseite
  ([0046](decisions/0046-letzte-datei-im-browser.md),
  [0047](decisions/0047-kommentare-und-markierungen.md)).
- Anonyme Nutzungszählung (sobald eingeschaltet) ohne Cookies und ohne Inhalte aus der
  Datei ([0056](decisions/0056-anonyme-nutzungszaehlung.md)).
- Demo-LVs: [0014](decisions/0014-demo-lv-mit-preisen.md). Graph als Hauptscreen:
  [0034](decisions/0034-graph-als-hauptscreen.md).

## Datenmodell

Die LV-Struktur (Los → Abschnitt → Position, Abschnitt selbst-verschachtelbar) ist
quellen-agnostisch beschrieben: GAEB ist die einzige Quelle im MVP, aber nichts am
Modell ist GAEB-spezifisch. Details: [`docs/architecture/data-model.md`](architecture/data-model.md).

---

## Systemarchitektur

### Stack

| Schicht      | Technologie                                                         |
| ------------ | ------------------------------------------------------------------- |
| App          | Vite · React · TypeScript · Tailwind (`frontend/`)                  |
| GAEB-Parsing | eigener TS-Parser, gekapselt hinter `GaebParser`                    |
| Persistenz   | keine für Fachdaten; nur letzte Datei + Notizen in IndexedDB (0046) |
| Testing      | Vitest                                                              |
| Linting      | ESLint + Prettier                                                   |

Es gibt kein Backend, keine Datenbank, keinen Login. Eine geladene Datei wird per
`File.arrayBuffer()` im Browser gelesen, geparst, klassifiziert und in React-State
gehalten — nichts wird an einen Server geschickt oder in `localStorage` abgelegt.
Ein Reload verwirft den Stand. Nur die zuletzt geöffnete Datei bleibt in diesem Browser
(IndexedDB) und lässt sich auf der Startseite wieder öffnen oder löschen
([Entscheidung 0046](decisions/0046-letzte-datei-im-browser.md)). Dazu gehören die
eigenen Markierungen und Kommentare je Position
([Entscheidung 0047](decisions/0047-kommentare-und-markierungen.md)).

### Client-seitige Pipeline

```
Datei (Drag&Drop/Input)
    │  File.arrayBuffer()
    ▼
GaebParser          ← einzige Stelle mit GAEB-XML-Kenntnis
    │  → LVDraft (quellen-agnostisch, ohne GAEB-Begriffe)
    ▼
classify(draft)      ← Klassifizierung Kurz-/Langtext, befüllt Position.attributes
    ▼
buildTree(draft)      ← rekursiver LVNode-Baum für Tree, Graph und Tabelle
    ▼
React State (Session-only, kein localStorage für Fachdaten)
```

`matchPos` ist die einzige Quelle für Filter-/Suchlogik. Tree und Bubble-Graph
konsumieren denselben rekursiven `LVNode`-Baum.

### Projektstruktur

```
bubble/
├── .devcontainer/
│   ├── devcontainer.json
│   └── docker-compose.yml
├── packages/core/                # Kern: Datenmodell, GaebParser, Positions-Hashes (0054)
│   ├── src/
│   └── tests/
│       └── fixtures/             # echte GAEB DA XML-Testdateien
├── frontend/                     # Viewer (Conocto), liest den Kern über @core
│   ├── src/
│   │   ├── lib/
│   │   │   ├── classify/         # RuleBasedClassifier (TS-Port aus WP-2)
│   │   │   └── tree/             # buildTree – LVDraft → LVNode
│   │   ├── components/
│   │   ├── state/
│   │   └── types/
│   └── tests/
├── tests/
│   └── fixtures/                 # GAEB DA XML-Testdateien (Quelle, siehe oben)
├── CHANGELOG.md                  # Was sich je Version geändert hat
├── changes/                      # Bausteine je PR, daraus macht der Bot Version + Changelog
├── docs/
│   ├── scope.md                  # Feature-Specs und Out-of-Scope-Liste
│   ├── implementation-plan.md    # Arbeitspakete (Release 2: WP-H…P)
│   ├── architecture/
│   ├── decisions/                # Warum das Projekt so gebaut ist (eine Datei je Entscheidung)
│   └── setup/                    # Einmalige Handgriffe für den Repo-Owner
├── .github/workflows/
│   ├── ci.yml                    # Lint, Format, Typecheck, Test, Build; e2e bei PR „bereit“
│   ├── beta-veroeffentlichen.yml # Release v… → Branch beta → Cloudflare → doc.conocto.app
│   └── entscheidungen.yml        # nach Merge: Nummer, Version, Changelog (Bot)
├── .claude/
│   ├── CLAUDE.md                 # Coding-Agent-Instruktionen
│   ├── settings.json             # Claude Code Hook-Konfiguration
│   └── hooks/lint.sh             # ESLint + Prettier nach jedem Edit/Write
```

### GAEB-Parser-Pattern

GAEB DA XML (Versionen 2.0–3.3) ist ein offenes XML-Format. Statt einer Server-Library
wie `pyGAEB` gibt es einen eigenen, schlanken TS-Parser, der wie zuvor der
Python-Adapter vollständig gekapselt ist:

```
GaebParser (Interface)
    └── XmlGaebParser   ← packages/core/src/gaeb/parser.ts
```

GAEB-XML-Elemente (`<Award>`, `<BoQ>`, `<BoQBody>`, `<BoQCtgy>`, …) verlassen die
Adaptergrenze nie. Der Parser liefert ausschließlich `LVDraft`-Typen (eigene TS-Typen,
kein GAEB-Vokabular). Ein Format-/Versionswechsel erfordert nur Änderungen an dieser
einen Stelle.

---

## Scope

Frontend-only: GAEB laden → klassifizieren → prüfen → im Graphen und seinen Fenstern
verstehen. Kein Server, kein Login, keine Persistenz über die Session hinaus — außer der
zuletzt geöffneten Datei im Browser samt eigenen Markierungen und Kommentaren.

**Bewusst draußen:** mehrere Dateien gleichzeitig (Versionsvergleich, x83+x84
zusammenführen — perspektivisch gewollt), Aufgaben/Vergabe, Status ändern,
GAEB-Export, LLM-Klassifizierung, jede Server-Komponente.

Details → [docs/scope.md](scope.md) · Umsetzungsplan →
[docs/implementation-plan.md](implementation-plan.md) · Kursänderung →
[docs/decisions/0006-fokus-lv-verstehen.md](decisions/0006-fokus-lv-verstehen.md)

---

## Deployment und Vorschauen (Cloudflare Pages)

Die App ist ein statisches Bundle. Alles liefert Cloudflare Pages aus, GitHub baut nichts davon
(Entscheidung neu-beta-ueber-cloudflare). Eine Startseite gibt es nicht mehr: der Build legt den
Viewer in die Wurzel und unter `doc/`. `conocto.app` leitet auf doc.conocto.app weiter
(Cloudflare-Regel, [Anleitung](setup/conocto-app-weiterleitung.md)); `conocto.app/doc/` nimmt
dabei die gespeicherten Daten mit ([0121](decisions/0121-doc-eigene-adresse.md)).

Zwei Ausgaben aus demselben Code (Entscheidung `0129`): die Beta baut mit `VITE_NUR_LV=1` und
zeigt nur den LV-Viewer. Die Arbeitsversion und `npm run build` ohne Schalter zeigen alles. Den
Schalter liest nur `frontend/src/lib/edition.ts`.

| Was            | Wann                                | Wo                                                   |
| -------------- | ----------------------------------- | ---------------------------------------------------- |
| Stabile Beta   | Release (Tag `v…`)                  | `https://doc.conocto.app/`, nur LV-Viewer            |
| Arbeitsversion | Push auf `main`                     | `https://dev.conocto.app/`, per Zero Trust geschützt |
| Vorschau       | jeder Push auf einen anderen Branch | `https://<branch>.conocto.pages.dev/`, Zero Trust    |

- Cloudflare-Projekt der Arbeitsversion: baut `main` und jeden anderen Branch als Vorschau.
  Branch-Name klein, `/` wird `-`, lange Namen gekürzt; den genauen Link zeigt Cloudflare.
- Cloudflare-Projekt `conocto-beta`: baut nur den Branch `beta`, mit `VITE_NUR_LV=1`.
- [`beta-veroeffentlichen.yml`](../.github/workflows/beta-veroeffentlichen.yml) setzt bei jedem
  Tag `v…` den Branch `beta` auf diesen Stand. Von Hand mit einem älteren Tag: zurück auf eine
  frühere Beta. `beta` nie von Hand ändern.
- Einstellungen beider Projekte (nur im Dashboard): Root `frontend`, Build
  `npm ci && npm run build`, Ausgabe `dist`, `NODE_VERSION=22.18.0`.
  Einrichtung: [`docs/setup/repo-privat-cloudflare.md`](setup/repo-privat-cloudflare.md).
- Die öffentliche Ausgabe prüfen vor dem Merge die Browser-Tests `*.oeffentlich.spec.ts`
  (`VITE_NUR_LV=1 npm run e2e`).

Die Fachdaten-Regel gilt unverändert: Cloudflare liefert nur statische Dateien aus, die
GAEB-Datei verlässt den Browser nicht.

---

## Automatisches Code-Review

Die Claude-Sitzung, die den Pull Request öffnet, prüft ihn mit `/code-review --comment`
(Plugin code-review). Die Funde stehen als Kommentar an der betroffenen Codestelle; die
Sitzung behebt sie und antwortet auf jeden Fund. Höchstens 3 Runden je PR.

- Maßstab ist [`.claude/CLAUDE.md`](../.claude/CLAUDE.md)
- Es gibt keinen zweiten Reviewer in der CI.

Begründung: [`0124`](decisions/0124-review-aus-der-sitzung.md)

---

## Entwicklungsrichtlinien

Die vollständigen Vorgaben für den Coding-Agenten stehen in
[`.claude/CLAUDE.md`](../.claude/CLAUDE.md). Kurzübersicht:

- **Kein Server, keine DB** — Import, Klassifizierung, Baum-Aufbau, Suche/Filter laufen
  vollständig im Browser
- **Kein `localStorage` für Fachdaten** — Session-Zustand lebt nur in React-State
- **Strikte TS-Types** überall, kein `any` ohne Kommentar
- **Conventional Commits** — `feat|fix|refactor|test|chore|docs|perf(<scope>): <beschreibung>`
- **Linting** läuft automatisch via Claude Code Hook nach jedem Edit/Write
- **Einfache Sprache** in allen Texten für den Repo-Owner, kurz und stichpunktartig
- **Entscheidungen** werden in [`docs/decisions/`](decisions/README.md) festgehalten —
  eine Datei je Weichenstellung, Kriterien und Vorlage stehen im Index

Vollständiges PRD: [Notion](https://www.notion.so/35a380b03be5817ba3d4f7a83474320a)
