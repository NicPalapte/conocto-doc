// Prüfung der Vorschläge durch Conocto:core (Datei `conocto-kern-pruefung-v1`,
// `bauonto export-doc`). Der Kern findet dieselben OZ-Treffer wie `findOz` und sagt je
// Treffer „gültig“ oder „verworfen“. Hier wird nur gefiltert und markiert, und was der Kern
// nicht kennt, bleibt wie es ist.
// Dazu Vorschläge, die der Kern selbst gefunden hat (`herkunft: kern`, CORE-0015): Doc sucht
// nur ihren Text auf der Seite wieder und zeigt sie an; der Vergleich kommt fertig vom Kern.

import {
  suggestionKey,
  type DocSuggestion,
  type KernAbweichung,
  type KernBefund,
  type KernVergleich,
  type LinkSource,
} from './docSuggest';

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

/** Vorschlag, den der Kern selbst gefunden hat; die Stelle im PDF.js-Text fehlt noch. */
export interface KernEigener {
  readonly doc: string;
  readonly page: number;
  /** Text der Angabe, wie pdfium ihn liest. */
  readonly text: string;
  /** Positions-Hash `conocto-pos-v1`. */
  readonly hash: string;
  /** Wievielter Treffer dieses Texts für diese Position auf der Seite, ab 0. */
  readonly nr: number;
  readonly vergleich: KernVergleich;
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
  /** Eigene Vorschläge des Kerns (`herkunft: kern`). */
  readonly eigene: readonly KernEigener[];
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
  const eigene: KernEigener[] = [];
  for (const item of Array.isArray(data.vorschlaege) ? data.vorschlaege : []) {
    if (!isRecord(item)) continue;
    if (item.herkunft !== undefined && item.herkunft !== null) {
      const own = eigenerOf(item);
      if (own !== null) {
        eigene.push(own);
        docs.add(own.doc);
      }
      continue;
    }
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
  if (sources.size === 0 && eigene.length === 0) {
    throw new KernFileError('Die Datei enthält keine Regel, die Doc kennt.');
  }
  const lv = typeof data.lv === 'string' ? data.lv : null;
  return { lv, sources, docs, byKey, gueltig, verworfen, eigene };
}

const MERKMAL_NAME: Readonly<Record<string, string>> = {
  festigkeitsklasse: 'Festigkeitsklasse',
  expositionsklasse: 'Expositionsklasse',
  feuchtigkeitsklasse: 'Feuchtigkeitsklasse',
  konsistenz: 'Konsistenz',
  groesstkorn: 'Größtkorn',
  chloridklasse: 'Chloridklasse',
  ueberwachungsklasse: 'Überwachungsklasse',
  wu: 'WU',
  luftporen: 'Luftporen',
};

/** Anzeigename eines Merkmals aus dem Katalog des Kerns; Unbekanntes bleibt, wie es ist. */
export function kernMerkmalName(id: string): string {
  return Object.hasOwn(MERKMAL_NAME, id) ? MERKMAL_NAME[id] : id;
}

/**
 * Anzeigename eines Werts aus dem Katalog des Kerns (`wissen/material/beton.yaml`): die IDs
 * sind die Klassen in fester Schreibweise („c30-37“ → „C30/37“, „xc4“ → „XC4“). Was nicht
 * so gebaut ist, bleibt die ID.
 */
export function kernWertName(id: string): string {
  const festigkeit = /^(l?c)(\d+)-(\d+)$/.exec(id);
  if (festigkeit !== null) return `${festigkeit[1].toUpperCase()}${festigkeit[2]}/${festigkeit[3]}`;
  const chlorid = /^cl-(\d+)-(\d+)$/.exec(id);
  if (chlorid !== null) return `Cl ${chlorid[1]},${chlorid[2]}`;
  const korn = /^gk-(\d+)$/.exec(id);
  if (korn !== null) return `${korn[1]} mm`;
  const uek = /^uek(\d)$/.exec(id);
  if (uek !== null) return `ÜK ${uek[1]}`;
  if (id === 'wu-beton') return 'WU';
  const konsistenz = /^konsistenz-(c\d)$/.exec(id);
  if (konsistenz !== null) return konsistenz[1].toUpperCase();
  return /^[a-z]{1,3}\d{0,2}$/.test(id) ? id.toUpperCase() : id;
}

function strings(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : null;
}

function isBefund(value: unknown): value is KernBefund {
  return value === 'gleich' || value === 'teilmenge' || value === 'weicht_ab';
}

/** Vergleich des Kerns in Anzeigenamen; `null`, wenn die Angaben nicht passen. */
function vergleichOf(item: Record<string, unknown>): KernVergleich | null {
  const vergleich = item.vergleich;
  if (!isRecord(vergleich) || !isBefund(vergleich.ergebnis)) return null;
  const kriterien = new Set<string>();
  const abweichungen: KernAbweichung[] = [];
  for (const merkmal of Array.isArray(vergleich.merkmale) ? vergleich.merkmale : []) {
    if (!isRecord(merkmal) || typeof merkmal.merkmal !== 'string') continue;
    const pdf = strings(merkmal.dokument);
    const lv = strings(merkmal.lv);
    if (pdf === null || lv === null) continue;
    if (merkmal.art === 'weicht_ab') {
      abweichungen.push({
        merkmal: kernMerkmalName(merkmal.merkmal),
        pdf: pdf.map(kernWertName),
        lv: lv.map(kernWertName),
      });
      continue;
    }
    // gleich, teilmenge, mehr: Fundkriterium ist, was beide Seiten nennen.
    for (const wert of pdf) if (lv.includes(wert)) kriterien.add(kernWertName(wert));
  }
  const begruendung =
    typeof item.begruendung === 'string' && item.begruendung.trim() !== ''
      ? item.begruendung.trim()
      : null;
  return {
    ergebnis: vergleich.ergebnis,
    begruendung,
    zitatPdf: typeof item.text === 'string' ? item.text.replace(/\s+/g, ' ').trim() : '',
    zitatLv: typeof vergleich.zitat_lv === 'string' ? vergleich.zitat_lv.trim() : '',
    kriterien: [...kriterien],
    abweichungen,
  };
}

/** Eintrag `herkunft: kern` der Datei; `null`, wenn er nicht vollständig ist. */
function eigenerOf(item: Record<string, unknown>): KernEigener | null {
  const { herkunft, dokument, seite, text, position, nr, status } = item;
  if (
    herkunft !== 'kern' ||
    status !== 'gueltig' ||
    typeof dokument !== 'string' ||
    typeof seite !== 'number' ||
    typeof text !== 'string' ||
    text.trim() === '' ||
    typeof position !== 'string' ||
    typeof nr !== 'number'
  ) {
    return null;
  }
  const vergleich = vergleichOf(item);
  return vergleich === null
    ? null
    : { doc: dokument, page: seite, text, hash: position, nr, vergleich };
}

/** Zeichen vor dem Fundkriterium, die ein Auszug in der Karte noch zeigt. */
const QUOTE_LEAD = 24;

/**
 * Auszug für die Karte: beginnt kurz vor dem ersten Fundkriterium, damit es in zwei Zeilen
 * sichtbar bleibt. Ohne Treffer der Anfang des Texts.
 */
export function quoteAround(text: string, terms: readonly string[]): string {
  const lower = text.toLowerCase();
  const hits = terms.map((term) => lower.indexOf(term.toLowerCase())).filter((index) => index >= 0);
  const first = hits.length === 0 ? 0 : Math.min(...hits);
  if (first <= QUOTE_LEAD) return text;
  const cut = text.lastIndexOf(' ', first - QUOTE_LEAD);
  return `… ${text.slice(cut < 0 ? first - QUOTE_LEAD : cut + 1)}`;
}

/** Stelle eines eigenen Vorschlags im Seitentext von PDF.js. */
export interface KernFundort {
  readonly item: KernEigener;
  readonly start: number;
  readonly text: string;
}

/**
 * Sucht die Angaben des Kerns im Seitentext. Leerraum zählt nicht: pdfium und PDF.js trennen
 * Zeilen und Wörter verschieden. Steht derselbe Text öfter auf der Seite, gilt die Zählung
 * des Kerns (`nr`) nur, wenn Doc genauso viele Treffer findet; sonst bleibt der Vorschlag weg.
 */
export function findKernFundorte(pageText: string, items: readonly KernEigener[]): KernFundort[] {
  const compact: string[] = [];
  const at: number[] = [];
  for (let i = 0; i < pageText.length; i++) {
    if (/\s/.test(pageText[i])) continue;
    compact.push(pageText[i]);
    at.push(i);
  }
  const flat = compact.join('');
  const groups = new Map<string, KernEigener[]>();
  for (const item of items) {
    const key = `${item.hash}|${item.text.replace(/\s+/g, '')}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const out: KernFundort[] = [];
  for (const group of groups.values()) {
    const needle = group[0].text.replace(/\s+/g, '');
    const starts: number[] = [];
    for (let from = flat.indexOf(needle); from >= 0; from = flat.indexOf(needle, from + 1)) {
      starts.push(from);
    }
    const count = new Set(group.map((item) => item.nr)).size;
    if (starts.length !== count) continue;
    for (const item of group) {
      const begin = starts[item.nr];
      if (begin === undefined) continue;
      const start = at[begin];
      const end = at[begin + needle.length - 1] + 1;
      out.push({ item, start, text: pageText.slice(start, end) });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Fundorte als Vorschläge in Doc; `nodeOf` ordnet dem Positions-Hash die Knoten-ID zu. */
export function kernSuggestions(
  fundorte: readonly KernFundort[],
  nodeOf: ReadonlyMap<string, string>,
): DocSuggestion[] {
  return fundorte.flatMap(({ item, start, text }) => {
    const id = nodeOf.get(item.hash);
    return id === undefined
      ? []
      : [{ page: item.page, start, text, id, source: 'beton', kernVergleich: item.vergleich }];
  });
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
  eigene: ReadonlyMap<string, readonly DocSuggestion[]> = NO_EIGENE,
): KernErgebnis {
  if (kern === null) return { suggestions: byDoc, dropped: NO_DROPPED };
  const checked = checkDocSuggestions(byDoc, kern, hashOf, restored);
  if (eigene.size === 0) return checked;
  const out = new Map(checked.suggestions);
  for (const [doc, own] of eigene) out.set(doc, mergeEigene(out.get(doc) ?? [], own));
  return { suggestions: out, dropped: checked.dropped };
}

const NO_EIGENE: ReadonlyMap<string, readonly DocSuggestion[]> = new Map();

/**
 * Eigene Vorschläge des Kerns zu denen von Doc: Findet Doc an derselben Stelle dieselbe
 * Position über die Betonsorte, bleibt nur der des Kerns, weil er den Vergleich trägt.
 */
function mergeEigene(
  list: readonly DocSuggestion[],
  own: readonly DocSuggestion[],
): DocSuggestion[] {
  const overlaps = (a: DocSuggestion, b: DocSuggestion): boolean =>
    a.page === b.page &&
    a.id === b.id &&
    a.start < b.start + b.text.length &&
    b.start < a.start + a.text.length;
  const kept = list.filter(
    (item) => item.source !== 'beton' || !own.some((other) => overlaps(item, other)),
  );
  return [...kept, ...own].sort((a, b) => a.page - b.page || a.start - b.start);
}

function checkDocSuggestions(
  byDoc: ReadonlyMap<string, readonly DocSuggestion[]>,
  kern: KernPruefung,
  hashOf: ReadonlyMap<string, string>,
  restored: ReadonlySet<string>,
): KernErgebnis {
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
