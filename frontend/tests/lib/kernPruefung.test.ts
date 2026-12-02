// Prüfung der Vorschläge durch Conocto:core (Datei `conocto-kern-pruefung-v1`).
// Alle Dokumente, Texte und Positionen sind erfunden.

import { describe, expect, it } from 'vitest';
import type { DocSuggestion } from '../../src/lib/docs/docSuggest';
import {
  applyKern,
  kernKey,
  KernFileError,
  readKernPruefung,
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
    expect(kern.byKey.get(kernKey(DOK, 1, '01.02.\n0030', 'h1'))).toEqual(['verworfen', 'gueltig']);
    expect([kern.gueltig, kern.verworfen]).toEqual([1, 2]);
    expect(kern.lv).toBe('lv0000000001');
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

  it('blendet Verworfenes aus und markiert Gültiges', () => {
    const list = [oz(1, 10, '01.02.\n0030', 'n1'), oz(1, 40, '01.02.0040', 'n2')];
    const out = applyKern(new Map([[DOK, list]]), kern, HASH).get(DOK);
    expect(out).toEqual([{ ...list[0], kern: 'gueltig' }]);
  });

  it('lässt gleiche Treffer einer Seite unberührt, wenn der Kern uneinig ist', () => {
    const list = [oz(2, 5, '1.2', 'n3'), oz(2, 50, '1.2', 'n3')];
    expect(applyKern(new Map([[DOK, list]]), kern, HASH).get(DOK)).toEqual(list);
  });

  it('lässt Treffer unberührt, wenn Doc mehr oder weniger findet als der Kern', () => {
    const einig = readKernPruefung(datei([v(1, '01.02.0040', 'h2', 'verworfen')]));
    const list = [oz(1, 40, '01.02.0040', 'n2'), oz(1, 90, '01.02.0040', 'n2')];
    expect(applyKern(new Map([[DOK, list]]), einig, HASH).get(DOK)).toEqual(list);
  });

  it('kennt Dokumente auch ohne Liste `dokumente`', () => {
    const ohne = readKernPruefung(
      datei([v(1, '01.02.0040', 'h2', 'verworfen')], { dokumente: [] }),
    );
    const list = [oz(1, 40, '01.02.0040', 'n2')];
    expect(applyKern(new Map([[DOK, list]]), ohne, HASH).get(DOK)).toEqual([]);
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
    const out = applyKern(byDoc, kern, HASH);
    expect(out.get(DOK)).toEqual([fremd, menge]);
    expect(out.get('anderes00001')).toEqual(byDoc.get('anderes00001'));
  });

  it('ohne Kern-Datei bleibt alles gleich', () => {
    const byDoc = new Map([[DOK, [oz(1, 40, '01.02.0040', 'n2')]]]);
    expect(applyKern(byDoc, null, HASH)).toBe(byDoc);
  });
});
