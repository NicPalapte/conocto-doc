# Einrichtung: Automatik im Repo

Diese Seite ist für den Repo-Owner. Sie beschreibt, was automatisch läuft und was einmalig von
Hand eingestellt werden muss.

Das Code-Review läuft nicht in GitHub, sondern aus der Claude-Sitzung
(`/code-review --comment`, [Entscheidung](../decisions/0124-review-aus-der-sitzung.md)).

Was automatisch passiert:

| Wann                         | Was                                                                 |
| ---------------------------- | ------------------------------------------------------------------- |
| Push auf einen Branch        | Cloudflare baut eine Vorschau `https://<branch>.conocto.pages.dev/` |
| Push in einen PR             | CI: Lint, Format, Typecheck, Tests, Build                           |
| PR „bereit“ oder Label `e2e` | zusätzlich Browser-Tests (Playwright)                               |
| Merge nach `main`            | Bot vergibt Nummer und Version; Cloudflare baut dev.conocto.app     |
| Release (Tag `v…`)           | Branch `beta` wird gesetzt; Cloudflare baut doc.conocto.app         |

**Vorschau ohne Zuruf:** Cloudflare baut jeden Push selbst. Den Link zeigt GitHub am PR
(Häkchen von Cloudflare) und Cloudflare unter **Deployments**. Anmeldung über Zero Trust.
Ein Kommentar `/preview` ist nicht mehr nötig und bewirkt nichts.

**Browser-Tests sparen Minuten:** Im privaten Repo sind die Actions-Minuten begrenzt. Darum laufen
die Browser-Tests nur, wenn ein PR „bereit“ ist oder das Label `e2e` trägt.

**Merge nur bei grüner CI:** Ein privates Repo im kostenlosen Konto hat keine Rulesets. GitHub
verhindert den Merge bei roter CI nicht mehr. Vor dem Merge auf die Häkchen schauen.

---

## Einmalige Schritte

1. Cloudflare-Projekte, Adresse doc.conocto.app, Repo privat:
   [repo-privat-cloudflare.md](repo-privat-cloudflare.md).
2. Bot-Schlüssel für „Nummer und Version“: [bot-schluessel.md](bot-schluessel.md).
3. Altes Secret löschen, falls noch da: **Settings → Secrets and variables → Actions** →
   `CLAUDE_CODE_OAUTH_TOKEN` → Papierkorb. Wenn du das auslässt: nichts Schlimmes, aber ein
   gültiger Zugang zu deinem Claude-Abo liegt unnötig im Repo.

---

## Im Alltag

**Automatik stoppen:** **Actions →** Workflow in der linken Liste auswählen **→ „…“ → Disable
workflow**. Betrifft nur den gewählten Workflow.

**Browser-Tests in einem Entwurf starten:** Label `e2e` an den PR hängen.

---

## Wenn etwas nicht klappt

| Symptom                                | Wahrscheinliche Ursache                                        |
| -------------------------------------- | -------------------------------------------------------------- |
| Keine Vorschau am PR                   | Cloudflare-Projekt baut keine Branches → Anleitung Schritt 3.2 |
| Vorschau ohne Anmeldung offen          | „Enable access policy“ fehlt → Anleitung Schritt 3.1           |
| Browser-Tests laufen nicht             | PR ist Entwurf ohne Label `e2e` – so gewollt                   |
| Bot-Lauf „Nummer und Version“ rot      | Bot-Schlüssel fehlt → [bot-schluessel.md](bot-schluessel.md)   |
| doc.conocto.app bleibt auf altem Stand | Release vergessen oder Lauf „Beta veröffentlichen“ rot         |

Hintergrund und Begründungen: [`docs/decisions/`](../decisions/README.md).
