// Prüfung der Vorschläge durch Conocto:core (Datei `conocto-kern-pruefung-v1`,
// `bauonto export-doc`). Der Kern findet dieselben OZ-Treffer wie `findOz` und sagt je
// Treffer „gültig“ oder „verworfen“. Hier wird nur gefiltert und markiert: kein Vorschlag
// entsteht neu, und was der Kern nicht kennt, bleibt wie es ist.

import type { DocSuggestion, LinkSource } from './docSuggest';

export const KERN_SCHEMA = 'conocto-kern-pruefung-v1';

/** Regel des Kerns → Art des Vorschlags in Doc. */
const RULE_SOURCE: Readonly<Record<string, LinkSource>> = { 'pdf-oz': 'oz' };

export type KernStatus = 'gueltig' | 'verworfen';

export interface KernPruefung {
  /** Arten, die der Kern geprüft hat; andere Vorschläge bleiben unberührt. */
  readonly sources: ReadonlySet<LinkSource>;
  /** Dokumente, die der Kern gelesen hat. */
  readonly docs: ReadonlySet<string>;
  /** Je Stelle die Urteile des Kerns in Lesereihenfolge (`nr`). */
  readonly byKey: ReadonlyMap<string, readonly KernStatus[]>;
  readonly gueltig: number;
  readonly verworfen: number;
}

/** Datei ist keine Kern-Prüfung oder kaputt. Die Meldung ist für Menschen. */
export class KernFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KernFileError';
  }
}

/** Gleiche Stelle in Doc und Kern; die Zeichenstelle zählen PDF.js und pdfium anders. */
export function kernKey(doc: string, page: number, text: string, hash: string): string {
  return `${doc}|${page}|${text.replace(/\s+/g, '')}|${hash}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Liest die Datei; wirft `KernFileError`, wenn sie nicht passt. */
export function readKernPruefung(text: string): KernPruefung {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new KernFileError('Die Datei ist kein gültiges JSON.');
  }
  if (!isRecord(data) || data.schema !== KERN_SCHEMA) {
    throw new KernFileError('Die Datei ist keine Prüfung aus Conocto:core.');
  }
  const regeln = Array.isArray(data.regeln) ? data.regeln : [];
  const sources = new Set<LinkSource>();
  for (const regel of regeln) {
    const source = typeof regel === 'string' ? RULE_SOURCE[regel] : undefined;
    if (source !== undefined) sources.add(source);
  }
  const docs = new Set<string>();
  for (const doc of Array.isArray(data.dokumente) ? data.dokumente : []) {
    if (isRecord(doc) && typeof doc.id === 'string') docs.add(doc.id);
  }
  const ordered = new Map<string, { nr: number; status: KernStatus }[]>();
  let gueltig = 0;
  let verworfen = 0;
  for (const item of Array.isArray(data.vorschlaege) ? data.vorschlaege : []) {
    if (!isRecord(item)) continue;
    const { regel, dokument, seite, text: wort, position, nr, status } = item;
    if (
      typeof regel !== 'string' ||
      RULE_SOURCE[regel] === undefined ||
      typeof dokument !== 'string' ||
      typeof seite !== 'number' ||
      typeof wort !== 'string' ||
      typeof position !== 'string' ||
      typeof nr !== 'number' ||
      (status !== 'gueltig' && status !== 'verworfen')
    ) {
      continue;
    }
    const key = kernKey(dokument, seite, wort, position);
    const list = ordered.get(key) ?? [];
    list.push({ nr, status });
    ordered.set(key, list);
    if (status === 'gueltig') gueltig++;
    else verworfen++;
  }
  const byKey = new Map<string, readonly KernStatus[]>();
  for (const [key, list] of ordered) {
    byKey.set(
      key,
      list.sort((a, b) => a.nr - b.nr).map((entry) => entry.status),
    );
  }
  return { sources, docs, byKey, gueltig, verworfen };
}

/**
 * Status je Treffer einer Stelle. Findet Doc so viele Treffer wie der Kern, gilt die
 * Reihenfolge; sonst nur ein Urteil, in dem sich der Kern für alle Treffer einig ist.
 */
function statusOf(
  statuses: readonly KernStatus[] | undefined,
  count: number,
  at: number,
): KernStatus | null {
  if (statuses === undefined || statuses.length === 0) return null;
  if (statuses.length === count) return statuses[at];
  return statuses.every((status) => status === statuses[0]) ? statuses[0] : null;
}

/**
 * Vorschläge nach der Prüfung des Kerns: verworfene fallen weg, gültige tragen
 * `kern: 'gueltig'`. `hashOf` ordnet der Knoten-ID den Positions-Hash zu.
 */
export function applyKern(
  byDoc: ReadonlyMap<string, readonly DocSuggestion[]>,
  kern: KernPruefung | null,
  hashOf: ReadonlyMap<string, string>,
): ReadonlyMap<string, readonly DocSuggestion[]> {
  if (kern === null) return byDoc;
  const out = new Map<string, readonly DocSuggestion[]>();
  for (const [doc, list] of byDoc) {
    if (!kern.docs.has(doc)) {
      out.set(doc, list);
      continue;
    }
    const keyOf = (item: DocSuggestion): string | null => {
      const hash = hashOf.get(item.id);
      return kern.sources.has(item.source) && hash !== undefined
        ? kernKey(doc, item.page, item.text, hash)
        : null;
    };
    const total = new Map<string, number>();
    for (const item of list) {
      const key = keyOf(item);
      if (key !== null) total.set(key, (total.get(key) ?? 0) + 1);
    }
    const seen = new Map<string, number>();
    const kept: DocSuggestion[] = [];
    // Die Liste kommt Seite für Seite in Lesereihenfolge, wie `nr` beim Kern.
    for (const item of list) {
      const key = keyOf(item);
      if (key === null) {
        kept.push(item);
        continue;
      }
      const at = seen.get(key) ?? 0;
      seen.set(key, at + 1);
      const status = statusOf(kern.byKey.get(key), total.get(key) ?? 0, at);
      if (status === 'verworfen') continue;
      kept.push(status === 'gueltig' ? { ...item, kern: 'gueltig' } : item);
    }
    out.set(doc, kept);
  }
  return out;
}
