# conocto.app auf doc.conocto.app weiterleiten

Ergebnis: Wer **conocto.app** aufruft, landet sofort auf **https://doc.conocto.app/**. Eine
Startseite gibt es nicht mehr (Entscheidung `neu-oeffentlich-nur-lv`).

Dauer: etwa 5 Minuten. Erst nach dem Merge des PRs „Öffentliche Seite nur als LV-Viewer“.

**Ohne diese Regel** geht es auch: unter conocto.app startet der Viewer kurz und leitet selbst
weiter. Das dauert aber eine Sekunde länger und lädt die ganze App umsonst.

## Schritte

1. Cloudflare öffnen → Domain **conocto.app** → links **Rules** → **Overview** →
   **Create rule** → **Redirect Rule** (heißt auch „Single Redirect“).
2. **Rule name:** `conocto.app nach doc.conocto.app`
3. **If incoming requests match…** → **Custom filter expression** → **Edit expression** und
   genau das einfügen:

   ```
   (http.host in {"conocto.app" "www.conocto.app"} and not starts_with(http.request.uri.path, "/doc"))
   ```

   - Nur diese zwei Adressen. **dev.conocto.app und doc.conocto.app bleiben unberührt.**
   - `/doc/…` bleibt bewusst ausgenommen: dort zieht der Viewer gespeicherte Notizen aus der
     alten Adresse um (Entscheidung 0121). Ohne Ausnahme verliert, wer noch nicht umgezogen
     ist, den Zugriff auf seine alten Notizen.
4. **Then…**
   - **Type:** `Static`
   - **URL:** `https://doc.conocto.app/`
   - **Status code:** `302` (vorläufig). Erst wenn alles ein paar Tage läuft, auf `301`
     stellen: 301 merken sich Browser dauerhaft, ein Rückweg ist dann mühsam.
   - **Preserve query string:** anhaken.
5. **Deploy**.

## Test danach

- https://conocto.app/ → landet auf https://doc.conocto.app/.
- https://www.conocto.app/ → ebenso.
- Ein alter Link `https://conocto.app/#lv=…~pos=…` öffnet die Position unter doc.conocto.app
  (der Teil ab `#` bleibt beim Weiterleiten erhalten).
- https://dev.conocto.app/ zeigt weiter die Arbeitsversion mit allem, nach der Anmeldung.

## Wenn etwas schiefgeht

- Regel in Cloudflare → **Rules** ausschalten (Schalter in der Liste). Dann leitet der Viewer
  unter conocto.app wieder selbst weiter. Daten gehen dabei nicht verloren.
