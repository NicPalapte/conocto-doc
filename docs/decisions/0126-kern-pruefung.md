# DOC-0126 – Prüfung der Vorschläge durch Conocto:core

- **Status:** vorgeschlagen
- **Datum:** 2026-12-02
- **Betrifft:** `frontend/src/lib/docs/kernPruefung.ts`, `frontend/src/lib/docs/docSuggest.ts`
  (`DocSuggestion.kern`), `frontend/src/components/docs/DocumentsProvider.tsx`,
  `LvFilesProvider.tsx`, `SuggestBar.tsx`, `StepNav.tsx`, `KernRejected.tsx`, `KernNotice.tsx`
- **Ergänzt:** 0080 (Vorschläge), 0108 (OZ nie Kapitelnummer), 0110 („Dokument hinzufügen…“),
  CORE: `neu-kern-prueft-doc-vorschlaege`
- **Ausnahme vom Feature-Freeze:** von Nico freigegeben (02.12.2026)

## Worum geht's

- Doc schlägt eine Position vor, wenn ihre OZ im PDF steht. Doc sieht dabei nur die eine
  Seite. Ob „3.4.1“ eine Position oder ein Kapitel des Dokuments meint, sieht erst der Kern,
  der das ganze Dokument gegliedert hat.
- Nico will Vorschläge in Doc prüfen, nicht auf einer eigenen Prüfseite des Kerns.

## Entscheidung

- **Laden wie ein Dokument:** Die Datei `conocto-kern-pruefung-v1` (aus `bauonto export-doc`)
  kommt über „Dokument hinzufügen…“ oder per Ziehen auf die App. Erkannt an `.json` und am
  Feld `schema`.
- **Nur für die Sitzung:** Die Prüfung liegt im React-State und fällt mit dem Schließen des LV
  weg. Nichts davon geht in IndexedDB oder in den Arbeitsstand.
- **Nur filtern und markieren:** Verworfene Vorschläge blendet Doc aus. Gültige zeigen in der
  Vorschlagsleiste „vom Kern geprüft“. Doc erzeugt aus der Datei keinen neuen Vorschlag.
- **Unbekanntes bleibt:** Was der Kern nicht kennt (anderes Dokument, andere Regel, anders
  gelesener Text), zeigt Doc wie bisher.
- **Gleiche Stelle:** Dokument, Seite, OZ-Text ohne Leerraum und Positions-Hash. Die
  Zeichenstelle nicht: PDF.js und pdfium zählen anders. Stehen auf einer Seite mehrere gleiche
  Treffer, gilt das Urteil des Kerns nur, wenn es für alle gleich ist. Die Reihenfolge allein
  trägt nicht: PDF.js und pdfium lesen Spalten und Tabellen verschieden.
- **Übersicht „Vom Kern verworfen“:** Was die Prüfung im offenen PDF ausblendet, steht in
  einer Liste über dem PDF (nur für dieses PDF, Nico 03.12.2026). Je Zeile: OZ, der kurze Satz
  des Kerns (Feld `begruendung`, optional), Seite und der Grund als Kapsel (Feld `grund`).
  „Zur Stelle“ springt hin. „Doch vorschlagen“ holt den Vorschlag zurück in die Karte; das gilt
  nur für diese Sitzung und kommt nicht in den Arbeitsstand. Wer ihn dann verknüpft oder
  ablehnt, tut das wie immer, und das landet im Arbeitsstand.
- **Einstieg:** grüne Meldung nach dem Laden mit „Ansehen“ (nicht das rote Hinweisband: nichts
  ist schiefgegangen) und letzte Zeile im Menü ▾ des Vorschlagsknopfs.
- **Geteilter Knopf statt Pfeilen in der Kopfleiste:** links „6 Vorschläge“ öffnet die Karte
  beim ersten Vorschlag, bei offener Karte steht dort „2 / 6“; geblättert wird nur auf der
  Karte. Im Modus Verknüpfungen springt jeder Tipp zur nächsten. Rechts ▾ das Menü. Grund: der
  Pfeil oben fing nach jedem Tipp wieder bei 1 an, weil der Tipp neben die Karte sie schloss.
- **Passt die Datei?** Gehört sie laut Feld `lv` zu einem anderen LV, übernimmt Doc sie nicht.
  Die Meldung nennt, zu wie vielen offenen PDFs sie passt.
- **Erst Regel `pdf-oz`:** Menge, Beton und Kurztext folgen, wenn der Kern sie prüft.
- **Rückweg:** „Arbeitsstand sichern“ wie bisher. Der Kern liest daraus die Urteile
  (`bauonto urteile`). Das Format des Arbeitsstands ändert sich nicht.

## Verworfen

- **Prüfseite im Kern:** zweite Oberfläche für dieselbe Arbeit; Nico will sie nicht.
- **Kern-Datei im Arbeitsstand speichern:** bräuchte ein neues Format; die Datei lässt sich
  jederzeit neu laden.
- **Sofort über localhost:** braucht einen laufenden Dienst beim Nutzer. Folgt später mit
  demselben Inhalt.
- **Verworfene nur grau zeigen:** mehr Klicks, und gerade die Kapitelnummern stören.
- **Übersicht über alle PDFs:** länger und unübersichtlich; Nico will nur das offene PDF.
- **„Doch vorschlagen“ im Arbeitsstand merken:** bräuchte ein neues Feld im Format (0117); die
  Prüfung selbst ist auch nur Sitzung.
- **Pfeile oben behalten und nur den Fehler beheben:** zwei Blätterer für dasselbe; Nico wählte
  den geteilten Knopf.
