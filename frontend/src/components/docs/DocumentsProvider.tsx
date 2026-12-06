// Offene Begleitdokumente (Entscheidung 0072). Die PDF-Objekte gehören nicht in den
// Viewer-Zustand, der nur Daten hält — wie die Fenster in WorkspaceProvider. Notizen
// zu den Dokumenten (Anstreichungen, Verknüpfungen) liegen dagegen dort, in
// `annotations.documents`, und werden mit den übrigen Notizen gespeichert.
//
// Mehrere Dokumente können nacheinander offen sein, eines ist vorn. Ein neues LV
// schließt alle: ihre Notizen gehören zum alten LV.
//
// Die PDFs durchsucht die eine Suchleiste (Entscheidung 0103): Treffer je Dokument und der
// gezeigte Treffer liegen hier; PDF-Treffer filtern das LV nie.
//
// Vorschläge zum Verknüpfen (OZ und Mengen, Entscheidung 0080) rechnet ein Worker Seite
// für Seite; hier liegen sie roh, ohne Abgleich mit Notizen — den macht die Anzeige.
// Welche Arten es gibt, sagen die Regeln (0087); welche gezeigt werden, die Notizen.
//
// Dokumentart (Entscheidung 0096): erkannt beim Öffnen aus Name und erster Seite, hier
// als Schätzung; eine Wahl von Hand steht in den Notizen und geht vor.

import { betonSorteOf, OHNE_KLASSE } from '../../lib/beton/sorten';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { pendingSuggestions, shownSuggestions, type DocSpot } from '../../lib/docs/docNotes';
import { aroundOf, docNeedleOf, hitsInKey, type DocHit } from '../../lib/docs/docSearch';
import { searchKeyOf, type SearchKey } from '@core';
import {
  suggestIndexOf,
  type DocSuggestion,
  type LinkSource,
  type SuggestIndex,
  type SuggestPosition,
  type SuggestRules,
} from '../../lib/docs/docSuggest';
import { createSuggester, type Suggester } from '../../lib/docs/suggester';
import { suggestRulesOf } from '../../lib/docs/suggestRules';
import type { PositionIndex } from '../../lib/index/positionIndex';
import { firstPageOf, isPdfFile, openPdf, PdfOpenError, type OpenedPdf } from '../../lib/docs/pdf';
import { takeDocs } from '../../lib/docs/pendingDocs';
import {
  applyKern,
  findKernFundorte,
  kernSuggestions,
  restoredKey,
  type KernPruefung,
  type KernVerworfen,
} from '../../lib/docs/kernPruefung';
import { kindOfDoc, type DocKindOf, type DocSort } from '../../lib/docs/docList';
import { guessDocKind, type DocKind, type DocKindGuess } from '@core';
import { useRules } from '../../state/rules';
import { useViewer, useViewerDispatch } from '../../state/viewer';

/** Sprungziel: Stelle im Dokument; `nonce` macht denselben Sprung wiederholbar. */
export interface DocJump {
  readonly spot: DocSpot;
  readonly nonce: number;
}

export interface DocumentsApi {
  readonly docs: readonly OpenedPdf[];
  readonly active: OpenedPdf | null;
  readonly busy: boolean;
  readonly error: string | null;
  readonly jump: DocJump | null;
  open: (file: File) => Promise<void>;
  /** Öffnet alle PDFs der Liste nacheinander; andere Dateien bleiben liegen. */
  /** Liefert die Zahl der gelesenen PDFs; 0, wenn keines lesbar war. */
  openFiles: (files: readonly File[]) => Promise<number>;
  close: (id: string) => void;
  /** Zeigt dieses PDF zum Lesen (verlässt die Übersicht). */
  activate: (id: string) => void;
  /** Übersicht mit Miniaturen statt eines PDFs zum Lesen (Entscheidung 0094). */
  readonly overview: boolean;
  setOverview: (on: boolean) => void;
  /** Zeigt die Stelle; ist ihr Dokument nicht offen, passiert nichts. */
  jumpTo: (spot: DocSpot) => void;
  /** Der Sprung ist angekommen; ein neu geöffneter Bereich springt nicht noch einmal hin. */
  doneJump: (nonce: number) => void;
  /**
   * Fundstellen der einen Suche (`filter.search`) je offenem Dokument (Entscheidung 0103).
   * Fehlt ein Dokument, läuft die Suche darin noch.
   */
  readonly searchHits: ReadonlyMap<string, readonly DocHit[]>;
  /** Gezeigter Treffer je Dokument (ab 0); fehlt er, ist es der erste. */
  hitIndexOf: (id: string) => number;
  /** Setzt den gezeigten Treffer; `nonce` lässt das Dokument dorthin blättern. */
  setHitIndex: (id: string, index: number) => void;
  /** Zählt bei jedem `setHitIndex` hoch: das Dokument blättert dann zum Treffer. */
  readonly hitNonce: number;
  /** Textinhalt einer Seite (ab 1), wie die Textebene ihn zeigt; zwischengespeichert. */
  pageText: (doc: OpenedPdf, page: number) => Promise<string>;
  /**
   * Vorschläge je offenem Dokument (Entscheidung 0080), noch ohne Notizen abgeglichen. Ist
   * eine Prüfung aus Conocto:core geladen, fehlen verworfene, gültige tragen `kern`.
   */
  readonly suggestions: ReadonlyMap<string, readonly DocSuggestion[]>;
  /** Prüfung aus Conocto:core, nur für diese Sitzung; `null`: keine geladen. */
  readonly kern: KernPruefung | null;
  /** Setzt die Prüfung; eine neue zeigt die Meldung und vergisst „Doch vorschlagen“. */
  setKern: (kern: KernPruefung | null) => void;
  /** Je Dokument, was die Prüfung ausblendet und noch offen ist („Vom Kern verworfen“). */
  readonly kernDropped: ReadonlyMap<string, readonly KernVerworfen[]>;
  /** „Doch vorschlagen“: holt einen verworfenen Vorschlag zurück, nur für diese Sitzung. */
  restoreSuggestion: (doc: string, suggestion: DocSuggestion) => void;
  /** Dokument, dessen Übersicht „Vom Kern verworfen“ offen ist; `null`: keine. */
  readonly kernList: string | null;
  setKernList: (doc: string | null) => void;
  /** Meldung nach dem Laden der Prüfung sichtbar. */
  readonly kernNotice: boolean;
  dismissKernNotice: () => void;
  /** Aus der Meldung: zeigt das PDF mit verworfenen Vorschlägen und öffnet die Übersicht. */
  showKernList: () => void;
  /** Welche Vorschläge gezeigt werden; Standard: alle. Gemerkt in den Notizen des LV. */
  readonly suggest: Readonly<Record<LinkSource, boolean>>;
  setSuggest: (source: LinkSource, on: boolean) => void;
  /** Vorschlag, dessen Leiste gerade offen ist: die Positionskarte markiert, was passt. */
  readonly offered: DocSuggestion | null;
  setOffered: (suggestion: DocSuggestion | null) => void;
  /**
   * Position (Knoten-ID), für die gerade ein Rechenansatz gebildet wird (Entscheidung
   * 0095): Antippen eines Maßes oder einer Messung im Plan hängt es an ihren Ansatz.
   */
  readonly ansatzFor: string | null;
  /** Startet einen Ansatz: zeigt den Bereich „Dokument“ und verlangt einen Plan. */
  setAnsatzFor: (id: string | null) => void;
  /**
   * Ein Ansatz wurde gerade gestartet und braucht einen Plan: das offene
   * PDF zeigt nur seine Pläne, hat es keine, springt der Bereich in die Übersicht.
   */
  readonly planWanted: boolean;
  donePlanWanted: () => void;
  /** Dokumentart eines Dokuments: von Hand gewählt vor erkannt (Entscheidung 0096). */
  kindOf: (id: string) => DocKindOf;
  /** Art von Hand setzen; `null`: zurück auf die erkannte. */
  setKind: (id: string, kind: DocKind | null) => void;
  /** Sortierung von Übersicht und Dokumentliste, für beide dieselbe. */
  readonly docSort: DocSort;
  setDocSort: (sort: DocSort) => void;
}

function* suggestPositions(index: PositionIndex): Generator<SuggestPosition> {
  for (let i = 0; i < index.size; i++) {
    const position = index.positions[i];
    const sorte = betonSorteOf(position);
    yield {
      id: index.nodes[i].id,
      oz: position.oz,
      quantity: position.quantity,
      unit: position.unit,
      shortText: position.shortText,
      // Ohne Festigkeitsklasse gibt es nichts, was im Dokument wörtlich stehen könnte.
      sorte: sorte === OHNE_KLASSE ? null : sorte,
    };
  }
}

const DocumentsContext = createContext<DocumentsApi | null>(null);

const NO_SEARCH_HITS: ReadonlyMap<string, readonly DocHit[]> = new Map();

/** Seitentext wie die Textebene, dazu sein Suchschlüssel (Entscheidung 0103). */
interface PageLines {
  readonly text: string;
  readonly key: SearchKey;
  /** Stellen im Text, an denen eine Zeile endet (für lesbare Ausschnitte). */
  readonly lineEnds: ReadonlySet<number>;
}

const NO_LINES: PageLines = { text: '', key: { key: '', at: [] }, lineEnds: new Set() };

/**
 * Die Stücke von PDF.js ohne Trennzeichen aneinander, wie die Textebene sie zeigt — an
 * diesen Zeichenstellen hängen gespeicherte Stellen. Wo ein Stück eine Zeile beendet
 * (`hasEOL`), merkt sich der Suchschlüssel das Zeilenende, damit ein Trennstrich dort nicht
 * zählt.
 */
function linesOf(items: ReadonlyArray<object>): PageLines {
  let text = '';
  const lineEnds = new Set<number>();
  for (const item of items) {
    if (!('str' in item) || typeof item.str !== 'string') continue;
    text += item.str;
    if ('hasEOL' in item && item.hasEOL === true) lineEnds.add(text.length);
  }
  return { text, key: searchKeyOf(text, lineEnds), lineEnds };
}
const NO_FOUND = { needle: '', hits: NO_SEARCH_HITS };
const NO_SUGGESTIONS: ReadonlyMap<string, readonly DocSuggestion[]> = new Map();
const NO_KEYS: ReadonlySet<string> = new Set();
const ALL_SOURCES = { oz: true, menge: true, beton: true, text: true } as const;

export function DocumentsProvider({ children }: { children: ReactNode }) {
  const { lv, session, index, annotations, filter } = useViewer();
  const { rules } = useRules();
  const dispatch = useViewerDispatch();
  const [docs, setDocs] = useState<OpenedPdf[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offered, setOffered] = useState<DocSuggestion | null>(null);
  const [jump, setJump] = useState<DocJump | null>(null);
  const jumpCount = useRef(0);
  const [ansatzFor, setAnsatzState] = useState<string | null>(null);
  const [planWanted, setPlanWanted] = useState(false);
  const setAnsatzFor = useCallback(
    (id: string | null): void => {
      setAnsatzState(id);
      setPlanWanted(id !== null);
      if (id !== null) dispatch({ type: 'showPane', pane: 'doc' });
    },
    [dispatch],
  );
  const donePlanWanted = useCallback(() => setPlanWanted(false), []);
  const [overview, setOverview] = useState(false);
  const [docSort, setDocSort] = useState<DocSort>('art');
  const [guesses, setGuesses] = useState<ReadonlyMap<string, DocKindGuess>>(new Map());
  const texts = useRef(new Map<string, Promise<PageLines>>());
  // Kennungen der angemeldeten Dokumente, sofort gesetzt: `docsRef` folgt erst nach dem
  // Rendern, zwei kurz nacheinander abgeworfene gleiche PDFs kämen sonst beide durch.
  const openIds = useRef(new Set<string>());
  const loading = useRef(0);
  const docsRef = useRef(docs);
  useEffect(() => {
    docsRef.current = docs;
  }, [docs]);

  // Neues LV oder Startseite: alle Dokumente zu. Als Layout-Effekt, damit `sessionRef`
  // schon beim Anzeigen des neuen LV stimmt: Ein sofort gewähltes PDF galt sonst als
  // „während des Lesens anderes LV geladen“ und verschwand still. Kommt nur ein weiteres
  // LV dazu (Entscheidung 0110), bleibt die Sitzung und die PDFs bleiben offen.
  const [kern, setKernState] = useState<KernPruefung | null>(null);
  // „Doch vorschlagen“ (`restoredKey`): nur Sitzung, gilt nur für diese Prüfung.
  const [restored, setRestored] = useState<ReadonlySet<string>>(NO_KEYS);
  const [kernList, setKernList] = useState<string | null>(null);
  const [kernNotice, setKernNotice] = useState(false);
  const setKern = useCallback((next: KernPruefung | null): void => {
    setKernState(next);
    setRestored(NO_KEYS);
    setKernList(null);
    setKernNotice(next !== null);
  }, []);
  const dismissKernNotice = useCallback(() => setKernNotice(false), []);
  const restoreSuggestion = useCallback((doc: string, suggestion: DocSuggestion): void => {
    setRestored((current) => new Set([...current, restoredKey(doc, suggestion)]));
  }, []);
  const sessionRef = useRef(session);
  useLayoutEffect(() => {
    if (sessionRef.current === session) return;
    sessionRef.current = session;
    for (const doc of docsRef.current) void doc.pdf.loadingTask.destroy();
    texts.current.clear();
    openIds.current.clear();
    setDocs([]);
    setActiveId(null);
    setJump(null);
    setError(null);
    setAnsatzState(null);
    setPlanWanted(false);
    setOverview(false);
    setGuesses(new Map());
    setKern(null);
  }, [session, setKern]);
  useEffect(
    () => () => {
      for (const doc of docsRef.current) void doc.pdf.loadingTask.destroy();
    },
    [],
  );

  /** Liest ein PDF und meldet es an; gibt die Fehlermeldung zurück oder `null`. */
  const load = useCallback(
    async (file: File): Promise<string | null> => {
      loading.current += 1;
      setBusy(true);
      // Bereich gleich zeigen: Wer ein PDF wählt, sieht dort, dass es lädt — oder
      // warum es nicht geht.
      dispatch({ type: 'showPane', pane: 'doc' });
      const startSession = sessionRef.current;
      try {
        const opened = await openPdf(file);
        // Während des Lesens ein anderes LV geladen: Das PDF gehört nicht mehr dazu.
        if (sessionRef.current !== startSession) {
          void opened.pdf.loadingTask.destroy();
          return null;
        }
        if (openIds.current.has(opened.id)) {
          // Schon offen: nur nach vorn holen, nicht doppelt anmelden oder zählen.
          void opened.pdf.loadingTask.destroy();
        } else {
          openIds.current.add(opened.id);
          dispatch({
            type: 'docRegister',
            doc: opened.id,
            name: opened.name,
            pages: opened.pdf.numPages,
          });
          setDocs((current) => [...current, opened]);
          void firstPageOf(opened.pdf).then((first) => {
            const guess = guessDocKind(opened.name, first);
            setGuesses((current) => new Map(current).set(opened.id, guess));
          });
        }
        setActiveId(opened.id);
        return null;
      } catch (caught) {
        return caught instanceof PdfOpenError ? caught.message : 'Das PDF lässt sich nicht öffnen.';
      } finally {
        loading.current -= 1;
        if (loading.current === 0) setBusy(false);
      }
    },
    [dispatch],
  );

  const open = useCallback(
    async (file: File): Promise<void> => {
      setError(null);
      setOverview(false);
      setError(await load(file));
    },
    [load],
  );

  // Mehrere PDFs: Fehler sammeln und am Ende zusammen zeigen — sonst löschte das nächste,
  // lesbare PDF die Meldung zum vorigen.
  const openFiles = useCallback(
    async (files: readonly File[]): Promise<number> => {
      const pdfs = files.filter(isPdfFile);
      if (pdfs.length === 0) return 0;
      setError(null);
      const failed: { name: string; message: string }[] = [];
      for (const file of pdfs) {
        const message = await load(file);
        if (message !== null) failed.push({ name: file.name, message });
      }
      // Mehrere auf einmal: erst die Übersicht, damit man sieht, was alles da ist.
      const read = pdfs.length - failed.length;
      setOverview(read > 1);
      if (failed.length === 0) return read;
      setError(
        pdfs.length === 1
          ? failed[0].message
          : `${failed.length} von ${pdfs.length} PDFs nicht lesbar: ${failed
              .map((entry) => entry.name)
              .join(', ')}`,
      );
      return read;
    },
    [load],
  );

  // PDFs, die mit dem LV gekommen sind (Demo-Projekt, Entscheidung 0100), gleich öffnen —
  // nach dem Rendern, nicht mitten im Effekt.
  useEffect(() => {
    if (lv === null) return;
    const files = takeDocs(lv);
    if (files.length > 0) queueMicrotask(() => void openFiles(files));
  }, [lv, openFiles]);

  const close = useCallback((id: string): void => {
    const doc = docsRef.current.find((entry) => entry.id === id);
    if (doc === undefined) return;
    void doc.pdf.loadingTask.destroy();
    for (const key of [...texts.current.keys()]) {
      if (key.startsWith(`${id}:`)) texts.current.delete(key);
    }
    openIds.current.delete(id);
    setDocs((current) => current.filter((entry) => entry.id !== id));
    setActiveId((current) => (current === id ? null : current));
  }, []);

  const activate = useCallback((id: string): void => {
    setActiveId(id);
    setOverview(false);
  }, []);

  const jumpTo = useCallback(
    (spot: DocSpot): void => {
      if (!docsRef.current.some((doc) => doc.id === spot.doc)) return;
      setActiveId(spot.doc);
      setOverview(false);
      jumpCount.current += 1;
      setJump({ spot, nonce: jumpCount.current });
      dispatch({ type: 'showPane', pane: 'doc' });
    },
    [dispatch],
  );
  const doneJump = useCallback((nonce: number): void => {
    setJump((current) => (current?.nonce === nonce ? null : current));
  }, []);

  // Seitentext samt Zeilenenden und Suchschlüssel, je Seite einmal gelesen.
  const pageLines = useCallback((doc: OpenedPdf, page: number): Promise<PageLines> => {
    const key = `${doc.id}:${page}`;
    let lines = texts.current.get(key);
    if (lines === undefined) {
      lines = doc.pdf
        .getPage(page)
        .then((proxy) => proxy.getTextContent())
        .then((content) => linesOf(content.items))
        .catch(() => {
          // Defekte Seite oder Dokument geschlossen: ohne Text weiter, später neu versuchen.
          texts.current.delete(key);
          return NO_LINES;
        });
      texts.current.set(key, lines);
    }
    return lines;
  }, []);

  const pageText = useCallback(
    (doc: OpenedPdf, page: number): Promise<string> =>
      pageLines(doc, page).then((lines) => lines.text),
    [pageLines],
  );

  // Die PDF-Suche läuft durch alle offenen PDFs — Seite für Seite, abbrechbar, kurz
  // gesammelt, damit nicht jeder Tastendruck sofort alle Seiten liest. Die anderen PDFs
  // braucht die Zählung neben dem Suchfeld.
  const needle = docNeedleOf(filter.search);
  const [found, setFound] = useState<{
    needle: string;
    hits: ReadonlyMap<string, readonly DocHit[]>;
  }>(NO_FOUND);
  useEffect(() => {
    if (needle === '' || docs.length === 0) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        const hits = new Map<string, readonly DocHit[]>();
        for (const doc of docs) {
          const list: DocHit[] = [];
          for (let page = 1; page <= doc.pdf.numPages; page++) {
            const lines = await pageLines(doc, page);
            if (!alive) return;
            for (const hit of hitsInKey(lines.key, lines.text, needle, page)) {
              list.push({ ...hit, around: aroundOf(lines.text, hit, lines.lineEnds) });
            }
          }
          hits.set(doc.id, list);
          // Je fertigem Dokument zeigen: ein dickes Gutachten hält die anderen nicht auf.
          // Kommt nur ein Dokument dazu, bleiben die Zahlen der übrigen stehen.
          setFound((prev) => ({
            needle,
            hits: new Map([...(prev.needle === needle ? prev.hits : []), ...hits]),
          }));
        }
      })();
    }, 120);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [needle, docs, pageLines]);
  const searchHits = needle !== '' && found.needle === needle ? found.hits : NO_SEARCH_HITS;

  // Gezeigter Treffer je Dokument; ein neuer Begriff fängt überall beim ersten an.
  const [cursor, setCursor] = useState<{ needle: string; at: ReadonlyMap<string, number> }>({
    needle: '',
    at: new Map(),
  });
  const [hitNonce, setHitNonce] = useState(0);
  const hitIndexOf = useCallback(
    (id: string): number => (cursor.needle === needle ? (cursor.at.get(id) ?? 0) : 0),
    [cursor, needle],
  );
  const setHitIndex = useCallback(
    (id: string, at: number): void => {
      setCursor((prev) => ({
        needle,
        at: new Map([...(prev.needle === needle ? prev.at : []), [id, at]]),
      }));
      setHitNonce((value) => value + 1);
    },
    [needle],
  );

  // Vorschläge: einmal je LV ein Verzeichnis, dann je Dokument alle Seiten im Worker.
  const shown = shownSuggestions(annotations.documents);
  const { oz: ozShown, menge: mengeShown, beton: betonShown, text: textShown } = shown;
  const suggest = useMemo(
    () => ({ oz: ozShown, menge: mengeShown, beton: betonShown, text: textShown }),
    [ozShown, mengeShown, betonShown, textShown],
  );
  const setSuggest = useCallback(
    (source: LinkSource, on: boolean): void => dispatch({ type: 'docSuggest', source, on }),
    [dispatch],
  );
  // Als Text verglichen: `rules` ist nach jeder Änderung an eigenen Regeln neu.
  const suggestRulesKey = JSON.stringify(suggestRulesOf(rules));
  const suggestIndex = useMemo(
    () => suggestIndexOf(suggestPositions(index), JSON.parse(suggestRulesKey) as SuggestRules),
    [index, suggestRulesKey],
  );
  // Nur an den Regeln, nicht an den Schaltern: Die Schalter zählen die Vorschläge und
  // blieben sonst weg, wenn beide aus sind — gemerkt in den Notizen, also dauerhaft.
  const wanted =
    suggestIndex.rules.oz !== null ||
    suggestIndex.rules.menge !== null ||
    suggestIndex.rules.beton !== null;
  const [suggested, setSuggested] = useState<{
    index: SuggestIndex | null;
    byDoc: ReadonlyMap<string, readonly DocSuggestion[]>;
  }>({ index: null, byDoc: NO_SUGGESTIONS });
  // Fertige Seiten je Verzeichnis: Wird die Rechnung unterbrochen (zweites PDF geöffnet
  // oder geschlossen), geht sie dort weiter, wo sie war.
  const pagesFor = useRef<{
    index: SuggestIndex | null;
    pages: Map<string, readonly DocSuggestion[]>;
  }>({ index: null, pages: new Map() });
  useEffect(() => {
    if (!wanted || index.size === 0) return;
    if (pagesFor.current.index !== suggestIndex) {
      pagesFor.current = { index: suggestIndex, pages: new Map() };
    }
    const cache = pagesFor.current.pages;
    // Geschlossene Dokumente: ihre Vorschläge und Seiten fallen weg.
    const open = new Set(docs.map((doc) => doc.id));
    for (const key of [...cache.keys()]) {
      if (!open.has(key.slice(0, key.indexOf(':')))) cache.delete(key);
    }
    // Worker erst, wenn eine Seite fehlt — sind alle zwischengespeichert, braucht es keinen.
    let suggester: Suggester | null = null;
    let alive = true;
    // `pageText` und `suggester.page` werfen nicht: defekte Seiten liefern leeren Text.
    void (async () => {
      for (const doc of docs) {
        const list: DocSuggestion[] = [];
        for (let page = 1; page <= doc.pdf.numPages; page++) {
          const key = `${doc.id}:${page}`;
          let found = cache.get(key);
          if (found === undefined) {
            const lines = await pageLines(doc, page);
            if (!alive) return;
            suggester ??= createSuggester(suggestIndex);
            found = await suggester.page(lines.text, page, [...lines.lineEnds]);
            if (!alive) return;
            cache.set(key, found);
          }
          list.push(...found);
        }
        setSuggested((prev) => ({
          index: suggestIndex,
          byDoc: new Map([
            ...[...(prev.index === suggestIndex ? prev.byDoc : [])].filter(([id]) => open.has(id)),
            [doc.id, list],
          ]),
        }));
      }
    })();
    return () => {
      alive = false;
      suggester?.dispose();
    };
  }, [wanted, docs, index, suggestIndex, pageLines]);
  const hashOf = useMemo(() => {
    const out = new Map<string, string>();
    for (let i = 0; i < index.size; i++) out.set(index.nodes[i].id, index.positions[i].hashes.id);
    return out;
  }, [index]);
  // LV der Prüfung geschlossen (Entscheidung 0110): die Prüfung gilt nicht mehr.
  const lvIds = (lv?.files ?? []).flatMap((file) => (file.fileId === null ? [] : [file.fileId]));
  const kernFits = kern?.lv == null || lvIds.length === 0 || lvIds.includes(kern.lv);
  // Beim Rendern zurückgesetzt statt im Effekt: kommt das LV wieder dazu, wirkt die alte
  // Prüfung nicht still wieder.
  if (kern !== null && !kernFits) setKern(null);
  const activeKern = kernFits ? kern : null;
  const raw = wanted && suggested.index === suggestIndex ? suggested.byDoc : NO_SUGGESTIONS;
  // Eigene Vorschläge des Kerns: nur ihren Text auf der Seite wiederfinden, nichts berechnen.
  const nodeOf = useMemo(() => {
    const out = new Map<string, string>();
    for (const [id, hash] of hashOf) if (!out.has(hash)) out.set(hash, id);
    return out;
  }, [hashOf]);
  const [eigene, setEigene] = useState<{
    kern: KernPruefung | null;
    byDoc: ReadonlyMap<string, readonly DocSuggestion[]>;
  }>({ kern: null, byDoc: NO_SUGGESTIONS });
  useEffect(() => {
    if (activeKern === null || activeKern.eigene.length === 0) return;
    let alive = true;
    void (async () => {
      const byDoc = new Map<string, readonly DocSuggestion[]>();
      for (const doc of docs) {
        const items = activeKern.eigene.filter((item) => item.doc === doc.id);
        const pages = [...new Set(items.map((item) => item.page))].sort((a, b) => a - b);
        const list: DocSuggestion[] = [];
        for (const page of pages) {
          if (page < 1 || page > doc.pdf.numPages) continue;
          const lines = await pageLines(doc, page);
          if (!alive) return;
          const here = items.filter((item) => item.page === page);
          list.push(...kernSuggestions(findKernFundorte(lines.text, here), nodeOf));
        }
        if (list.length > 0) byDoc.set(doc.id, list);
      }
      setEigene({ kern: activeKern, byDoc });
    })();
    return () => {
      alive = false;
    };
  }, [activeKern, docs, nodeOf, pageLines]);
  const eigeneByDoc = eigene.kern === activeKern ? eigene.byDoc : NO_SUGGESTIONS;
  const { suggestions, dropped } = useMemo(
    () => applyKern(raw, activeKern, hashOf, restored, eigeneByDoc),
    [raw, activeKern, hashOf, restored, eigeneByDoc],
  );

  const documents = annotations.documents;
  // Nur, was noch offen ist: abgelehnte oder schon verknüpfte Stellen zeigt die Übersicht nicht.
  const kernDropped = useMemo(() => {
    const out = new Map<string, readonly KernVerworfen[]>();
    for (const [doc, items] of dropped) {
      const open = items.filter(
        (item) => pendingSuggestions(documents, doc, [item.suggestion], ALL_SOURCES).length > 0,
      );
      if (open.length > 0) out.set(doc, open);
    }
    return out;
  }, [dropped, documents]);
  const kindOf = useCallback(
    (id: string): DocKindOf => kindOfDoc(id, documents, guesses),
    [documents, guesses],
  );
  const setKind = useCallback(
    (id: string, kind: DocKind | null): void => dispatch({ type: 'docKind', doc: id, kind }),
    [dispatch],
  );

  const active = docs.find((doc) => doc.id === activeId) ?? docs.at(-1) ?? null;
  const showKernList = useCallback((): void => {
    const target =
      active !== null && kernDropped.has(active.id)
        ? active.id
        : ([...kernDropped.keys()].find((id) => docs.some((doc) => doc.id === id)) ?? null);
    setKernNotice(false);
    if (target === null) return;
    setActiveId(target);
    setOverview(false);
    setKernList(target);
    dispatch({ type: 'showPane', pane: 'doc' });
  }, [active, kernDropped, docs, dispatch]);
  const api = useMemo<DocumentsApi>(
    () => ({
      docs,
      active,
      busy,
      error,
      jump,
      open,
      openFiles,
      close,
      activate,
      overview,
      setOverview,
      jumpTo,
      doneJump,
      searchHits,
      hitIndexOf,
      setHitIndex,
      hitNonce,
      pageText,
      suggestions,
      kern: activeKern,
      setKern,
      kernDropped,
      restoreSuggestion,
      kernList,
      setKernList,
      kernNotice: kernNotice && activeKern !== null,
      dismissKernNotice,
      showKernList,
      suggest,
      setSuggest,
      offered,
      setOffered,
      ansatzFor,
      setAnsatzFor,
      planWanted,
      donePlanWanted,
      kindOf,
      setKind,
      docSort,
      setDocSort,
    }),
    [
      docs,
      active,
      busy,
      error,
      jump,
      open,
      openFiles,
      close,
      activate,
      overview,
      setOverview,
      jumpTo,
      doneJump,
      searchHits,
      hitIndexOf,
      setHitIndex,
      hitNonce,
      pageText,
      suggestions,
      activeKern,
      setKern,
      kernDropped,
      restoreSuggestion,
      kernList,
      kernNotice,
      dismissKernNotice,
      showKernList,
      suggest,
      setSuggest,
      offered,
      ansatzFor,
      setAnsatzFor,
      planWanted,
      donePlanWanted,
      kindOf,
      setKind,
      docSort,
      setDocSort,
    ],
  );
  return <DocumentsContext.Provider value={api}>{children}</DocumentsContext.Provider>;
}

export function useDocuments(): DocumentsApi {
  const api = useContext(DocumentsContext);
  if (api === null) throw new Error('useDocuments braucht einen DocumentsProvider');
  return api;
}

/** Wie `useDocuments`, aber `null` ohne Provider — für Teile, die auch allein stehen. */
export function useOptionalDocuments(): DocumentsApi | null {
  return useContext(DocumentsContext);
}
