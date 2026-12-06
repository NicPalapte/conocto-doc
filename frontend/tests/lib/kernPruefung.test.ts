// Prüfung der Vorschläge durch Conocto:core (Datei `conocto-kern-pruefung-v1`).
// Alle Dokumente, Texte und Positionen sind erfunden.

import { describe, expect, it } from 'vitest';
import { suggestMatchOf, type DocSuggestion } from '../../src/lib/docs/docSuggest';
import {
  applyKern,
  findKernFundorte,
  kernSuggestions,
  kernWertName,
  quoteAround,
  kernKey,
  KernFileError,
  readKernPruefung,
  restoredKey,
} from '../../src/lib/docs/kernPruefung';

const DOK = 'dok000000001';
const HASH = new Map([
  ['n1', 'h1'],
  ['n2', 'h2'],
  ['n3', 'h3'],
]);

function oz(page: number, start: number, text: string, id: string): DocSuggestion {
  return { page, start, text, id, source: 'oz' };
}

function datei(vorschlaege: object[], extra: object = {}): string {
  return JSON.stringify({
    schema: 'conocto-kern-pruefung-v1',
    erzeugt: '2026-12-02T23:00:00+00:00',
    producer: 'kern-pruefung@1',
    lv: 'lv0000000001',
    regeln: ['pdf-oz'],
    dokumente: [{ id: DOK, name: 'a.pdf' }],
    vorschlaege,
    ...extra,
  });
}

function v(seite: number, text: string, position: string, status: string, nr = 0): object {
  return { regel: 'pdf-oz', dokument: DOK, seite, text, position, nr, status, grund: null };
}

describe('readKernPruefung', () => {
  it('liest Stellen, Zählung und geprüfte Arten', () => {
    const kern = readKernPruefung(
      datei([
        v(1, '01.02.0030', 'h1', 'gueltig', 1),
        v(1, '01.02.0030', 'h1', 'verworfen', 0),
        v(2, '1.2', 'h3', 'verworfen'),
      ]),
    );
    expect([...kern.sources]).toEqual(['oz']);
    const urteile = kern.byKey.get(kernKey(DOK, 1, '01.02.\n0030', 'h1')) ?? [];
    expect(urteile.map((urteil) => urteil.status)).toEqual(['verworfen', 'gueltig']);
    expect([kern.gueltig, kern.verworfen]).toEqual([1, 2]);
    expect(kern.lv).toBe('lv0000000001');
  });

  it('liest Grund und Begründung; Unbekanntes und Leeres wird null', () => {
    const kern = readKernPruefung(
      datei([
        { ...v(1, '1.2', 'h3', 'verworfen'), grund: 'kapitel', begruendung: ' ist ein Kapitel ' },
        { ...v(2, '1.2', 'h3', 'verworfen'), grund: 'erfunden', begruendung: '  ' },
        { ...v(3, '1.2', 'h3', 'verworfen'), grund: 'toString' },
      ]),
    );
    const at = (seite: number) => kern.byKey.get(kernKey(DOK, seite, '1.2', 'h3'))?.[0];
    expect(at(1)).toEqual({
      status: 'verworfen',
      grund: 'kapitel',
      begruendung: 'ist ein Kapitel',
    });
    expect(at(2)).toEqual({ status: 'verworfen', grund: null, begruendung: null });
    expect(at(3)?.grund).toBeNull();
  });

  it('lehnt fremde und kaputte Dateien mit Meldung ab', () => {
    expect(() => readKernPruefung('{')).toThrow(KernFileError);
    expect(() => readKernPruefung('{"schema":"conocto-graph-v2"}')).toThrow(
      'keine Prüfung aus Conocto:core',
    );
    expect(() => readKernPruefung('{"art":"conocto-arbeitsstand","version":5}')).toThrow(
      'Arbeitsstand laden',
    );
  });

  it('überspringt unbekannte Regeln und unvollständige Einträge', () => {
    const kern = readKernPruefung(
      datei([{ ...v(1, '5', 'h1', 'gueltig'), regel: 'pdf-menge' }, { regel: 'pdf-oz' }]),
    );
    expect(kern.byKey.size).toBe(0);
  });

  it('nimmt die Regel auch aus den Einträgen; ohne bekannte Regel eine Meldung', () => {
    const kern = readKernPruefung(datei([v(1, '01.02.0030', 'h1', 'gueltig')], { regeln: [] }));
    expect([...kern.sources]).toEqual(['oz']);
    expect(() => readKernPruefung(datei([], { regeln: ['pdf-menge'] }))).toThrow(
      'keine Regel, die Doc kennt',
    );
  });
});

describe('applyKern', () => {
  const kern = readKernPruefung(
    datei([
      v(1, '01.02.0030', 'h1', 'gueltig'),
      v(1, '01.02.0040', 'h2', 'verworfen'),
      v(2, '1.2', 'h3', 'verworfen', 0),
      v(2, '1.2', 'h3', 'gueltig', 1),
    ]),
  );

  it('blendet Verworfenes aus, liefert es mit Grund und markiert Gültiges', () => {
    const list = [oz(1, 10, '01.02.\n0030', 'n1'), oz(1, 40, '01.02.0040', 'n2')];
    const out = applyKern(new Map([[DOK, list]]), kern, HASH);
    expect(out.suggestions.get(DOK)).toEqual([{ ...list[0], kern: 'gueltig' }]);
    expect(out.dropped.get(DOK)).toEqual([{ suggestion: list[1], grund: null, begruendung: null }]);
  });

  it('liefert nur, was tatsächlich ausgeblendet ist, in Lesereihenfolge', () => {
    const mit = readKernPruefung(
      datei([
        { ...v(2, '01.02.0040', 'h2', 'verworfen'), grund: 'datum' },
        { ...v(1, '01.02.0040', 'h2', 'verworfen'), grund: 'norm', begruendung: 'Norm X' },
        v(3, '01.02.0040', 'h2', 'verworfen'),
        v(3, '01.02.0040', 'h2', 'gueltig', 1),
      ]),
    );
    const list = [
      oz(2, 5, '01.02.0040', 'n2'),
      oz(1, 7, '01.02.0040', 'n2'),
      oz(3, 1, '01.02.0040', 'n2'),
      oz(3, 9, '01.02.0040', 'n2'),
    ];
    const out = applyKern(new Map([[DOK, list]]), mit, HASH);
    expect(out.dropped.get(DOK)?.map((item) => [item.suggestion.page, item.grund])).toEqual([
      [1, 'norm'],
      [2, 'datum'],
    ]);
    expect(out.dropped.get(DOK)?.[0].begruendung).toBe('Norm X');
    expect(out.suggestions.get(DOK)).toEqual([list[2], list[3]]);
  });

  it('„Doch vorschlagen“: zurückgeholte bleiben stehen, ohne Urteil des Kerns', () => {
    const list = [oz(1, 40, '01.02.0040', 'n2')];
    const restored = new Set([restoredKey(DOK, list[0])]);
    const out = applyKern(new Map([[DOK, list]]), kern, HASH, restored);
    expect(out.suggestions.get(DOK)).toEqual(list);
    expect(out.dropped.has(DOK)).toBe(false);
  });

  it('„Doch vorschlagen“ gilt nur für das PDF, in dem es gewählt wurde', () => {
    const list = [oz(1, 40, '01.02.0040', 'n2')];
    const restored = new Set([restoredKey('anderes-pdf', list[0])]);
    const out = applyKern(new Map([[DOK, list]]), kern, HASH, restored);
    expect(out.suggestions.get(DOK)).toEqual([]);
    expect(out.dropped.get(DOK)).toHaveLength(1);
  });

  it('lässt gleiche Treffer einer Seite unberührt, wenn der Kern uneinig ist', () => {
    const list = [oz(2, 5, '1.2', 'n3'), oz(2, 50, '1.2', 'n3')];
    expect(applyKern(new Map([[DOK, list]]), kern, HASH).suggestions.get(DOK)).toEqual(list);
  });

  it('lässt Treffer unberührt, wenn Doc mehr oder weniger findet als der Kern', () => {
    const einig = readKernPruefung(datei([v(1, '01.02.0040', 'h2', 'verworfen')]));
    const list = [oz(1, 40, '01.02.0040', 'n2'), oz(1, 90, '01.02.0040', 'n2')];
    expect(applyKern(new Map([[DOK, list]]), einig, HASH).suggestions.get(DOK)).toEqual(list);
  });

  it('kennt Dokumente auch ohne Liste `dokumente`', () => {
    const ohne = readKernPruefung(
      datei([v(1, '01.02.0040', 'h2', 'verworfen')], { dokumente: [] }),
    );
    const list = [oz(1, 40, '01.02.0040', 'n2')];
    expect(applyKern(new Map([[DOK, list]]), ohne, HASH).suggestions.get(DOK)).toEqual([]);
  });

  it('lässt Unbekanntes, andere Arten und andere Dokumente unberührt', () => {
    const fremd = oz(1, 0, '9.9', 'n1');
    const menge: DocSuggestion = {
      page: 1,
      start: 40,
      text: '01.02.0040',
      id: 'n2',
      source: 'menge',
    };
    const byDoc = new Map([
      [DOK, [fremd, menge]],
      ['anderes00001', [oz(1, 40, '01.02.0040', 'n2')]],
    ]);
    const out = applyKern(byDoc, kern, HASH).suggestions;
    expect(out.get(DOK)).toEqual([fremd, menge]);
    expect(out.get('anderes00001')).toEqual(byDoc.get('anderes00001'));
  });

  it('ohne Kern-Datei bleibt alles gleich', () => {
    const byDoc = new Map([[DOK, [oz(1, 40, '01.02.0040', 'n2')]]]);
    const out = applyKern(byDoc, null, HASH);
    expect(out.suggestions).toBe(byDoc);
    expect(out.dropped.size).toBe(0);
  });
});

/** Eigener Vorschlag des Kerns wie aus `als_vorschlaege` (conocto-core, erfundene Werte). */
function eigen(seite: number, text: string, position: string, vergleich: object, nr = 0): object {
  return {
    stelle: `stelle:${position}${seite}`,
    nr,
    regel: 'wissen-beton',
    dokument: DOK,
    seite,
    text,
    position,
    status: 'gueltig',
    grund: null,
    fundstelle: `fundstelle:${DOK}:1`,
    begruendung: 'C30/37, XC4 gleich; Bauteil „Bodenplatte“',
    herkunft: 'kern',
    vergleich,
  };
}

const GLEICH = {
  ergebnis: 'gleich',
  merkmale: [
    { merkmal: 'festigkeitsklasse', art: 'gleich', dokument: ['c30-37'], lv: ['c30-37'] },
    { merkmal: 'expositionsklasse', art: 'gleich', dokument: ['xc4'], lv: ['xc4'] },
  ],
  signale: ['bauteil'],
  rang: 1,
  zitat_lv: 'Bodenplatte aus Beton C30/37, XC4',
  wie_doc: true,
};

const ABWEICHEND = {
  ergebnis: 'weicht_ab',
  merkmale: [
    { merkmal: 'festigkeitsklasse', art: 'weicht_ab', dokument: ['c30-37'], lv: ['c25-30'] },
    { merkmal: 'expositionsklasse', art: 'mehr', dokument: ['xc4', 'xf1'], lv: ['xc4'] },
  ],
  signale: ['bauteil'],
  rang: 1,
  zitat_lv: 'Bodenplatte C25/30 XC4',
  wie_doc: false,
};

describe('eigene Vorschläge des Kerns', () => {
  it('liest sie mit Vergleich in Anzeigenamen, getrennt von der Prüfung', () => {
    const kern = readKernPruefung(
      datei([
        v(1, '1.2', 'h3', 'gueltig'),
        eigen(1, 'Beton C30/37, XC4', 'h1', GLEICH),
        eigen(2, 'Beton C30/37 XC4 XF1', 'h2', ABWEICHEND),
      ]),
    );
    expect([kern.gueltig, kern.verworfen]).toEqual([1, 0]);
    expect(kern.eigene).toHaveLength(2);
    expect(kern.eigene[0].vergleich).toEqual({
      ergebnis: 'gleich',
      begruendung: 'C30/37, XC4 gleich; Bauteil „Bodenplatte“',
      zitatPdf: 'Beton C30/37, XC4',
      zitatLv: 'Bodenplatte aus Beton C30/37, XC4',
      kriterien: ['C30/37', 'XC4'],
      abweichungen: [],
    });
    expect(kern.eigene[1].vergleich.kriterien).toEqual(['XC4']);
    expect(kern.eigene[1].vergleich.abweichungen).toEqual([
      { merkmal: 'Festigkeitsklasse', pdf: ['C30/37'], lv: ['C25/30'] },
    ]);
  });

  it('überspringt unvollständige Einträge; eigene allein reichen für eine Datei', () => {
    const kern = readKernPruefung(
      datei(
        [
          eigen(1, 'C30/37', 'h1', GLEICH),
          eigen(1, 'C30/37', 'h1', { ...GLEICH, ergebnis: 'aehnlich' }),
          { ...(eigen(1, 'C30/37', 'h1', GLEICH) as Record<string, unknown>), seite: '1' },
          { ...(eigen(1, 'C30/37', 'h1', GLEICH) as Record<string, unknown>), herkunft: 'doc' },
        ],
        { regeln: ['wissen-beton'] },
      ),
    );
    expect(kern.eigene).toHaveLength(1);
    expect(kern.sources.size).toBe(0);
    expect(kern.docs.has(DOK)).toBe(true);
  });

  it('kürzt Auszüge bis kurz vor das Fundkriterium', () => {
    const lang = 'Die Außenwände im Untergeschoss des Gebäudes erhalten Ortbeton C35/45.';
    expect(quoteAround(lang, ['C35/45'])).toBe('… Gebäudes erhalten Ortbeton C35/45.');
    expect(quoteAround(lang, ['XC4'])).toBe(lang);
    expect(quoteAround('Beton C35/45', ['C35/45'])).toBe('Beton C35/45');
  });

  it('macht aus Katalog-IDs Klassen, Unbekanntes bleibt', () => {
    expect(
      ['c30-37', 'lc30-33', 'xc4', 'wf', 'f3', 'cl-0-20', 'gk-16', 'uek2', 'wu-beton'].map(
        kernWertName,
      ),
    ).toEqual(['C30/37', 'LC30/33', 'XC4', 'WF', 'F3', 'Cl 0,20', '16 mm', 'ÜK 2', 'WU']);
    expect(kernWertName('konsistenz-c2')).toBe('C2');
    expect(kernWertName('art-normalbeton')).toBe('art-normalbeton');
  });

  const kern = readKernPruefung(
    datei([
      eigen(1, 'Beton C30/37, XC4', 'h1', GLEICH, 0),
      eigen(1, 'Beton C30/37, XC4', 'h1', GLEICH, 1),
      eigen(1, 'C25/30', 'h2', GLEICH),
    ]),
  );

  it('findet den Text auf der Seite, auch mit anderem Leerraum', () => {
    const text = 'Bodenplatte aus Beton C30/\n37, XC4. Wände aus Beton C30/37,XC4.';
    const orte = findKernFundorte(text, kern.eigene);
    expect(orte.map((ort) => [ort.item.nr, ort.start, ort.text])).toEqual([
      [0, 16, 'Beton C30/\n37, XC4'],
      [1, 46, 'Beton C30/37,XC4'],
    ]);
  });

  it('lässt Text weg, der öfter oder seltener steht als beim Kern', () => {
    expect(findKernFundorte('Beton C30/37, XC4 und sonst nichts', kern.eigene)).toEqual([]);
    expect(findKernFundorte('C25/30 und C25/30', kern.eigene)).toEqual([]);
  });

  it('wird zum Beton-Vorschlag der Position, ohne Knoten keiner', () => {
    const orte = findKernFundorte('C25/30 hier', kern.eigene);
    const nodeOf = new Map([['h2', 'n2']]);
    expect(kernSuggestions(orte, nodeOf)).toEqual([
      {
        page: 1,
        start: 0,
        text: 'C25/30',
        id: 'n2',
        source: 'beton',
        kernVergleich: kern.eigene[2].vergleich,
      },
    ]);
    expect(kernSuggestions(orte, new Map())).toEqual([]);
  });

  it('ersetzt gleiche Doc-Treffer und ordnet nach Stelle', () => {
    const own = kernSuggestions(
      findKernFundorte('x C25/30 hier', kern.eigene),
      new Map([['h2', 'n2']]),
    );
    const docBeton: DocSuggestion = {
      page: 1,
      start: 2,
      text: 'C25/30',
      id: 'n2',
      source: 'beton',
    };
    const andere: DocSuggestion = { ...docBeton, id: 'n3' };
    const vorher = oz(1, 0, '1.2', 'n1');
    const byDoc = new Map([[DOK, [vorher, docBeton, andere]]]);
    const out = applyKern(byDoc, kern, HASH, undefined, new Map([[DOK, own]]));
    expect(out.suggestions.get(DOK)).toEqual([vorher, andere, own[0]]);
  });

  it('zeigt eigene auch, wenn Doc im PDF nichts findet', () => {
    const own = kernSuggestions(findKernFundorte('C25/30', kern.eigene), new Map([['h2', 'n2']]));
    const out = applyKern(new Map(), kern, HASH, undefined, new Map([[DOK, own]]));
    expect(out.suggestions.get(DOK)).toEqual(own);
  });

  it('hebt das Fundkriterium in der Position hervor', () => {
    const [own] = kernSuggestions(findKernFundorte('C25/30', kern.eigene), new Map([['h2', 'n2']]));
    expect(suggestMatchOf(own, 'Bodenplatte', 'Beton C30/37, XC4').terms).toEqual([
      'C30/37',
      'XC4',
    ]);
  });
});
