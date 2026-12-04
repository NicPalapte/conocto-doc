// Sprungliste zu Verknüpfungen und Vorschlägen eines PDFs: nach Seite gegliedert, je Zeile
// OZ · Kurztext · Textanfang der Stelle · laufende Nummer. Die Suche filtert nur die Liste,
// mit derselben Suchregel wie die Suchleiste (`searchKeyOf`).

import { searchKeyOf } from '@core';

/** Eine Stelle in Lesereihenfolge; `nr` zählt ab 1 wie „k / N“. */
export interface JumpRow {
  readonly nr: number;
  readonly page: number;
  readonly oz: string;
  readonly title: string;
  readonly snippet: string;
}

export type JumpLine =
  | { readonly kind: 'page'; readonly page: number; readonly count: number }
  | { readonly kind: 'row'; readonly row: JumpRow };

/** Höchstens so viele Zeichen vom Anfang der Stelle. */
const SNIPPET = 40;

export function snippetOf(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > SNIPPET ? `${flat.slice(0, SNIPPET).trimEnd()} …` : flat;
}

/** Zeilen, deren OZ, Kurztext oder Textanfang die Suche enthält; leer = alle. */
export function filterJumpRows(rows: readonly JumpRow[], query: string): readonly JumpRow[] {
  const needle = searchKeyOf(query).key;
  if (needle === '') return rows;
  return rows.filter((row) =>
    [row.oz, row.title, row.snippet].some((part) => searchKeyOf(part).key.includes(needle)),
  );
}

/** Seitenköpfe und Zeilen in einer Folge, wie die Liste sie zeigt. */
export function jumpLines(rows: readonly JumpRow[]): JumpLine[] {
  const counts = new Map<number, number>();
  for (const row of rows) counts.set(row.page, (counts.get(row.page) ?? 0) + 1);
  const lines: JumpLine[] = [];
  let page: number | null = null;
  for (const row of rows) {
    if (row.page !== page) {
      page = row.page;
      lines.push({ kind: 'page', page, count: counts.get(page) ?? 0 });
    }
    lines.push({ kind: 'row', row });
  }
  return lines;
}

/** Sichtbarer Ausschnitt einer Liste fester Zeilenhöhe, mit Vorrat oben und unten. */
export function visibleRange(
  scrollTop: number,
  height: number,
  lineHeight: number,
  total: number,
  extra = 6,
): { from: number; to: number } {
  const from = Math.max(0, Math.floor(scrollTop / lineHeight) - extra);
  const to = Math.min(total, Math.ceil((scrollTop + height) / lineHeight) + extra);
  return { from, to };
}

/** Scroll-Lage, bei der Zeile `line` mittig steht. */
export function centeredScroll(line: number, height: number, lineHeight: number): number {
  return Math.max(0, line * lineHeight - (height - lineHeight) / 2);
}
