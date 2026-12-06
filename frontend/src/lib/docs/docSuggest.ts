// Vorschläge zum Verknüpfen im Begleitdokument (Entscheidung 0080): OZ, Mengen,
// Betonsorten (0106) und Kurztexte (0108) aus dem geladenen LV im Seitentext wiederfinden.
// Ein- und ausgeschaltet und eingestellt über die Grundstock-Regeln „OZ im Dokument“,
// „Menge im Dokument“, „Beton im Dokument“ und „Kurztext im Dokument“ (0087,
// `suggestRules.ts`). Nur exakter Abgleich mit dem LV, keine
// Deutung des Textes — was nicht eindeutig zu genau einer Position passt, wird kein
// Vorschlag. Übernommen wird erst per Klick (KI/Automatik schlägt vor, Mensch entscheidet).
//
// Reine Funktionen; das Verzeichnis lässt sich in den Worker klonen (nur Map/Set/Strings).
// Lage und Text der Vorschläge beziehen sich auf den Seitentext wie bei der Suche
// (`docSearch.ts`), damit die Textebene sie mit `locateOnPage` wiederfindet.

import { sentenceAround } from '@core';
import { sorteKeyOf } from '../beton/sorteKey';
import { extractBetonklassen } from '../classify/rulesets/normklassen';
import { canonicalUnit } from '../units';
import { istFestigkeitsklasse } from '../beton/festigkeitsklassen';
import { formatNumber } from '../format';

/** Woher eine Verknüpfung kam, wenn nicht von Hand. */
export type LinkSource = 'oz' | 'menge' | 'beton' | 'text';

export const LINK_SOURCES: readonly LinkSource[] = ['oz', 'menge', 'beton', 'text'];

/** Farbe der gestrichelten Linie je Art (Tailwind-Klasse). */
export const SUGGEST_BORDER: Readonly<Record<LinkSource, string>> = {
  oz: 'border-accent',
  menge: 'border-amber',
  beton: 'border-cyan',
  text: 'border-greenD',
};

export function isLinkSource(value: unknown): value is LinkSource {
  return value === 'oz' || value === 'menge' || value === 'beton' || value === 'text';
}

/** Was das Verzeichnis von einer Position braucht. `id` ist die Knoten-ID der Sitzung. */
export interface SuggestPosition {
  readonly id: string;
  readonly oz: string;
  readonly quantity: number | null;
  readonly unit: string | null;
  /** Für den Wortabgleich bei Mengen und Sorten, die mehrere Positionen treffen. */
  readonly shortText: string;
  /** Betonsorte („C30/37 · XC4, XF1 · WF“, `betonSorteOf`); fehlt: kein Beton mit Klasse. */
  readonly sorte?: string | null;
}

/** `null` als Wert: mehrere Positionen passen, also kein Vorschlag. */
type Unique = ReadonlyMap<string, string | null>;

export interface SuggestIndex {
  /** Volle OZ, Glieder ohne führende Nullen mit `.` verbunden („1.2.30“). */
  readonly full: Unique;
  /** Volle OZ in der Schreibweise des LV, Glieder mit `.` verbunden („01.02.0030“). */
  readonly fullRaw: Unique;
  /** Hintere Glieder einer OZ für Kurzformen nach Kontextwort: `${anzahl}:${schlüssel}`. */
  readonly tail: Unique;
  /** Menge und Einheit: `${wert}|${einheit}`. */
  readonly amount: Unique;
  /** Alle Positionen je Menge und Einheit, für den Wortabgleich. */
  readonly amountIds: ReadonlyMap<string, readonly string[]>;
  /** Alle Positionen je Betonsorte. */
  readonly sorten: ReadonlyMap<string, readonly string[]>;
  /** Betonsorte je Position. */
  readonly sorteOf: ReadonlyMap<string, string>;
  /** Eindeutige Kurztexte als Wortfolge, nach ihrem ersten Wort (`textTokensOf`). */
  readonly texts: ReadonlyMap<string, readonly TextEntry[]>;
  /** Wortstämme des Kurztexts je Position. */
  readonly words: ReadonlyMap<string, readonly string[]>;
  /** Menge einer Position für die Anzeige neben einer OZ. */
  readonly amountOf: ReadonlyMap<string, { readonly text: string; readonly key: string }>;
  /** Einheiten, die im LV vorkommen (Vergleichsschlüssel). */
  readonly units: ReadonlySet<string>;
  /** Welche Arten von Vorschlag aktiv sind und mit welchen Werten. */
  readonly rules: SuggestRules;
}

/** Ein Kurztext, der genau einer Position gehört. */
export interface TextEntry {
  readonly tokens: readonly string[];
  readonly id: string;
}

/** Einstellungen aus den Regeln „OZ/Menge/Beton/Kurztext im Dokument“; `null`: aus. */
export interface SuggestRules {
  readonly oz: { readonly nearOz: number } | null;
  readonly menge: { readonly minInteger: number } | null;
  readonly beton: { readonly maxPositions: number } | null;
  readonly text: { readonly minLength: number } | null;
}

export interface DocSuggestion {
  readonly page: number;
  readonly start: number;
  readonly text: string;
  /** Vorgeschlagene Position (Knoten-ID). */
  readonly id: string;
  readonly source: LinkSource;
  /** Nur bei OZ: Menge kurz dahinter im PDF und Menge der Position im LV. */
  readonly amount?: {
    readonly pdf: string;
    readonly lv: string | null;
    readonly same: boolean;
  };
  /** Bei Menge und Beton: Wörter im Satz, die auch im Kurztext der Position stehen. */
  readonly words?: readonly string[];
  /**
   * Nur bei Beton: die Sorte der Position und wie viele Positionen im LV sie haben. `pdf`:
   * Im PDF stehen weniger Klassen als im LV (nur so viele, wie dort stehen).
   */
  readonly sorte?: { readonly key: string; readonly matches: number; readonly pdf?: string };
  /** Beginn des Satzes im Seitentext, für „ein Vorschlag je Position und Satz“. */
  readonly sentence?: number;
  /** Conocto:core hat den Vorschlag geprüft und für gültig befunden (`kernPruefung.ts`). */
  readonly kern?: 'gueltig';
  /** Vorschlag, den Conocto:core selbst gefunden hat, mit seinem Vergleich der Merkmale. */
  readonly kernVergleich?: KernVergleich;
}

/** Ergebnis des Kerns: Merkmale gleich, PDF nennt weniger Klassen, oder ein Wert weicht ab. */
export type KernBefund = 'gleich' | 'teilmenge' | 'weicht_ab';

/** Ein Merkmal, bei dem PDF und LV verschiedene Werte nennen. */
export interface KernAbweichung {
  readonly merkmal: string;
  readonly pdf: readonly string[];
  readonly lv: readonly string[];
}

/** Was der Kern zu seinem Vorschlag sagt; Werte schon als Anzeigenamen. */
export interface KernVergleich {
  readonly ergebnis: KernBefund;
  /** Satz des Kerns in Merkmalen („C30/37, XC4 gleich; Bauteil ‚Bodenplatte‘“). */
  readonly begruendung: string | null;
  /** Angabe im PDF, wie der Kern sie liest (mit Leerraum zwischen den Zeilen). */
  readonly zitatPdf: string;
  /** Wörtlicher Auszug der Position, aus dem der Kern die Werte hat. */
  readonly zitatLv: string;
  /** Werte, die PDF und LV gleich nennen: das Fundkriterium, im Text hervorgehoben. */
  readonly kriterien: readonly string[];
  readonly abweichungen: readonly KernAbweichung[];
}

export { SENTENCE_REACH } from '@core';

// Ersatzwerte, falls die Regel keinen Parameter setzt; gelten tut, was in regeln.json steht.
/** Kleinere ganze Zahlen sind als Menge zu allgemein („2 St“, „1 m“). */
export const AMOUNT_MIN_INTEGER = 10;
/** So viele Zeichen hinter einer OZ zählt eine Menge noch zu ihr. */
export const AMOUNT_NEAR_OZ = 80;
/** Höchstens so viele Positionen schlägt eine Betonsorte an einer Stelle vor. */
export const BETON_MAX_POSITIONS = 3;
/** Kürzere Kurztexte („Beton“, „Zulage“) sind zu allgemein für einen Vorschlag. */
export const TEXT_MIN_LENGTH = 12;
/** Alle Arten an, mit den Ersatzwerten — für Tests und ohne Regeln. */
export const DEFAULT_SUGGEST_RULES: SuggestRules = {
  oz: { nearOz: AMOUNT_NEAR_OZ },
  menge: { minInteger: AMOUNT_MIN_INTEGER },
  beton: { maxPositions: BETON_MAX_POSITIONS },
  text: { minLength: TEXT_MIN_LENGTH },
};
/** Längstes Glied einer OZ; längere Ziffernfolgen sind Telefon-, Auftrags- oder Seriennummern. */
const MAX_PART = 6;

/** Schreibweisen aus Fließtext, die GAEB-LVs so nicht schreiben. */
const PDF_UNIT_SPELLINGS: Readonly<Record<string, string>> = { cbm: 'm3', qm: 'm2' };

/** Kürzeste Länge eines Worts für den Abgleich mit dem Kurztext. */
const MIN_WORD = 4;
/** Ab dieser Länge zählt ein Wort auch als Anfang eines zusammengesetzten Worts. */
const MIN_COMPOUND = 5;

/** Wörter, die in fast jedem Kurztext stehen und nichts über die Leistung sagen. */
const GENERIC_WORDS = new Set(
  `
  liefern einbauen herstellen montieren anbringen ausführen ausfuehren ausführung
  leistung position menge stück stueck bauseits gemäß gemaess sowie oder eines einer
  einem einen dieser diese dieses sind wird werden nach über ueber unter aller alle allem
  inkl einschl einschließlich zulage zuschlag für fuer auch ohne beim bzw ggf mind gesamt
  insgesamt ca etwa zwischen
`
    .trim()
    .split(/\s+/),
);

/** Pauschal ist keine vergleichbare Menge. */
const NO_AMOUNT_UNITS = new Set(['pauschal', 'psch', 'pau', 'pa']);

/** Vergleichsschlüssel einer Einheit aus LV oder PDF. */
export function unitKeyOf(raw: string | null): string | null {
  if (raw === null) return null;
  const plain = raw.trim().replace(/\.+$/, '').toLowerCase();
  const key = canonicalUnit(PDF_UNIT_SPELLINGS[plain] ?? raw);
  return key === null ? null : key.toLowerCase();
}

/**
 * Grober Wortstamm: häufige Endungen ab, damit „Bodens“ und „Boden“ gleich sind. Umlaute
 * zählen wie ihr Grundvokal, damit „Außenwände“ und „Außenwand“ gleich sind.
 */
function stemOf(word: string): string {
  const plain = word.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
  const stem = plain.replace(/(?:en|er|es|em|e|n|s)$/, '');
  return stem.length >= MIN_WORD ? stem : plain;
}

interface Word {
  readonly stem: string;
  readonly word: string;
  readonly start: number;
  readonly end: number;
}

/** Wörter eines Texts mit Lage, ohne allgemeine Wörter; Stamm klein geschrieben. */
function wordsIn(text: string, offset = 0): Word[] {
  const out: Word[] = [];
  for (const match of text.matchAll(/\p{L}+/gu)) {
    const word = match[0];
    const lower = word.toLowerCase();
    if (lower.length < MIN_WORD || GENERIC_WORDS.has(lower)) continue;
    const start = offset + match.index;
    out.push({ stem: stemOf(lower), word, start, end: start + word.length });
  }
  return out;
}

/** Gleicher Stamm oder ein langer Stamm als Anfang des anderen („Ortbeton“, „Ortbetonwand“). */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= MIN_COMPOUND && long.startsWith(short);
}

function amountKey(value: number, unit: string): string {
  return `${Math.round(value * 1000) / 1000}|${unit}`;
}

/** Glieder einer OZ wie geschrieben; `null`, wenn ein Glied keine Zahl ist. */
function ozRawParts(oz: string): string[] | null {
  const parts = oz.split(/[\s.\-/]+/).filter((part) => part !== '');
  if (parts.length === 0) return null;
  for (const part of parts) {
    if (!/^\d+$/.test(part) || part.length > MAX_PART) return null;
  }
  return parts;
}

/** Glieder einer OZ ohne führende Nullen; `null`, wenn ein Glied keine Zahl ist. */
function ozParts(oz: string): string[] | null {
  return ozRawParts(oz)?.map((part) => String(Number(part))) ?? null;
}

interface Token {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/**
 * Wörter und Zahlen eines Texts, klein und mit Umlauten ausgeschrieben („Außenwände“ wie
 * „aussenwaende“). Satzzeichen, Leerraum und Zeilenumbrüche dazwischen zählen nicht.
 */
function tokensOf(text: string): Token[] {
  const out: Token[] = [];
  for (const match of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const plain = match[0]
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss');
    out.push({ text: plain, start: match.index, end: match.index + match[0].length });
  }
  return out;
}

/**
 * Kurztext als Wortfolge für den wörtlichen Abgleich; `null`, wenn er zu allgemein ist:
 * weniger als zwei Wörter, kürzer als `minLength` oder ohne eigenes Wort.
 */
function textTokensOf(shortText: string, minLength: number): string[] | null {
  const tokens = tokensOf(shortText).map((token) => token.text);
  if (tokens.length < 2 || tokens.join(' ').length < minLength) return null;
  return wordsIn(shortText).length === 0 ? null : tokens;
}

function addUnique(map: Map<string, string | null>, key: string, id: string): void {
  const known = map.get(key);
  if (known === undefined) map.set(key, id);
  else if (known !== id) map.set(key, null);
}

/** Verzeichnis aus den Positionen des LV; einmal je geladenem LV. */
export function suggestIndexOf(
  positions: Iterable<SuggestPosition>,
  rules: SuggestRules = DEFAULT_SUGGEST_RULES,
): SuggestIndex {
  const full = new Map<string, string | null>();
  const fullRaw = new Map<string, string | null>();
  const tail = new Map<string, string | null>();
  const amount = new Map<string, string | null>();
  const amountIds = new Map<string, string[]>();
  const words = new Map<string, readonly string[]>();
  const amountOf = new Map<string, { text: string; key: string }>();
  const units = new Set<string>();
  const sorten = new Map<string, string[]>();
  const sorteOf = new Map<string, string>();
  const textIds = new Map<string, string | null>();
  const textTokens = new Map<string, string[]>();
  const minLength = rules.text?.minLength ?? TEXT_MIN_LENGTH;
  const stems = (position: SuggestPosition) =>
    words.set(position.id, [...new Set(wordsIn(position.shortText).map((w) => w.stem))]);
  for (const position of positions) {
    const parts = ozParts(position.oz);
    if (parts !== null) {
      addUnique(full, parts.join('.'), position.id);
      addUnique(fullRaw, (ozRawParts(position.oz) ?? []).join('.'), position.id);
      // Kurzformen nur als echte Teilstücke: „Pos. 30“ oder „Pos. 2.30“ zu „1.2.30“.
      for (let k = 1; k < parts.length; k++) {
        addUnique(tail, `${k}:${parts.slice(-k).join('.')}`, position.id);
      }
    }
    const unit = unitKeyOf(position.unit);
    if (unit !== null) units.add(unit);
    if (position.quantity !== null && Number.isFinite(position.quantity) && unit !== null) {
      const key = amountKey(position.quantity, unit);
      amountOf.set(position.id, {
        text: `${formatNumber(position.quantity)} ${position.unit ?? ''}`.trim(),
        key,
      });
      addUnique(amount, key, position.id);
      const ids = amountIds.get(key);
      if (ids === undefined) amountIds.set(key, [position.id]);
      else ids.push(position.id);
    }
    const tokens = textTokensOf(position.shortText, minLength);
    if (tokens !== null) {
      const key = tokens.join(' ');
      addUnique(textIds, key, position.id);
      textTokens.set(key, tokens);
    }
    // Wortstämme aller Positionen: für Mengen, Sorten und Kapitelüberschriften hinter einer OZ.
    stems(position);
    const sorte = position.sorte ?? null;
    if (sorte !== null) {
      const ids = sorten.get(sorte);
      if (ids === undefined) sorten.set(sorte, [position.id]);
      else ids.push(position.id);
      sorteOf.set(position.id, sorte);
    }
  }
  // Gleicher Kurztext bei mehreren Positionen: kein Vorschlag.
  const texts = new Map<string, TextEntry[]>();
  for (const [key, id] of textIds) {
    const tokens = textTokens.get(key);
    if (id === null || tokens === undefined) continue;
    const list = texts.get(tokens[0]);
    if (list === undefined) texts.set(tokens[0], [{ tokens, id }]);
    else list.push({ tokens, id });
  }
  return {
    full,
    fullRaw,
    tail,
    amount,
    amountIds,
    sorten,
    sorteOf,
    texts,
    words,
    amountOf,
    units,
    rules,
  };
}

interface Run {
  readonly start: number;
  readonly end: number;
  readonly part: string;
}

/** Trenner zwischen zwei Gliedern: ein Zeichen, Leerraum drum herum zählt nicht. */
function separatorOf(gap: string): string | null {
  const punct = /^\s*([.\-/])\s*$/.exec(gap);
  if (punct !== null) return punct[1];
  return /^[ \u00a0]$/.test(gap) ? ' ' : null;
}

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/** Davor darf nichts kleben, was die Zahl zu einem längeren Wort oder einer Zahl macht. */
function freeBefore(text: string, at: number): boolean {
  const char = text[at - 1];
  return char === undefined || !/[\p{L}\p{N}_.,\-/]/u.test(char);
}

/** Dahinter kein Buchstabe, keine Ziffer, kein Dezimal- oder Gliedanschluss („,5“). */
function freeAfter(text: string, at: number): boolean {
  const char = text[at];
  if (char === undefined) return true;
  if (LETTER_OR_DIGIT.test(char)) return false;
  return !(/[.,\-/]/.test(char) && /\d/.test(text[at + 1] ?? ''));
}

// „Pos.“, „Position“, „OZ“, „Ordnungszahl“, auch mit „Nr.“ — direkt vor der Zahl.
const CONTEXT = /(?:^|[^\p{L}])(?:pos(?:ition)?|oz|ordnungszahl)\.?\s*(?:nr\.?\s*)?$/iu;

function hasContext(text: string, at: number): boolean {
  return CONTEXT.test(text.slice(Math.max(0, at - 24), at));
}

interface Found {
  readonly start: number;
  readonly end: number;
  readonly id: string;
}

/** Folgt der Zahl am Zeilenanfang ein Titel ohne Wort aus dem Kurztext: eine Kapitelnummer. */
function isHeading(
  text: string,
  start: number,
  end: number,
  id: string,
  index: SuggestIndex,
  lineStarts: ReadonlySet<number>,
): boolean {
  // Zeilenanfang: nur Leerraum zwischen Zeilenende und Nummer (PDF.js klebt Zeilen sonst an).
  const atLineStart =
    /^\s*$/.test(text.slice(0, start)) ||
    [...lineStarts].some((at) => at <= start && /^\s*$/.test(text.slice(at, start)));
  if (!atLineStart) return false;
  // Gleich dahinter muss ein Wort stehen; folgt eine Menge, ist es eine Positionszeile.
  if (!/^[ \t\u00a0]*\p{L}/u.test(text.slice(end, end + 8))) return false;
  let stop = text.length;
  for (const at of lineStarts) if (at > end && at < stop) stop = at;
  const title = wordsIn(text.slice(end, Math.min(stop, end + 80)), end);
  if (title.length === 0) return false;
  const own = index.words.get(id) ?? [];
  return !title.some((word) => stemsMatch(own, word));
}

/**
 * OZ im Seitentext, die genau eine Position des LV treffen. Ohne „Pos.“/„OZ“ davor zählt
 * eine Nummer nur in der Schreibweise des LV („01.02.0030“, nicht „1.2.30“) und nicht als
 * Kapitelnummer vor einer Überschrift (Praxistest, Entscheidung 0108: 10 von
 * 11 Vorschlägen waren Kapitelnummern).
 */
function findOz(
  text: string,
  index: SuggestIndex,
  lineStarts: ReadonlySet<number> = new Set(),
): Found[] {
  const runs: Run[] = [];
  for (const match of text.matchAll(/\d+/g)) {
    const start = match.index;
    runs.push({ start, end: start + match[0].length, part: match[0] });
  }
  const seps = runs.slice(1).map((run, i) => separatorOf(text.slice(runs[i].end, run.start)));
  const out: Found[] = [];
  const used = new Set<number>();
  const take = (from: number, to: number, id: string): void => {
    out.push({ start: runs[from].start, end: runs[to].end, id });
    for (let i = from; i <= to; i++) used.add(i);
  };
  const keyOf = (from: number, to: number, raw = false): string | null => {
    const parts: string[] = [];
    for (let i = from; i <= to; i++) {
      if (runs[i].part.length > MAX_PART) return null;
      parts.push(raw ? runs[i].part : String(Number(runs[i].part)));
    }
    return parts.join('.');
  };
  /** Ohne Kontextwort: nur wörtlich wie im LV und keine Kapitelüberschrift. */
  const plain = (from: number, to: number, id: string): boolean => {
    const raw = keyOf(from, to, true);
    if (raw === null || index.fullRaw.get(raw) !== id) return false;
    return !isHeading(text, runs[from].start, runs[to].end, id, index, lineStarts);
  };

  // Ketten mit gleichem Satzzeichen als Trenner: als Ganzes eine volle OZ.
  for (let i = 0; i < runs.length;) {
    const sep = seps[i];
    let j = i;
    if (sep !== null && sep !== undefined && sep !== ' ') {
      while (seps[j] === sep) j++;
    }
    // „3-4“ oder „3/4“ liest sich als Bereich oder Bruch („LPH 3-4“), nicht als OZ 3.4 —
    // zwei Glieder mit diesem Trenner zählen nur mit „Pos.“/„OZ“ davor (Issue #191).
    const range = j === i + 1 && (sep === '-' || sep === '/');
    if (
      j > i &&
      freeBefore(text, runs[i].start) &&
      freeAfter(text, runs[j].end) &&
      (!range || hasContext(text, runs[i].start))
    ) {
      const key = keyOf(i, j);
      const id = key === null ? undefined : index.full.get(key);
      const context = hasContext(text, runs[i].start);
      if (typeof id === 'string' && (context || plain(i, j, id))) take(i, j, id);
      else if (key !== null && context) {
        const short = index.tail.get(`${j - i + 1}:${key}`);
        if (typeof short === 'string') take(i, j, short);
      }
    }
    i = j + 1;
  }

  // Nur mit Leerzeichen getrennt („01 02 0030“): vorn beginnend so viele Glieder wie
  // eine OZ des LV hat — dahinter steht oft gleich die Menge.
  for (let i = 0; i < runs.length; i++) {
    if (used.has(i) || seps[i] !== ' ' || !freeBefore(text, runs[i].start)) continue;
    let j = i;
    while (seps[j] === ' ' && !used.has(j + 1)) j++;
    for (let end = j; end > i; end--) {
      if (!freeAfter(text, runs[end].end)) continue;
      const key = keyOf(i, end);
      const id = key === null ? undefined : index.full.get(key);
      if (typeof id === 'string' && (hasContext(text, runs[i].start) || plain(i, end, id))) {
        take(i, end, id);
        break;
      }
    }
    i = j;
  }

  // Einzelne Zahl nur nach Kontextwort und nur, wenn genau eine Position so endet.
  for (let i = 0; i < runs.length; i++) {
    if (used.has(i) || !hasContext(text, runs[i].start) || !freeAfter(text, runs[i].end)) continue;
    if (seps[i - 1] !== undefined && seps[i - 1] !== null && seps[i - 1] !== ' ') continue;
    const key = keyOf(i, i);
    const id = key === null ? undefined : index.tail.get(`1:${key}`);
    if (typeof id === 'string') take(i, i, id);
  }
  return out.sort((a, b) => a.start - b.start);
}

interface Amount {
  readonly start: number;
  readonly end: number;
  readonly value: number;
  readonly unit: string;
}

// Deutsche Zahl (Tausenderpunkt, Dezimalkomma), dann eine Einheit wie „m³“, „m2“, „St“.
const AMOUNT = /(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\s?(\p{L}{1,6}[²³23]?)\.?/gu;

/** Mengen mit einer Einheit, die im LV vorkommt. */
function findAmounts(text: string, index: SuggestIndex): Amount[] {
  const out: Amount[] = [];
  for (const match of text.matchAll(AMOUNT)) {
    const start = match.index;
    const end = start + match[0].length;
    if (!freeBefore(text, start) || LETTER_OR_DIGIT.test(text[end] ?? '')) continue;
    const unit = unitKeyOf(match[2]);
    if (unit === null || !index.units.has(unit) || NO_AMOUNT_UNITS.has(unit)) continue;
    const value = Number(match[1].replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(value)) continue;
    out.push({ start, end, value, unit });
  }
  return out;
}

interface Span {
  readonly start: number;
  readonly end: number;
}

interface AmountPick {
  readonly id: string;
  readonly span: Span;
  readonly words: readonly string[];
}

const stemsMatch = (stems: readonly string[], word: Word) =>
  stems.some((own) => sameWord(own, word.stem));

/** Ende vor der nächsten Position: ohne Leerraum, Satzzeichen und „und“, „sowie“, „oder“. */
function trimEnd(text: string, start: number, end: number): number {
  let cut = end;
  for (;;) {
    const rest = text.slice(start, cut);
    const tail = /(?:[\s,;:]+|(?:^|\s)(?:und|sowie|oder|bzw\.?))$/iu.exec(rest);
    if (tail === null || tail[0] === '') return cut;
    cut -= tail[0].length;
  }
}

/**
 * Positionen zu einer Menge. Wert und Einheit eindeutig: diese Position. Sonst jede, von
 * deren Kurztext ein eigenes Wort (nicht auch bei den anderen) im Satzteil steht — auch
 * mehrere („Tragschicht und Deckschicht je 1.050 m²“). Markiert wird je Position ihr
 * Name bis zur Menge; der ganze Satz, wenn nur eine Menge und eine Position darin stehen.
 */
function pickAmount(
  text: string,
  amount: Amount,
  candidates: readonly string[],
  part: Span,
  sentence: Span | null,
  index: SuggestIndex,
): AmountPick[] {
  const found = wordsIn(text.slice(part.start, part.end), part.start);
  const stemsOf = (id: string) => index.words.get(id) ?? [];
  const scored = candidates.map((id) => {
    const others = candidates.filter((other) => other !== id).map(stemsOf);
    const own = found.filter(
      (word) => stemsMatch(stemsOf(id), word) && !others.some((stems) => stemsMatch(stems, word)),
    );
    return { id, own };
  });
  if (scored.length === 1 && scored[0].own.length === 0) {
    return [{ id: scored[0].id, span: amount, words: [] }];
  }
  const distance = (word: Word) =>
    word.end <= amount.start ? amount.start - word.end : word.start - amount.end;
  const all = scored
    .filter((item) => item.own.length > 0)
    .map((item) => ({
      ...item,
      near: item.own.reduce((a, b) => (distance(b) < distance(a) ? b : a)),
    }))
    .sort((a, b) => distance(a.near) - distance(b.near));
  // Mehrere Positionen nur bei Aufzählung vor der Menge oder mit „je“/„jeweils“;
  // sonst ist die nächste gemeint („88 m Rinne neben dem Kabelschutzrohr“).
  const listed =
    all.every((item) => item.near.end <= amount.start) ||
    /(?:^|[^\p{L}])je(?:weils)?(?:[^\p{L}]|$)/iu.test(text.slice(part.start, part.end));
  const nearest = listed ? all : all.slice(0, 1);
  const wordsOf = (own: readonly Word[]) => [...new Set(own.map((word) => word.word))];
  if (nearest.length === 1 && sentence !== null) {
    return [{ id: nearest[0].id, span: sentence, words: wordsOf(nearest[0].own) }];
  }
  const before = nearest
    .filter((item) => item.near.end <= amount.start)
    .sort((a, b) => a.near.start - b.near.start);
  const after = nearest
    .filter((item) => item.near.start >= amount.end)
    .sort((a, b) => a.near.start - b.near.start);
  const out: AmountPick[] = [];
  before.forEach((item, i) => {
    const next = before[i + 1];
    const end = next === undefined ? amount.end : trimEnd(text, item.near.start, next.near.start);
    out.push({ id: item.id, span: { start: item.near.start, end }, words: wordsOf(item.own) });
  });
  after.forEach((item, i) => {
    const start = i === 0 && before.length === 0 ? amount.start : item.near.start;
    out.push({ id: item.id, span: { start, end: item.near.end }, words: wordsOf(item.own) });
  });
  return out;
}

// Druckfestigkeitsklasse wie in `normklassen.ts`, hier auf Text in beliebiger Schreibung.
const FESTIGKEIT = /(?<![\p{L}\p{N}])(?:lc|c)\s?\d{1,3}\/\d{1,3}(?![\p{L}\p{N}])/giu;

/**
 * Weitere Klassen direkt hinter der Festigkeitsklasse: Exposition, Feuchtigkeit, Chlorid,
 * Konsistenz, Größtkorn — getrennt durch Komma, Punkt in der Mitte, Schrägstrich, „und“.
 */
// Kürzel nur in Großschreibung: „wo möglich“ oder „f1“ in Prosa sind keine Klassen.
const KLASSE_DANACH =
  /(?:[\s,;·/]|und|sowie|-)*(?:X0|X[CDSFAM][1-4]|W[OFA]|C[lL]\s?[01][,.]\d{1,2}|SF[1-3]|F[1-6]|[Kk]onsistenz(?:klasse)?\s*[:=]?\s*(?:S[1-5]|C[0-4]|SF[1-3]|F[1-6])|(?:[Gg]r(?:ö|oe)(?:ß|ss)tkorn|[Dd]\s?max|GK)\s*[:=]?\s*\d{1,2}(?:\s?mm)?)(?![\p{L}\p{N}])/uy;

/** Ende der Klassen ab `from` (hinter der Festigkeitsklasse). */
function klassenEnde(text: string, from: number): number {
  let end = from;
  for (;;) {
    KLASSE_DANACH.lastIndex = end;
    const match = KLASSE_DANACH.exec(text);
    if (match === null) return end;
    end = KLASSE_DANACH.lastIndex;
  }
}

interface BetonFound {
  readonly id: string;
  readonly span: Span;
  readonly words: readonly string[];
  readonly key: string;
  readonly matches: number;
  /** Sorte, wie sie im PDF steht, wenn sie weniger Klassen nennt als das LV. */
  readonly pdf?: string;
}

/** Klassen einer Sorte („C30/37 · XC4, XF1 · WF“): Festigkeit zuerst. */
const klassenOfKey = (key: string): string[] => key.split(/ · |, /);

/**
 * Positionen, deren Sorte die Festigkeit und alle Klassen aus dem PDF hat, dazu weitere
 * (im PDF steht oft nur „C35/45“). Nichts darf sich widersprechen.
 */
function weitereSorten(index: SuggestIndex, key: string): string[] {
  const [festigkeit, ...rest] = klassenOfKey(key);
  const out: string[] = [];
  for (const [other, ids] of index.sorten) {
    const [own, ...klassen] = klassenOfKey(other);
    if (own === festigkeit && rest.every((klasse) => klassen.includes(klasse))) out.push(...ids);
  }
  return out;
}

/**
 * Betonsorten im Seitentext (Entscheidung 0106). Die Klassen hinter einer Festigkeitsklasse
 * ergeben die Sorte wie im LV (`sorteKeyOf`). Gleiche Sorte mit nur einer Position: diese.
 * Sonst entscheiden eigene Wörter aus dem Kurztext, zuerst davor (Tabellenzeile „Wände
 * Tiefgarage | C30/37 | XC4, XF1, WF“), dann dahinter. Nennt das PDF weniger Klassen als
 * das LV („Außenwände … C35/45“), zählen Sorten mit gleicher Festigkeit und allen genannten
 * Klassen, dann immer nur mit eigenem Wort. Ohne eigenes Wort oder bei mehr als `max`
 * Treffern gibt es keinen Vorschlag.
 */
function findBeton(text: string, index: SuggestIndex, max: number): BetonFound[] {
  const matches = [...text.matchAll(FESTIGKEIT)].filter((match) => istFestigkeitsklasse(match[0]));
  const out: BetonFound[] = [];
  let prevEnd = 0;
  matches.forEach((match, i) => {
    const start = match.index;
    const end = klassenEnde(text, start + match[0].length);
    const nextStart = matches[i + 1]?.index ?? text.length;
    const sentence = sentenceAround(text, start, end);
    const before = { start: Math.max(prevEnd, sentence.start), end: start };
    const after = { start: end, end: Math.min(nextStart, sentence.end) };
    prevEnd = end;
    const klassen = extractBetonklassen(text.slice(start, end).toLowerCase());
    if (klassen.beton === null) return;
    const key = sorteKeyOf(klassen.beton, klassen.expo, klassen.feuchtigkeitsklasse);
    const exact = index.sorten.get(key);
    const candidates = exact ?? weitereSorten(index, key);
    if (candidates.length === 0) return;
    const klasse = { start, end };
    // Nur bei gleicher Sorte reicht eine einzige Position; sonst braucht es ein eigenes Wort.
    if (exact !== undefined && candidates.length === 1) {
      out.push({ id: candidates[0], span: klasse, words: [], key, matches: 1 });
      return;
    }
    const stemsOf = (id: string) => index.words.get(id) ?? [];
    // Je Wort einmal über alle Kandidaten: eigen ist es, wenn genau einer es hat. So bleibt
    // der Aufwand linear, auch bei Sorten mit tausenden Positionen (Review #228).
    const ownIn = (part: Span) => {
      const own = new Map<string, Word[]>();
      for (const word of wordsIn(text.slice(part.start, part.end), part.start)) {
        let hit: string | null = null;
        for (const id of candidates) {
          if (!stemsMatch(stemsOf(id), word)) continue;
          if (hit !== null) {
            hit = null;
            break;
          }
          hit = id;
        }
        if (hit !== null) own.set(hit, [...(own.get(hit) ?? []), word]);
      }
      return [...own].map(([id, words]) => ({ id, own: words }));
    };
    const front = ownIn(before);
    const picked = front.length > 0 ? front : ownIn(after);
    if (picked.length === 0 || picked.length > max) return;
    for (const { id, own } of picked) {
      const first = Math.min(...own.map((word) => word.start));
      const last = Math.max(...own.map((word) => word.end));
      const sorte = index.sorteOf.get(id) ?? key;
      out.push({
        id,
        span: { start: Math.min(first, start), end: Math.max(last, end) },
        words: [...new Set(own.map((word) => word.word))],
        key: sorte,
        matches: index.sorten.get(sorte)?.length ?? candidates.length,
        ...(exact === undefined ? { pdf: key } : {}),
      });
    }
  });
  return out;
}

/**
 * Kurztexte, die wörtlich im Seitentext stehen (Entscheidung 0108). Nur Kurztexte, die
 * genau eine Position hat; an einer Stelle gilt der längste.
 */
function findText(text: string, index: SuggestIndex): Found[] {
  const tokens = tokensOf(text);
  const out: Found[] = [];
  for (let i = 0; i < tokens.length; i++) {
    let best: TextEntry | null = null;
    for (const entry of index.texts.get(tokens[i].text) ?? []) {
      if (best !== null && entry.tokens.length <= best.tokens.length) continue;
      if (entry.tokens.every((token, k) => tokens[i + k]?.text === token)) best = entry;
    }
    if (best === null) continue;
    const last = i + best.tokens.length - 1;
    out.push({ start: tokens[i].start, end: tokens[last].end, id: best.id });
    i = last;
  }
  return out;
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) =>
  a.start < b.end && b.start < a.end;

/**
 * Vorschläge einer Seite (ab 1). OZ zuerst; eine Menge kurz hinter einer OZ gehört zu
 * ihr und erscheint dort zum Vergleich. Andere Mengen werden nur vorgeschlagen, wenn
 * Wert und Einheit genau eine Position im LV treffen oder Wörter aus dem Kurztext
 * zeigen, welche der Positionen mit dieser Menge gemeint sind (`pickAmount`).
 *
 * Ist eine Art per Regel aus, wird trotzdem alles gesucht und nur ihr Ergebnis
 * weggelassen — die übrigen Vorschläge bleiben so, wie wenn sie an wäre.
 */
export function suggestionsInPage(
  text: string,
  index: SuggestIndex,
  page: number,
  lineEnds: readonly number[] = [],
): DocSuggestion[] {
  const ozs = findOz(text, index, new Set(lineEnds));
  const amounts = findAmounts(text, index).filter((item) => !ozs.some((oz) => overlaps(oz, item)));
  const nearOz = index.rules.oz?.nearOz ?? AMOUNT_NEAR_OZ;
  const minInteger = index.rules.menge?.minInteger ?? AMOUNT_MIN_INTEGER;
  const near = new Set<Amount>();
  const out: DocSuggestion[] = [];
  ozs.forEach((oz, i) => {
    const limit = Math.min(oz.end + nearOz, ozs[i + 1]?.start ?? text.length);
    const amount = amounts.find((item) => item.start >= oz.end && item.start < limit);
    const own = index.amountOf.get(oz.id) ?? null;
    let extra: DocSuggestion['amount'];
    if (amount !== undefined) {
      near.add(amount);
      extra = {
        pdf: text.slice(amount.start, amount.end),
        lv: own?.text ?? null,
        same: own?.key === amountKey(amount.value, amount.unit),
      };
    }
    out.push({
      page,
      start: oz.start,
      text: text.slice(oz.start, oz.end),
      id: oz.id,
      source: 'oz',
      ...(extra === undefined ? {} : { amount: extra }),
    });
  });
  // Belegte Stellen: keine Markierung über eine OZ oder einen anderen Vorschlag hinweg.
  const taken: Span[] = [...ozs];
  for (const amount of amounts) {
    if (near.has(amount)) continue;
    if (Number.isInteger(amount.value) && amount.value < minInteger) continue;
    const candidates = index.amountIds.get(amountKey(amount.value, amount.unit));
    if (candidates === undefined) continue;
    const sentence = sentenceAround(text, amount.start, amount.end);
    // Mehrere Mengen im Satz: jede bekommt nur den Satzteil bis zur Nachbarmenge.
    const inSentence = amounts.filter((other) => overlaps(other, sentence));
    const prev = inSentence.filter((other) => other.end <= amount.start).at(-1);
    const next = inSentence.find((other) => other.start >= amount.end);
    const part = {
      start: Math.max(sentence.start, prev?.end ?? sentence.start),
      end: Math.min(sentence.end, next?.start ?? sentence.end),
    };
    const alone = inSentence.length === 1 ? sentence : null;
    for (const pick of pickAmount(text, amount, candidates, part, alone, index)) {
      let spot: Span = pick.span;
      if (taken.some((other) => overlaps(other, spot))) {
        if (taken.some((other) => overlaps(other, amount))) continue;
        spot = amount;
      }
      taken.push(spot);
      out.push({
        page,
        start: spot.start,
        text: text.slice(spot.start, spot.end),
        id: pick.id,
        source: 'menge',
        ...(pick.words.length === 0 ? {} : { words: pick.words }),
      });
    }
  }
  // Regel aus: gar nicht erst suchen.
  const beton = index.rules.beton;
  for (const found of beton === null ? [] : findBeton(text, index, beton.maxPositions)) {
    if (ozs.some((oz) => overlaps(oz, found.span))) continue;
    out.push({
      page,
      start: found.span.start,
      text: text.slice(found.span.start, found.span.end),
      id: found.id,
      source: 'beton',
      sorte: {
        key: found.key,
        matches: found.matches,
        ...(found.pdf === undefined ? {} : { pdf: found.pdf }),
      },
      ...(found.words.length === 0 ? {} : { words: found.words }),
    });
  }
  // Kurztext zuletzt: wo schon ein Vorschlag zur selben Position steht, reicht der eine;
  // kurz hinter ihrer OZ ist er deren Zeile. Regel aus: gar nicht erst suchen.
  const kept = out.filter((item) => index.rules[item.source] !== null);
  for (const found of index.rules.text === null ? [] : findText(text, index)) {
    if (ozs.some((oz) => overlaps(oz, found))) continue;
    const span = (item: DocSuggestion) => ({
      start: item.start,
      end: item.start + item.text.length + (item.source === 'oz' ? nearOz : 0),
    });
    if (kept.some((item) => item.id === found.id && overlaps(span(item), found))) continue;
    kept.push({
      page,
      start: found.start,
      text: text.slice(found.start, found.end),
      id: found.id,
      source: 'text',
    });
  }
  return withSentence(text, kept).sort((a, b) => a.start - b.start);
}

/** Satzanfang an jeden Vorschlag hängen; verdichtet wird erst nach „Nein“ und Schaltern. */
function withSentence(text: string, list: readonly DocSuggestion[]): DocSuggestion[] {
  return list.map((item) => {
    // Von der Mitte aus: ein Vorschlag, der genau am Satzanfang beginnt, gehört sonst
    // scheinbar noch zum Satz davor.
    const middle = item.start + Math.floor(item.text.length / 2);
    return { ...item, sentence: sentenceAround(text, middle, middle).start };
  });
}

/** Je Satz und Position gilt nur der sicherste Vorschlag (Issue #191). */
const SOURCE_RANK: Readonly<Record<LinkSource, number>> = { oz: 0, menge: 1, beton: 2, text: 3 };

export function onePerSentence(list: readonly DocSuggestion[]): DocSuggestion[] {
  const best = new Map<string, DocSuggestion>();
  for (const item of list) {
    const key = `${item.page}:${item.sentence ?? item.start}:${item.id}`;
    const seen = best.get(key);
    if (seen === undefined || SOURCE_RANK[item.source] < SOURCE_RANK[seen.source]) {
      best.set(key, item);
    }
  }
  const keep = new Set(best.values());
  return list.filter((item) => keep.has(item));
}

/** Was in der Positionskarte zum offenen Vorschlag passt (Entscheidung 0108). */
export interface SuggestMatch {
  /** Die OZ stand im Dokument. */
  readonly oz: boolean;
  /** Menge und Einheit stimmen mit dem Dokument überein. */
  readonly amount: boolean;
  /** Stellen in Kurz- und Langtext: Kurztext, gemeinsame Wörter, Betonklassen. */
  readonly terms: readonly string[];
}

/** `shortText` und `longText` der vorgeschlagenen Position, ohne `**`-Auszeichnung. */
export function suggestMatchOf(
  item: DocSuggestion,
  shortText: string,
  longText: string,
): SuggestMatch {
  const terms = new Set<string>();
  if (item.source === 'text') terms.add(shortText);
  const pdfStems = (item.words ?? []).map((word) => stemOf(word.toLowerCase()));
  if (pdfStems.length > 0) {
    for (const word of wordsIn(`${shortText}\n${longText}`)) {
      if (pdfStems.some((stem) => sameWord(stem, word.stem))) terms.add(word.word);
    }
  }
  if (item.sorte !== undefined) {
    for (const klasse of klassenOfKey(item.sorte.pdf ?? item.sorte.key)) terms.add(klasse);
  }
  for (const wert of item.kernVergleich?.kriterien ?? []) terms.add(wert);
  for (const abweichung of item.kernVergleich?.abweichungen ?? []) {
    for (const wert of abweichung.lv) terms.add(wert);
  }
  return {
    oz: item.source === 'oz',
    amount: item.source === 'menge' || item.amount?.same === true,
    terms: [...terms],
  };
}

/** Kennung der markierten Stelle im DOM (`data-suggest`), damit die Leiste an ihr hängt. */
export function suggestionKey(item: DocSuggestion): string {
  return `${item.page}:${item.start}:${item.id}:${item.source}`;
}

/** Gleicher Vorschlag: gleiche Stelle, gleiche Position. */
export function sameSuggestion(a: DocSuggestion, b: DocSuggestion): boolean {
  return a.page === b.page && a.start === b.start && a.id === b.id && a.source === b.source;
}

/** Vorschläge in Lesereihenfolge: Seite, dann Stelle im Text. */
export function orderSuggestions(list: readonly DocSuggestion[]): DocSuggestion[] {
  return [...list].sort((a, b) => a.page - b.page || a.start - b.start);
}

/**
 * Nächster (`step` 1) oder voriger (-1) Vorschlag in `ordered`, ringsum (Issue #191).
 * Ohne aktuellen Vorschlag der erste bzw. letzte; `null`, wenn keiner da ist.
 */
export function stepSuggestion(
  ordered: readonly DocSuggestion[],
  current: DocSuggestion | null,
  step: 1 | -1,
): number | null {
  const count = ordered.length;
  if (count === 0) return null;
  const at = current === null ? -1 : ordered.findIndex((item) => sameSuggestion(item, current));
  if (at < 0) return step === 1 ? 0 : count - 1;
  return (at + step + count) % count;
}
