# Repo privat stellen, Beta über Cloudflare – einmalige Schritte

Ergebnis danach:

- **doc.conocto.app** (Beta) kommt aus Cloudflare, nicht mehr aus GitHub Pages.
- Das Repo `conocto-doc` ist privat. Die Vision ist nicht mehr öffentlich lesbar.
- Vorschau je Branch unter `https://<branch>.conocto.pages.dev/`, nur nach Anmeldung.

Hintergrund: Entscheidung neu-beta-ueber-cloudflare. Dauer: etwa 45 Minuten. In Schritt 4 ist
doc.conocto.app ein paar Minuten nicht erreichbar. Am besten abends.

**Reihenfolge einhalten.** Erst muss die Beta bei Cloudflare laufen, dann wird das Repo privat.
Andersherum ist doc.conocto.app weg, bis Cloudflare fertig ist: ein privates Repo darf im
kostenlosen GitHub-Konto kein GitHub Pages haben.

## Schritt 1 – PR mergen und Release auslösen

1. Den PR mit diesem Umbau mergen, warten bis der Bot-Commit „Nummer und Version“ auf `main` ist.
2. Release wie gewohnt: GitHub → **Releases** → **Draft a new release** → neuer Tag
   (z. B. `v0.72.0`, Version aus `frontend/package.json`), Ziel `main` → **Publish release**.
3. **Actions** → Lauf „Beta veröffentlichen“ muss grün sein. Danach gibt es den Branch `beta`.
   Der Lauf schreibt mit dem Bot-Schlüssel `BOT_SCHLUESSEL` (gibt es schon für „Nummer und
   Version“, sonst [bot-schluessel.md](bot-schluessel.md)).

Ohne diesen Schritt: Cloudflare findet in Schritt 2 keinen Branch `beta` und baut nichts.

## Schritt 2 – Cloudflare-Projekt für die Beta anlegen

1. Cloudflare → **Workers & Pages** → **Create** → Reiter **Pages** → **Connect to Git**.
2. Repo `NicPalapte/conocto-doc` wählen. Fehlt es in der Liste: **Configure GitHub App** und
   dem Cloudflare-Zugang das Repo freigeben.
3. Einstellungen:
   - Project name: `conocto-beta`
   - Production branch: **`beta`**
   - Framework preset: **None**
   - Build command: `npm ci && npm run build`
   - Build output directory: `dist`
   - Root directory: `frontend`
   - Environment variables (Production): `NODE_VERSION` = `22.18.0` und **`VITE_NUR_LV` = `1`**
4. **Save and Deploy**. Warten, bis der Build grün ist.
5. Projekt `conocto-beta` → **Settings** → **Builds** → **Branch control** → Preview branch:
   **None**. Sonst baut Cloudflare jeden Branch doppelt (Limit: 500 Builds im Monat).
6. Prüfen: `https://conocto-beta.pages.dev/` zeigt den LV-Viewer **ohne** PDF und „Dokument“.

Ohne `VITE_NUR_LV=1`: die Beta zeigt alles, auch PDF und Kern-Prüfung, also die Vision.
Ohne Schritt 5: doppelte Builds, Vorschauen warten länger.

## Schritt 3 – Vorschau je Branch absichern

Das vorhandene Cloudflare-Projekt der Arbeitsversion (dev.conocto.app) ersetzt den Kommentar
`/preview`. Es baut jeden Branch selbst.

1. Cloudflare → **Workers & Pages** → Projekt der Arbeitsversion → **Settings** → **General**
   → **Enable access policy**. Damit braucht jede Vorschau eine Anmeldung.
2. **Settings** → **Builds** → **Branch control** → Preview branch: **All non-Production
   branches** (meist schon so).
3. Die feste Adresse `conocto.pages.dev` schützt Schritt 1 nicht. Dort läuft die
   Arbeitsversion mit allem. Cloudflare → **Zero Trust** → **Access** → **Applications** →
   die Application von dev.conocto.app öffnen → bei den Adressen (**Public hostname**)
   `conocto.pages.dev` ergänzen → **Save**.
4. Prüfen: eine Adresse `https://<branch>.conocto.pages.dev/` öffnen. Erst kommt die
   Anmeldung, dann die App. Branch-Name klein, `/` wird `-`, lange Namen werden gekürzt.
   Den genauen Link zeigt Cloudflare unter **Deployments**, und GitHub am PR.

Ohne Schritt 3.1 oder 3.3: Vorschau bzw. Arbeitsversion sind für jeden mit dem Link offen,
mit allen Funktionen. Die Vision wäre trotz privatem Repo sichtbar.

## Schritt 4 – doc.conocto.app umziehen

1. Cloudflare → `conocto.app` → **DNS** → **Records**: den **CNAME `doc`** (Ziel
   `nicpalapte.github.io`) löschen. Ab hier ist doc.conocto.app kurz weg.
2. Cloudflare → **Workers & Pages** → `conocto-beta` → **Custom domains** → **Set up a custom
   domain** → `doc.conocto.app` → **Activate domain**. Cloudflare legt den DNS-Eintrag selbst an.
3. Nach ein paar Minuten: https://doc.conocto.app/ zeigt den LV-Viewer.
4. Zero Trust prüfen: Cloudflare → **Zero Trust** → **Access** → **Applications**. Der Schutz
   gilt für `dev.conocto.app` und `conocto.pages.dev`, nicht für `doc.conocto.app` oder
   `*.conocto.app`. Sonst müssten Tester sich anmelden.

Gleiche Adresse heißt gleicher Speicher im Browser: Projekt, Notizen und Regeln der Tester
bleiben. Ohne Schritt 4.1 lässt Cloudflare die Adresse nicht zu (Eintrag schon belegt).

## Schritt 5 – Repo privat stellen

Erst wenn Schritt 4 klappt.

1. GitHub → Repo → **Settings** → **General** → ganz unten **Danger Zone** → **Change
   visibility** → **Make private** → bestätigen.
2. Prüfen: Cloudflare baut weiter. Kleinen Push auf einen Branch oder im Projekt unter
   **Deployments** → **Retry deployment**. Schlägt das fehl: in GitHub → **Settings** →
   **GitHub Apps** → **Cloudflare Workers and Pages** → Zugriff auf `conocto-doc` erlauben.

Was sich damit ändert:

- **GitHub Pages hört auf.** Für private Repos gibt es das im kostenlosen Konto nicht.
- **Rulesets wirken nicht mehr.** GitHub verhindert keinen Merge bei roter CI. Darum gilt:
  **nur mergen, wenn die CI grün ist.**
- **Workflows kosten Minuten.** Im Monat sind Rechenzeiten im Wert von 12 US-Dollar frei
  (etwa 2.000 Minuten). Die Browser-Tests laufen darum nur noch, wenn ein PR „bereit“ ist
  oder das Label `e2e` trägt.

Ohne Schritt 5 bleibt das Repo öffentlich. Alles andere läuft trotzdem.

## Schritt 6 – Aufräumen

1. **Settings** → **Pages**: steht dort noch eine Seite, **Unpublish site**.
2. Label anlegen: **Issues** → **Labels** → **New label** → Name `e2e` → **Create label**.
   Damit lassen sich die Browser-Tests auch in einem Entwurf starten.
3. Repo-Seite → Zahnrad bei **About** → Website `https://doc.conocto.app/`.
4. Nach zwei Wochen ohne Probleme: Branch `gh-pages` löschen (**Branches** → Papierkorb).
   Er ist nur noch ein altes Archiv.
5. Nach einer Woche: **Settings** (Konto) → **Billing** → **Usage** → Actions-Minuten ansehen.

Ohne 6.2: das Label fehlt, Browser-Tests in Entwürfen gehen nur über „bereit“.
Ohne 6.4: nichts Schlimmes, der Branch liegt nur herum.

## Wenn etwas schiefgeht

| Was                                   | Was tun                                                       |
| ------------------------------------- | ------------------------------------------------------------- |
| doc.conocto.app zeigt alle Funktionen | Schritt 2.3: `VITE_NUR_LV=1` fehlt. Eintragen, neu bauen.     |
| doc.conocto.app zeigt alten Stand     | Release vergessen? Schritt 1.2. Lauf „Beta veröffentlichen“.  |
| Vorschau ohne Anmeldung offen         | Schritt 3.1 und 3.3                                           |
| Lauf „Link zur Arbeitsversion“ rot    | Im privaten Repo ohne Pro gibt es keine Environments. Unter   |
|                                       | **Actions** den Workflow → „…“ → **Disable workflow**.        |
| Zurück auf eine ältere Beta           | **Actions** → „Beta veröffentlichen“ → **Run workflow** → bei |
|                                       | „Use workflow from“ den alten Tag wählen.                     |
| Ganz zurück zu GitHub Pages           | Repo öffentlich, Custom domain in Cloudflare entfernen, CNAME |
|                                       | `doc` → `nicpalapte.github.io` (graue Wolke), letzter Stand   |
|                                       | von `gh-pages` ist noch da.                                   |
