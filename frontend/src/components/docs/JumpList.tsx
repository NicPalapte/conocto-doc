// Sprungliste (Nico, 04.12.2026): alle Verknüpfungen oder Vorschläge des PDFs,
// nach Seite gegliedert, je Zeile OZ · Kurztext · Textanfang · Nummer. Die aktuelle Zeile steht
// beim Öffnen mittig. Gezeichnet werden nur die sichtbaren Zeilen, damit 340 und mehr flüssig
// bleiben. Ein Tipp springt hin und schließt die Liste; die Karte bleibt offen.

import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import { useDismiss } from '../common/useDismiss';
import { Popover } from '../ui/Popover';
import {
  centeredScroll,
  filterJumpRows,
  jumpLines,
  visibleRange,
  type JumpRow,
} from '../../lib/docs/jumpList';

/** Feste Zeilenhöhe, auch am Tablet tippbar; Voraussetzung für das Zeichnen nur sichtbarer. */
const LINE = 40;
const HEIGHT = 360;
const WIDTH = 360;

export function JumpList({
  anchorRef,
  rows,
  current,
  onPick,
  onClose,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  rows: readonly JumpRow[];
  /** Nummer der aktuellen Stelle (ab 1), `null`: keine. */
  current: number | null;
  /** Nummer der gewählten Zeile (ab 1). */
  onPick: (nr: number) => void;
  onClose: () => void;
}) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => onClose(), [onClose]);
  useDismiss([anchorRef, popoverRef], true, close);
  const [query, setQuery] = useState('');
  const lines = useMemo(() => jumpLines(filterJumpRows(rows, query)), [rows, query]);
  const [scrollTop, setScrollTop] = useState(0);
  const height = Math.min(HEIGHT, lines.length * LINE);
  const currentLine = lines.findIndex((line) => line.kind === 'row' && line.row.nr === current);
  // Nur beim Öffnen und bei neuer Suche mittig stellen, nicht bei jedem Scrollen.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element === null) return;
    const top = currentLine < 0 ? 0 : centeredScroll(currentLine, HEIGHT, LINE);
    element.scrollTop = top;
    setScrollTop(element.scrollTop);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- absichtlich nur bei neuer Suche
  }, [query]);
  const { from, to } = visibleRange(scrollTop, HEIGHT, LINE, lines.length);
  const firstRow = lines.find((line) => line.kind === 'row');

  const onKey = (event: ReactKeyboardEvent): void => {
    // Escape schließt nur die Liste, nicht die Karte darunter.
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
    if (event.key === 'Enter' && firstRow?.kind === 'row' && query.trim() !== '') {
      event.preventDefault();
      onPick(firstRow.row.nr);
    }
  };

  return (
    <Popover ref={popoverRef} open width={WIDTH} align="left" anchorRef={anchorRef}>
      <section
        role="dialog"
        aria-label="Sprungliste"
        data-suggest-keep=""
        onKeyDown={onKey}
        className="flex w-[min(360px,calc(100vw-32px))] flex-col"
      >
        <label className="flex shrink-0 flex-col gap-[4px] border-b border-line bg-panel px-[10px] py-[8px]">
          <span className="font-mono text-[10.5px] text-mute">OZ oder Wort</span>
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="z. B. 02.01 oder Bewehrung"
            className="h-[30px] rounded-[var(--r-sm)] border border-line bg-surface px-[8px] font-sans text-[13px] text-ink outline-none focus:border-accent [@media(pointer:coarse)]:h-[40px] [@media(pointer:coarse)]:text-[15px]"
          />
        </label>
        {lines.length === 0 ? (
          <p className="m-0 px-[12px] py-[10px] font-sans text-[13px] text-mute">
            Nichts gefunden.
          </p>
        ) : (
          <div
            ref={scrollRef}
            onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
            className="relative overflow-y-auto"
            style={{ height }}
          >
            <ul
              role="list"
              className="relative m-0 list-none p-0"
              style={{ height: lines.length * LINE }}
            >
              {lines.slice(from, to).map((line, offset) => {
                const top = (from + offset) * LINE;
                if (line.kind === 'page')
                  return (
                    <li
                      key={`s${line.page}`}
                      className="absolute inset-x-0 flex items-end bg-panel px-[12px] pb-[6px] font-mono text-[10.5px] font-semibold tracking-[0.04em] text-mute"
                      style={{ top, height: LINE }}
                    >
                      {`SEITE ${line.page} · ${line.count}`}
                    </li>
                  );
                const { row } = line;
                const active = row.nr === current;
                return (
                  <li key={row.nr} className="absolute inset-x-0" style={{ top, height: LINE }}>
                    <button
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => onPick(row.nr)}
                      className={`flex h-full w-full cursor-pointer items-center gap-[8px] border-0 px-[12px] text-left font-sans text-[12.5px] text-ink ${
                        active ? 'bg-accent-soft' : 'bg-transparent hover:bg-sunken'
                      }`}
                    >
                      <span className="shrink-0 font-mono font-semibold">{row.oz}</span>
                      {/* Kurztext und Textanfang teilen sich den Platz, sonst verdrängt ein langer
                          Kurztext die Stelle ganz. */}
                      <span className="min-w-0 flex-1 truncate">{row.title}</span>
                      {row.snippet !== '' && (
                        <span className="min-w-0 flex-1 truncate text-mute">„{row.snippet}“</span>
                      )}
                      <span className="shrink-0 font-mono text-[11px] text-mute">{row.nr}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </Popover>
  );
}
