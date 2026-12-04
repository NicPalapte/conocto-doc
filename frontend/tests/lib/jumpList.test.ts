import { describe, expect, it } from 'vitest';
import {
  centeredScroll,
  filterJumpRows,
  jumpLines,
  snippetOf,
  visibleRange,
  type JumpRow,
} from '../../src/lib/docs/jumpList';

const rows: JumpRow[] = [
  { nr: 1, page: 13, oz: '01.03.0030', title: 'Schachtabdeckung', snippet: 'Abdeckungen …' },
  { nr: 2, page: 13, oz: '01.03.0050', title: 'Rinne aus Ortbeton', snippet: 'Rinnen sind' },
  { nr: 3, page: 14, oz: '02.01.0070', title: 'Betonstahl liefern', snippet: 'Bewehrung B500' },
];

describe('Sprungliste', () => {
  it('gliedert nach Seite mit Anzahl', () => {
    expect(
      jumpLines(rows).map((l) => (l.kind === 'page' ? `S${l.page}·${l.count}` : l.row.nr)),
    ).toEqual(['S13·2', 1, 2, 'S14·1', 3]);
  });

  it('filtert nach OZ, Kurztext und Textanfang, ohne Groß/klein und Leerraum', () => {
    expect(filterJumpRows(rows, '02.01').map((r) => r.nr)).toEqual([3]);
    expect(filterJumpRows(rows, 'ortbeton').map((r) => r.nr)).toEqual([2]);
    expect(filterJumpRows(rows, 'b 500').map((r) => r.nr)).toEqual([3]);
    expect(filterJumpRows(rows, '  ')).toBe(rows);
  });

  it('kürzt den Textanfang', () => {
    expect(snippetOf('kurz\n  und  knapp')).toBe('kurz und knapp');
    expect(snippetOf('x'.repeat(60))).toBe(`${'x'.repeat(40)} …`);
  });

  it('rechnet nur den sichtbaren Ausschnitt', () => {
    expect(visibleRange(4000, 360, 40, 400)).toEqual({ from: 94, to: 115 });
    expect(visibleRange(0, 360, 40, 3)).toEqual({ from: 0, to: 3 });
  });

  it('stellt die aktuelle Zeile mittig', () => {
    expect(centeredScroll(130, 360, 40)).toBe(130 * 40 - 160);
    expect(centeredScroll(1, 360, 40)).toBe(0);
  });
});
