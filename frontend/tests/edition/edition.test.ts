// Öffentliche Ausgabe nur als LV-Viewer (Entscheidung neu-oeffentlich-nur-lv): der Schalter
// `VITE_NUR_LV` blendet PDF- und Kern-Einstiege aus und lässt die Arbeitsversion unberührt.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { nurLv, paneHidden } from '../../src/lib/edition';
import { INITIAL_WORKSPACE } from '../../src/state/viewState';
import { INITIAL_VIEWER_STATE, viewerReducer } from '../../src/state/viewer';
import {
  addAccept,
  DOCUMENT_ACCEPT,
  isDocumentFile,
} from '../../src/components/docs/LvFilesProvider';

const datei = (name: string, type = ''): File => new File(['x'], name, { type });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Schalter VITE_NUR_LV', () => {
  it('ist ohne Wert aus: alles sichtbar', () => {
    vi.stubEnv('VITE_NUR_LV', '');
    expect(nurLv()).toBe(false);
    expect(paneHidden('doc')).toBe(false);
  });

  it('ist mit 1 an: nur der Bereich „Dokument“ fehlt', () => {
    vi.stubEnv('VITE_NUR_LV', '1');
    expect(nurLv()).toBe(true);
    expect(paneHidden('doc')).toBe(true);
    for (const pane of ['graph', 'table', 'card', 'overview', 'check'] as const) {
      expect(paneHidden(pane)).toBe(false);
    }
  });
});

describe('Bereich „Dokument“', () => {
  it('öffnet ohne Schalter', () => {
    vi.stubEnv('VITE_NUR_LV', '');
    const state = viewerReducer(INITIAL_VIEWER_STATE, { type: 'showPane', pane: 'doc' });
    expect(state.view.workspace.closed.doc).toBe(false);
  });

  it('öffnet mit Schalter nie, weder direkt noch per Menü', () => {
    vi.stubEnv('VITE_NUR_LV', '1');
    const shown = viewerReducer(INITIAL_VIEWER_STATE, { type: 'showPane', pane: 'doc' });
    expect(shown).toBe(INITIAL_VIEWER_STATE);
    const opened = viewerReducer(INITIAL_VIEWER_STATE, {
      type: 'paneClosed',
      pane: 'doc',
      closed: false,
    });
    expect(opened.view.workspace.closed.doc).toBe(true);
  });

  it('bleibt mit Schalter zu, auch wenn die gemerkte Anordnung ihn offen hat', () => {
    vi.stubEnv('VITE_NUR_LV', '1');
    const stored = { ...INITIAL_WORKSPACE, closed: { ...INITIAL_WORKSPACE.closed, doc: false } };
    const state = viewerReducer(INITIAL_VIEWER_STATE, {
      type: 'workspaceRestore',
      workspace: stored,
    });
    expect(state.view.workspace.closed.doc).toBe(true);
    expect(state.view.workspace.root).toBe(stored.root);
  });

  it('kommt ohne Schalter aus der gemerkten Anordnung offen zurück', () => {
    vi.stubEnv('VITE_NUR_LV', '');
    const stored = { ...INITIAL_WORKSPACE, closed: { ...INITIAL_WORKSPACE.closed, doc: false } };
    const state = viewerReducer(INITIAL_VIEWER_STATE, {
      type: 'workspaceRestore',
      workspace: stored,
    });
    expect(state.view.workspace).toBe(stored);
  });
});

describe('Dateien dazuladen', () => {
  it('nimmt ohne Schalter PDF, GAEB und Prüfung aus Conocto:core', () => {
    vi.stubEnv('VITE_NUR_LV', '');
    expect(isDocumentFile(datei('plan.pdf', 'application/pdf'))).toBe(true);
    expect(isDocumentFile(datei('lv.x83'))).toBe(true);
    expect(isDocumentFile(datei('pruefung.json'))).toBe(true);
    expect(addAccept()).toBe(DOCUMENT_ACCEPT);
  });

  it('nimmt mit Schalter nur GAEB', () => {
    vi.stubEnv('VITE_NUR_LV', '1');
    expect(isDocumentFile(datei('plan.pdf', 'application/pdf'))).toBe(false);
    expect(isDocumentFile(datei('pruefung.json'))).toBe(false);
    expect(isDocumentFile(datei('lv.x83'))).toBe(true);
    expect(isDocumentFile(datei('lv.XML'))).toBe(true);
    const accept = addAccept().split(',');
    expect(accept).toContain('.x86');
    expect(accept).not.toContain('.pdf');
    expect(accept).not.toContain('.json');
    expect(accept).not.toContain('application/pdf');
  });
});

describe('Tour', () => {
  it('hat ohne Schalter das Kapitel „Unterlagen“ und die Messung', async () => {
    vi.stubEnv('VITE_NUR_LV', '');
    const { TOUR_STEPS, TOUR_CHAPTERS } = await import('../../src/components/tour/tourSteps');
    expect(TOUR_CHAPTERS.map((chapter) => chapter.id)).toContain('unterlagen');
    expect(TOUR_STEPS.some((step) => step.target === '[data-tour="measure"]')).toBe(true);
  });

  it('kennt mit Schalter kein PDF', async () => {
    vi.stubEnv('VITE_NUR_LV', '1');
    const { TOUR_STEPS, TOUR_CHAPTERS, chapterStart } =
      await import('../../src/components/tour/tourSteps');
    expect(TOUR_CHAPTERS.map((chapter) => chapter.id)).toEqual(['lv', 'kalkulieren']);
    expect(chapterStart('unterlagen')).toBe(-1);
    expect(TOUR_STEPS.some((step) => step.target === '[data-tour="measure"]')).toBe(false);
    for (const step of TOUR_STEPS) {
      expect(`${step.title} ${step.text}`).not.toMatch(/PDF|Dokument|Plan|VA-Menge/);
    }
  });
});
