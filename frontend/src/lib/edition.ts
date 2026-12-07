// Ausgabe der App (Entscheidung neu-oeffentlich-nur-lv): Der Release-Build für
// doc.conocto.app setzt `VITE_NUR_LV=1` und zeigt nur, was auf dem LV läuft. Die
// Arbeitsversion und die Tests ohne Schalter zeigen alles.
//
// Einziger Leser des Schalters. Die Funktionen bleiben erhalten, nur ihre Einstiege fragen
// hier nach; Gespeichertes (PDF-Notizen, Verknüpfungen, Messungen) bleibt unberührt.
// Abfrage je Aufruf statt Konstante, damit Tests den Schalter mit `vi.stubEnv` setzen können.

import type { PaneId } from './workspace/split';

/** Öffentliche Ausgabe: nur LV, keine PDFs, keine Prüfung aus Conocto:core, keine Messung. */
export function nurLv(): boolean {
  return import.meta.env.VITE_NUR_LV === '1';
}

/** Bereiche, die diese Ausgabe nie öffnet. */
export function paneHidden(pane: PaneId): boolean {
  return pane === 'doc' && nurLv();
}
