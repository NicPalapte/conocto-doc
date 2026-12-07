// Öffentliche Ausgabe (Entscheidung neu-oeffentlich-nur-lv): PDF-Stellen, ihre Verknüpfungen
// und Urteile über Verbindungen sind nicht zu sehen, bleiben aber gespeichert. Eine Notiz an
// einer Position schreibt die Notizen neu – dabei darf nichts davon verloren gehen.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_ANNOTATIONS, type Annotations } from '../../src/lib/annotations';
import { linkDocMark, paintDocMark, registerDoc } from '../../src/lib/docs/docNotes';
import {
  newPersistId,
  readLastLv,
  saveAnnotations,
  saveLastLv,
} from '../../src/lib/persist/lastLv';
import { INITIAL_VIEWER_STATE, viewerReducer } from '../../src/state/viewer';

const meta = {
  fileName: 'rohbau.x83',
  positionCount: 12,
  savedAt: 1_760_000_000_000,
  files: [{ key: 'LV1', fileName: 'rohbau.x83', positionCount: 12 }],
};
const spot = { doc: 'abcdef012345', page: 2, start: 10, text: 'Pos. 01.0010' };

function mitPdfNotizen(): Annotations {
  let documents = registerDoc(EMPTY_ANNOTATIONS.documents, spot.doc, {
    name: 'Baubeschreibung.pdf',
    pages: 4,
  });
  documents = paintDocMark(documents, spot, 'gelb', 1);
  documents = linkDocMark(documents, spot, ['p:1'], 2);
  return {
    ...EMPTY_ANNOTATIONS,
    documents,
    links: [{ a: 'p:1', b: 'p:2', status: 'bestaetigt', regel: 'r@1', at: 3 }],
  };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  vi.stubEnv('VITE_NUR_LV', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('öffentliche Ausgabe · Gespeichertes bleibt', () => {
  it('behält PDF-Stellen, Verknüpfungen und Urteile, wenn eine Notiz dazukommt', async () => {
    const id = newPersistId();
    await saveLastLv({ ...meta, id }, new TextEncoder().encode('x').buffer as ArrayBuffer);
    expect(await saveAnnotations(id, mitPdfNotizen())).toBe(true);

    // Wie in der App: gespeicherte Notizen laden, eine Position kommentieren, speichern.
    const geladen = (await readLastLv())?.annotations ?? EMPTY_ANNOTATIONS;
    const state = viewerReducer(
      { ...INITIAL_VIEWER_STATE, annotations: geladen },
      { type: 'addComment', id: 'p:3', text: 'Boden prüfen', at: 4 },
    );
    expect(await saveAnnotations(id, state.annotations)).toBe(true);

    const danach = (await readLastLv())?.annotations;
    expect(danach?.log.get('p:3')).toHaveLength(1);
    expect(danach?.documents.docs.get(spot.doc)?.name).toBe('Baubeschreibung.pdf');
    expect(danach?.documents.marks).toHaveLength(1);
    expect(danach?.documents.marks[0]).toMatchObject({ ...spot, links: ['p:1'] });
    expect(danach?.links).toEqual(mitPdfNotizen().links);
  });
});
