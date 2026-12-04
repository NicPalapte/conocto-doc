// Prüfung der Vorschläge durch Conocto:core (Datei `conocto-kern-pruefung-v1`,
// `bauonto export-doc`). Der Kern findet dieselben OZ-Treffer wie `findOz` und sagt je
// Treffer „gültig“ oder „verworfen“. Hier wird nur gefiltert und markiert: kein Vorschlag
// entsteht neu, und was der Kern nicht kennt, bleibt wie es ist.

import { suggestionKey, type DocSuggestion, type LinkSource } from './docSuggest';

export const KERN_SCHEMA = 'conocto-kern-pruefung-v1';

/** Regel des Kerns → Art des Vorschlags in Doc. */
const RULE_SOURCE: Readonly<Record<string, LinkSource>> = { 'pdf-oz': 'oz' };

export type KernStatus = 'gueltig' | 'verworfen';

/** Warum der Kern einen Treffer verwirft (Feld `grund` der Datei). */
export type KernGrund = 'norm' | 'abschnitt' | 'anlage' | 'datum' | 'kapitel';

export const KERN_GRUND_LABEL: Readonly<Record<KernGrund, string>> = {
  norm: 'Norm',
  abschnitt: 'Abschnittsverweis',
  anlage: 'Anlage oder Plan',
  datum: 'Datum',
  kapitel: 'Kapitelnummer im Dokument',
};

function isGrund(value: unknown): value is KernGrund {
  return typeof value === 'string' && Object.hasOwn(KERN_GRUND_LABEL, value);
}

/** Urteil des Kerns über einen Treffer. */
export interface KernUrteil {
  readonly status: KernStatus;
  readonly grund: KernGrund | null;
  /** Kurzer Satz vom Kern (Grund + Wörter vom Fundort); optional in der Datei. */
  readonly begruendung: string | null;
}

/** Vorschlag, den die Prüfung ausblendet, mit dem Grund des Kerns. */
export interface KernVerworfen {
  readonly suggestion: DocSuggestion;
  readonly grund: KernGrund | null;
  readonly begruendung: string | null;
}

export interface KernErgebnis {
  /** Vorschläge je Dokument: ohne verworfene, gültige mit `kern: 'gueltig'`. */
  readonly suggestions: ReadonlyMap<string, readonly DocSuggestion[]>;
  /** Je Dokument, was die Prüfung tatsächlich ausgeblendet hat, in Lesereihenfolge. */
  readonly dropped: ReadonlyMap<string, readonly KernVerworfen[]>;
}

export interface KernPruefung {
  /** Datei-ID des LV, für das der Kern geprüft hat (`fileIdOf`); `null`, wenn sie fehlt. */
  readonly lv: string | null;
  /** Arten, die der Kern geprüft hat; andere Vorschläge bleiben unberührt. */
  readonly sources: ReadonlySet<LinkSource>;
  /** Dokumente, die der Kern gelesen hat. */
  readonly docs: ReadonlySet<string>;
  /** Je Stelle die Urteile des Kerns in Lesereihenfolge (`nr`). */
  readonly byKey: ReadonlyMap<string, readonly KernUrteil[]>;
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
  if (isRecord(data) && data.art === 'conocto-arbeitsstand') {
    throw new KernFileError(
      'Das ist ein Arbeitsstand. Bitte über „Arbeitsstand laden…“ im Logo-Menü öffnen.',
    );
  }
  if (!isRecord(data) || data.schema !== KERN_SCHEMA) {
    throw new KernFileError('Die Datei ist keine Prüfung aus Conocto:core.');
  }
  const regeln = Array.isArray(data.regeln) ? data.regeln : [];
  const sources = new Set<LinkSource>();
  const addRule = (regel: unknown): void => {
    const source = typeof regel === 'string' ? RULE_SOURCE[regel] : undefined;
    if (source !== undefined) sources.add(source);
  };
  regeln.forEach(addRule);
  const docs = new Set<string>();
  for (const doc of Array.isArray(data.dokumente) ? data.dokumente : []) {
    if (isRecord(doc) && typeof doc.id === 'string') docs.add(doc.id);
  }
  const ordered = new Map<string, { nr: number; urteil: KernUrteil }[]>();
  let gueltig = 0;
  let verworfen = 0;
  for (const item of Array.isArray(data.vorschlaege) ? data.vorschlaege : []) {
    if (!isRecord(item)) continue;
    const { regel, dokument, seite, text: wort, position, nr, status, grund } = item;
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
    addRule(regel);
    docs.add(dokument);
    const key = kernKey(dokument, seite, wort, position);
    const list = ordered.get(key) ?? [];
    const begruendung =
      typeof item.begruendung === 'string' && item.begruendung.trim() !== ''
        ? item.begruendung.trim()
        : null;
    list.push({ nr, urteil: { status, grund: isGrund(grund) ? grund : null, begruendung } });
    ordered.set(key, list);
    if (status === 'gueltig') gueltig++;
    else verworfen++;
  }
  const byKey = new Map<string, readonly KernUrteil[]>();
  for (const [key, list] of ordered) {
    byKey.set(
      key,
      list.sort((a, b) => a.nr - b.nr).map((entry) => entry.urteil),
    );
  }
  if (sources.size === 0) {
    throw new KernFileError('Die Datei enthält keine Regel, die Doc kennt.');
  }
  const lv = typeof data.lv === 'string' ? data.lv : null;
  return { lv, sources, docs, byKey, gueltig, verworfen };
}

/**
 * Status der Treffer einer Stelle: nur, wenn Doc so viele Treffer findet wie der Kern und
 * dieser sich für alle einig ist. Die Reihenfolge allein trägt nicht: PDF.js und pdfium
 * lesen Spalten und Tabellen verschieden.
 */
function urteilOf(urteile: readonly KernUrteil[] | undefined, count: number): KernUrteil | null {
  if (urteile === undefined || urteile.length !== count || urteile.length === 0) return null;
  const first = urteile[0];
  return urteile.every((urteil) => urteil.status === first.status) ? first : null;
}

const NO_DROPPED: ReadonlyMap<string, readonly KernVerworfen[]> = new Map();
const NO_RESTORED: ReadonlySet<string> = new Set();

/** Schlüssel für „Doch vorschlagen“: mit Dokument, weil Seite und Anfang je PDF neu zählen. */
export function restoredKey(doc: string, item: DocSuggestion): string {
  return `${doc}|${suggestionKey(item)}`;
}

/**
 * Vorschläge nach der Prüfung des Kerns: verworfene fallen weg und stehen in `dropped`,
 * gültige tragen `kern: 'gueltig'`. `hashOf` ordnet der Knoten-ID den Positions-Hash zu.
 * `restored`: per „Doch vorschlagen“ zurückgeholte Vorschläge (`restoredKey`), nur
 * Sitzung; sie bleiben ohne Urteil des Kerns stehen.
 */
export function applyKern(
  byDoc: ReadonlyMap<string, readonly DocSuggestion[]>,
  kern: KernPruefung | null,
  hashOf: ReadonlyMap<string, string>,
  restored: ReadonlySet<string> = NO_RESTORED,
): KernErgebnis {
  if (kern === null) return { suggestions: byDoc, dropped: NO_DROPPED };
  const out = new Map<string, readonly DocSuggestion[]>();
  const dropped = new Map<string, readonly KernVerworfen[]>();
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
    const count = new Map<string, number>();
    for (const item of list) {
      const key = keyOf(item);
      if (key !== null) count.set(key, (count.get(key) ?? 0) + 1);
    }
    const kept: DocSuggestion[] = [];
    const gone: KernVerworfen[] = [];
    for (const item of list) {
      const key = keyOf(item);
      const urteil = key === null ? null : urteilOf(kern.byKey.get(key), count.get(key) ?? 0);
      if (urteil?.status === 'verworfen') {
        if (restored.has(restoredKey(doc, item))) kept.push(item);
        else gone.push({ suggestion: item, grund: urteil.grund, begruendung: urteil.begruendung });
        continue;
      }
      kept.push(urteil?.status === 'gueltig' ? { ...item, kern: 'gueltig' } : item);
    }
    out.set(doc, kept);
    if (gone.length > 0) {
      dropped.set(
        doc,
        gone.sort(
          (a, b) =>
            a.suggestion.page - b.suggestion.page || a.suggestion.start - b.suggestion.start,
        ),
      );
    }
  }
  return { suggestions: out, dropped };
}
