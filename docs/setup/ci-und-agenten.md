# Einrichtung: Automatik im Repo

Diese Seite ist für den Repo-Owner. Sie beschreibt, was **einmalig von Hand** eingestellt
werden muss, damit die PR-Previews laufen – und wie man sie wieder stoppt.

Das Code-Review läuft nicht in GitHub, sondern aus der Claude-Sitzung
(`/code-review --comment`, [Entscheidung](../decisions/0124-review-aus-der-sitzung.md)).

Was danach automatisch passiert:

| Wann                     | Was                                                              |
|--------------------------|------------------------------------------------------------------|
| Kommentar `/preview`      | App wird gebaut, Preview-Link als Kommentar                       |
| Pull Request geschlossen  | nichts – Preview fällt beim nächsten Merge weg                    |
| Merge nach `main`         | Live-Seite wird neu veröffentlicht                                |

**Preview nur auf Zuruf:** Gebaut wird nur, wenn jemand mit Rechten am Repo im Pull
Request `/preview` kommentiert. Der Kommentar bekommt sofort ein 👀, nach ein paar Minuten
erscheint der Link. Nach neuen Pushes zeigt die Preview den alten Stand, bis erneut
`/preview` kommt. Grund: [Entscheidung 0042](../decisions/0042-preview-auf-zuruf.md).

**Previews werden beim Deploy aufgeräumt:** Schließt man einen PR, bleibt seine Preview
zunächst erreichbar. Sie verschwindet beim nächsten Merge nach `main` – dann übernimmt das
Deployment nur noch die Previews der offenen Pull Requests. Grund:
[Entscheidung 0007](../decisions/0007-previews-im-deploy-aufraeumen.md).

---

## Schritt 1 – Altes Secret löschen

Den Review-Agenten in GitHub gibt es nicht mehr. Sein Zugang wird nicht mehr gebraucht.

1. Auf GitHub: **Settings → Secrets and variables → Actions**
2. Beim Secret `CLAUDE_CODE_OAUTH_TOKEN` auf den Papierkorb klicken.

Wenn du das auslässt: Es passiert nichts Schlimmes. Ein gültiger Zugang zu deinem
Claude-Abo liegt dann aber unnötig im Repo.

---

## Schritt 2 – GitHub Pages auf den Branch umstellen

Das ist die Voraussetzung für die Previews. **Reihenfolge beachten**, sonst zeigt die
Seite kurzzeitig einen Fehler:

1. Erst den Branch erzeugen lassen: **Actions → Deploy to GitHub Pages → Run workflow**
   (auf `main`). Warten, bis der Lauf grün ist. Danach existiert der Branch `gh-pages`.
2. Dann **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: **`gh-pages`** · Ordner: **`/ (root)`**
   - Speichern.
3. Nach ein paar Minuten prüfen: <https://conocto.app/> (erst nach Schritt 2a erreichbar)

Was hier passiert: Bisher hat GitHub den fertigen Build direkt aus dem Workflow
übernommen. Dabei kann immer nur *ein* Stand veröffentlicht sein. Ab jetzt liegen alle
Stände als Dateien in einem Branch – der Live-Stand im Hauptverzeichnis, jede Preview in
einem eigenen Unterordner.

---

## Schritt 2a – Eigene Domain conocto.app

Die App läuft unter `https://conocto.app/`. Die Domain liegt bei Cloudflare, ausgeliefert
wird weiter über GitHub Pages ([Entscheidung 0082](../decisions/0082-eigene-domain.md)).

1. In Cloudflare: **conocto.app → DNS → Records → Add record**
   - 4× Typ **A**, Name `@`, IPv4 je eine Adresse: `185.199.108.153`, `185.199.109.153`,
     `185.199.110.153`, `185.199.111.153`
   - 1× Typ **CNAME**, Name `www`, Ziel `nicpalapte.github.io`
   - Bei allen fünf Proxy-Status **DNS only** (graue Wolke).
2. Empfohlen: **github.com/settings/pages → Add a domain → conocto.app**. Den angezeigten
   TXT-Eintrag ebenfalls in Cloudflare anlegen. Schützt davor, dass ein fremdes Repo die
   Domain belegt.
3. Die Domain **nicht** von Hand unter Settings → Pages eintragen. Das erledigt die Datei
   `frontend/public/CNAME` bei jedem Deploy.
4. Nach dem ersten Deploy mit der Domain (ca. 15 Minuten warten): **Settings → Pages →
   Enforce HTTPS** anhaken.
5. In GoatCounter (bubble.goatcounter.com → Settings): Steht unter „Allowed domains“
   eine Adresse, `conocto.app` ergänzen. Ist das Feld leer, nichts tun.
6. Datenschutzerklärung und Impressum auf die neue Adresse prüfen.

Wenn du das auslässt:

- Ohne DNS-Einträge ist die App nicht erreichbar, auch nicht unter der alten Adresse
  (sie leitet auf conocto.app weiter).
- Mit oranger Wolke stellt GitHub kein HTTPS-Zertifikat aus; die Seite gilt als unsicher.
- Ohne „Enforce HTTPS“ lässt sich die App auch unverschlüsselt über `http://` öffnen.
- Fehlt `conocto.app` in einer gefüllten GoatCounter-Liste, kommen keine Zählungen und
  keine Umfrage-Antworten mehr an.

---

## Schritt 3 – Schreibrechte für Workflows prüfen

Nur nötig, falls der Preview-Workflow mit „Permission denied“ abbricht:

- **Settings → Actions → General → Workflow permissions**
- auf **Read and write permissions** stellen, speichern.

---

## Schritt 4 – Einmal ausprobieren

1. Kleinen Test-Pull-Request öffnen, z. B. eine Zeile in `frontend/src/App.tsx`.
   Danach im PR `/preview` kommentieren.
2. Erwartung im PR:
   - Kommentar mit dem Preview-Link (`.../pr-preview/pr-<nummer>/`)
3. PR schließen. Die Preview bleibt vorerst erreichbar und verschwindet beim nächsten
   Merge nach `main` – siehe Hinweis oben.

---

## Im Alltag

**Automatik komplett stoppen**
**Actions →** Workflow in der linken Liste auswählen **→ „…“ → Disable workflow**.
Betrifft nur den gewählten Workflow, der Rest läuft weiter.

---

## Wenn etwas nicht klappt

| Symptom                                          | Wahrscheinliche Ursache                                       |
|--------------------------------------------------|---------------------------------------------------------------|
| Preview-Link führt auf eine leere weiße Seite    | Pages-Quelle noch nicht auf `gh-pages` umgestellt → Schritt 2 |
| Preview-Workflow: „Permission denied“            | Schreibrechte für Workflows → Schritt 3                       |
| Live-Seite bleibt auf altem Stand                | Pages-Quelle noch nicht umgestellt → Schritt 2                |
| Keine Preview bei Fork-PR                        | So gewollt: Fork-PRs bekommen keine Preview                   |
| Kein Preview-Link am Pull Request                | Erst `/preview` kommentieren – siehe Tabelle oben             |
| Preview eines geschlossenen PRs noch erreichbar  | So gewollt: sie fällt beim nächsten Merge nach `main` weg     |

Hintergrund und Begründungen: Repo `conocto-wissen`, siehe [`docs/decisions/`](../decisions/README.md).
