# DOC-0125 – Regel „Fachdaten verlassen den Browser nie“ ist befristet

- **Status:** vorgeschlagen
- **Datum:** 2026-12-03
- **Betrifft:** `.claude/CLAUDE.md` (Abschnitt „Architektur“, erster Punkt)
- **Anlass:** Owner, 2026-12-02: Doc muss später mit dem Kern sprechen, sobald dessen Treffer
  robust sind.

## Worum geht's

- In `.claude/CLAUDE.md` steht: Kein Backend, Fachdaten verlassen den Browser nie.
- Der Kern (`conocto-core`) soll Doc später Vorschläge liefern und Urteile zurückbekommen. Dafür
  muss Doc irgendwann Daten an den Kern schicken.
- Bisher stand die Regel ohne Frist da. Wer sie liest, hält sie für endgültig.

## Entscheidung

- **Jetzt gilt die Regel unverändert.** Doc schickt keine Fachdaten an einen Server. Kein
  Netzwerk-Code für den Kern.
- Der Austausch mit dem Kern läuft vorerst nur über Dateien: Prüf-Datei des Kerns
  (`conocto-kern-pruefung-v1`) nach Doc, Urteile über den Arbeitsstand zurück (CORE-0013).
- **Die Regel ist befristet.** Sie wird gelockert, sobald die Treffer des Kerns robust sind.
- **Messlatte „robust“** (aus CORE-0009 und Handbuch Abschnitt 10):
  - Präzision mindestens 80 %: bestätigte Vorschläge geteilt durch alle geprüften Vorschläge.
  - Trefferquote mindestens 80 %: bestätigte Vorschläge geteilt durch bestätigte plus von Hand
    ergänzte.
  - Gemessen an mindestens 300 Urteilen, nur auf Seiten, die als „fertig geprüft“ markiert sind.
  - Zuerst nur für Beton. Gilt die Messlatte nur für Beton, darf Doc auch nur für Beton mit dem
    Kern sprechen.
  - Ob die Messlatte erreicht ist, entscheidet der Owner anhand der Messung im Kern.

## Was dann nötig ist

- **Eine neue Entscheidung** in diesem Repo, die die Regel lockert. Diese Datei lockert nichts.
- Die neue Entscheidung legt mindestens fest:
  - **Wohin:** nur an den Kern auf dem eigenen Rechner (localhost) oder auf einem EU-Server.
    Kein anderer Empfänger.
  - **Was:** so wenig wie möglich. Wo es reicht, nur Schlüssel (Positions-Hash
    `conocto-pos-v1`, Datei-ID) und Urteile, keine Texte.
  - **Wann:** nur mit Schalter (`VITE_KERN_URL`, Handbuch Abschnitt 5) und Zustimmung je
    Projekt. Ohne Schalter stellt Doc keinen Request.
  - Logs nur mit IDs, Zeiten, Zahlen.
- Danach Handbuch und `.claude/CLAUDE.md` anpassen.

## Verworfen

- **Regel sofort lockern:** Die Treffer des Kerns sind noch nicht gemessen. Ohne belegte
  Qualität gäbe Doc Daten aus der Hand, ohne dass der Nutzer etwas davon hat. Der Datei-Weg
  reicht für den Firmentest.
- **Regel unbefristet lassen:** Dann widerspräche sie dem Plan, dass Doc mit dem Kern spricht
  (Handbuch Abschnitt 5). Agenten würden den Weg dorthin als verboten lesen.

## Folgen

- Für Nutzer ändert sich nichts. Doc bleibt eine reine Browser-App.
- Agenten lesen in `.claude/CLAUDE.md` einen Verweis auf diese Datei und wissen: Die Regel gilt,
  aber nicht für immer.
