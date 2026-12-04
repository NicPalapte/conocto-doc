// Prüfung der Vorschläge durch Conocto:core (Datei `conocto-kern-pruefung-v1`).
// Alle Dokumente, Texte und Positionen sind erfunden.

import { describe, expect, it } from 'vitest';
import { type DocSuggestion } from '../../src/lib/docs/docSuggest';
import {
  applyKern,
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
