# DOC-0128 – Eigene Vorschläge des Kerns in Doc anzeigen

- **Status:** vorgeschlagen
- **Datum:** 2026-12-04
- **Betrifft:** `frontend/src/lib/docs/kernPruefung.ts`, `frontend/src/lib/docs/docSuggest.ts`
  (`DocSuggestion.kernVergleich`), `frontend/src/components/docs/DocumentsProvider.tsx`,
  `SuggestBar.tsx`, `PdfPage.tsx`, `KernNotice.tsx`
- **Ergänzt:** 0126 (Prüfung durch Conocto:core), 0080 (Vorschläge), 0106 (Betonsorte),
  CORE-0015 (Kern schlägt selbst vor), CORE-0016 (Wissensbasis Beton)
- **Ausnahme vom Feature-Freeze:** von Nico freigegeben (Paket 7, 04.12.2026)

## Worum geht's

- Der Kern findet seit CORE-0015 selbst Beton-Vorschläge: Stelle im PDF, passende Position und
  ob die Angaben gleich sind oder abweichen. Er schreibt sie in dieselbe Datei
  `conocto-kern-pruefung-v1` (Einträge `herkunft: kern` mit `vergleich`).
- Bisher hat Doc diese Einträge übersprungen. Jetzt zeigt Doc sie in der Vorschlagsleiste.

## Entscheidung

- **Gleicher Weg wie 0126:** Datei über „Dokument hinzufügen…“, nur für die Sitzung, nichts in
  IndexedDB. Ohne Kern-Datei zeigt Doc alles wie bisher.
- **Doc rechnet nichts:** Den Vergleich liefert der Kern fertig. Doc sucht nur den Text der Angabe
  auf der Seite wieder. Leerraum zählt dabei nicht (pdfium und PDF.js trennen Zeilen anders).
  Steht derselbe Text öfter auf der Seite als beim Kern, zeigt Doc den Vorschlag nicht.
- **Ein Vorschlag wie jeder andere:** Kern-Vorschläge sind Beton-Vorschläge. Kein eigenes Wort
  „Kern“ und keine eigene Farbe (Nico 04.12.: „es gibt nur Vorschläge und Verknüpfungen“).
  Findet Doc an derselben Stelle dieselbe Position, bleibt nur der Vorschlag des Kerns.
- **Kurze Karte:** Kopf „Beton gleich“, „Beton gleich, PDF nennt weniger“ oder „Beton weicht
  ab“. Darunter PDF-Auszug und LV-Auszug, je höchstens zwei Zeilen. Das Fundkriterium (die
  Klassen, die beide nennen, und abweichende Werte) ist darin gestrichelt umrandet, ebenso in
  Kurz- und Langtext der Positionskarte. „Position zeigen“ führt zur Position.
- **„Weicht ab“ amber, nie rot:** Kopf amber, eine Zeile je Merkmal mit beiden Werten, z. B.
  „Festigkeitsklasse: PDF C20/25 · LV C25/30“. Die gestrichelte Linie im PDF ist amber.
- **Urteile wie bisher:** „Verknüpfen“ legt eine Verknüpfung mit Art Beton an, „Nein“ merkt die
  Ablehnung. Der Arbeitsstand ändert sich nicht (0117). Der Kern liest die Urteile daraus
  (`bauonto urteile`, gleiche Stelle über Dokument, Seite und Text).
- **Nicht über die Doc-Regeln geschaltet:** `pdf-beton` und die anderen Grundstock-Regeln
  (0087) schalten nur, was Doc selbst findet. Kern-Vorschläge kommen nur, wenn die Kern-Datei
  geladen ist; wer sie nicht will, lädt sie nicht. Der Schalter „Beton“ im Menü der
  Vorschläge blendet sie wie alle Beton-Vorschläge aus.
- **Keine Deutung:** Der Kern vergleicht wörtliche Klassen je Merkmal (CORE-0015). „Weicht ab“
  heißt: gleiches Merkmal, anderer Wert, und dasselbe Bauteilwort. Doc übernimmt das nur.
- **Agenten-Regel:** Die Zeile „Prüfung aus Conocto:core … nur filtern und markieren“ in
  `.claude/CLAUDE.md` braucht einen Zusatz für eigene Vorschläge des Kerns. Den Text ändert
  Nico (Vorschlag im PR).
- **Namen der Werte:** Die Datei nennt Katalog-IDs („c30-37“, „xc4“). Doc macht daraus die
  übliche Schreibweise („C30/37“, „XC4“); was nicht so gebaut ist, bleibt die ID.

## Verworfen

- **Quelle „Kern“ sichtbar machen** (Paket 7, Handbuch Abschnitt 6): Nico will keine
  Unterscheidung mehr; die Fundkriterien auf der Karte sagen genug.
- **Mit Kern-Datei nur noch Kern-Vorschläge zeigen:** eigenes Paket, wartet auf Nico.
- **Doc vergleicht selbst nach:** wäre Vorschlagslogik in Doc; der Kern ist dafür da.
- **Vorschlag ohne eindeutige Stelle trotzdem zeigen** (z. B. am ersten Treffer): könnte an der
  falschen Stelle stehen und eine falsche Verknüpfung erzeugen.
- **Kern-Vorschläge im Arbeitsstand speichern:** bräuchte ein neues Format; die Datei lässt sich
  neu laden.
