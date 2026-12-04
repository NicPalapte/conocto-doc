// Geteilter Knopf in der Kopfleiste des Dokuments (Issue #191, neu-kern-pruefung):
// links „6 Vorschläge“ öffnet die Karte beim ersten Vorschlag (offen: „2 / 6“), im Modus
// „Verknüpfungen“ die Karte zur Verknüpfung (`MarkCard`). Weitergeblättert wird nur auf der
// Karte, gesprungen über ihre Liste hinter „k / N ▾“. Rechts ▾ das Menü: was durchgehen, Schalter je Art von
// Vorschlag (OZ, Mengen, Beton, Entscheidung 0087), mit Prüfung aus Conocto:core die
// Übersicht „Vom Kern verworfen“.

import { useCallback, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useDismiss } from '../common/useDismiss';
import { Popover } from '../ui/Popover';
import { LINK_SOURCES, SUGGEST_BORDER, type LinkSource } from '../../lib/docs/docSuggest';

export type StepMode = 'vorschlaege' | 'stellen';

const SOURCE_LABEL: Readonly<Record<LinkSource, string>> = {
  oz: 'OZ',
  menge: 'Mengen',
  beton: 'Beton',
  text: 'Kurztext',
};

const COUNT_LABEL: Readonly<Record<StepMode, readonly [string, string]>> = {
  vorschlaege: ['Vorschlag', 'Vorschläge'],
  stellen: ['Verknüpfung', 'Verknüpfungen'],
};

const PRIMARY_TITLE: Readonly<Record<StepMode, string>> = {
  vorschlaege: 'Vorschläge der Reihe nach prüfen; weiter mit ‹ › auf der Karte',
  stellen: 'Verknüpfungen der Reihe nach ansehen; weiter mit ‹ › auf der Karte',
};

const ROW =
  'flex h-[28px] w-full cursor-pointer items-center gap-[8px] rounded-[var(--r-sm)] border-none bg-transparent px-[8px] text-left font-mono text-[12px] text-ink hover:bg-sunken [@media(pointer:coarse)]:h-[40px]';

/** Wie `ROW`, Schrift amber: verworfene Vorschläge sind ein Hinweis. */
const ROW_WARN =
  'flex h-[28px] w-full cursor-pointer items-center gap-[8px] rounded-[var(--r-sm)] border-none bg-transparent px-[8px] text-left font-mono text-[12px] text-amber hover:bg-sunken [@media(pointer:coarse)]:h-[40px]';

const PART =
  'inline-flex h-[26px] shrink-0 cursor-pointer items-center justify-center border-0 font-mono text-[11.5px] disabled:cursor-default [@media(pointer:coarse)]:h-[36px]';

type Anchor = { left: number; top: number };

function Row({
  role,
  checked,
  onClick,
  children,
  count,
}: {
  role: 'menuitemradio' | 'menuitemcheckbox';
  checked: boolean;
  onClick: () => void;
  children: ReactNode;
  count: number;
}) {
  return (
    <button type="button" role={role} aria-checked={checked} onClick={onClick} className={ROW}>
      <span aria-hidden="true" className="w-[10px] text-accent">
        {checked ? (role === 'menuitemradio' ? '●' : '✓') : ''}
      </span>
      <span className={`flex flex-1 items-center gap-[6px] ${checked ? '' : 'text-mute'}`}>
        {children}
      </span>
      <span className="text-mute">{count}</span>
    </button>
  );
}

/**
 * `mode` ist schon bereinigt: gibt es nur eine Art zum Durchgehen, ist sie gewählt. Eine Art
 * von Vorschlag ohne offene Vorschläge fehlt in der Liste.
 */
export function StepNav({
  anchorRef,
  mode,
  setMode,
  suggestTotal,
  markTotal,
  counts,
  suggest,
  setSuggest,
  index,
  total,
  onPrimary,
  rejected,
  onRejected,
}: {
  /** Gruppe des Knopfs; auch Anker der Übersicht „Vom Kern verworfen“. */
  anchorRef: RefObject<HTMLSpanElement | null>;
  mode: StepMode;
  setMode: (mode: StepMode) => void;
  /** Offene Vorschläge in allen Arten, auch ausgeblendeten; 0 = keine Wahl „Vorschläge“. */
  suggestTotal: number;
  markTotal: number;
  counts: Readonly<Record<LinkSource, number>>;
  suggest: Readonly<Record<LinkSource, boolean>>;
  setSuggest: (source: LinkSource, on: boolean) => void;
  /** Stelle im gewählten Modus, sonst `null`. */
  index: number | null;
  total: number;
  onPrimary: (at: Anchor) => void;
  /** Vom Kern ausgeblendete Vorschläge dieses PDFs; `null`: keine Prüfung für dieses PDF. */
  rejected: number | null;
  onRejected: () => void;
}) {
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const hide = useCallback(() => setOpen(false), []);
  useDismiss([anchorRef, popoverRef], open, hide);
  const [one, many] = COUNT_LABEL[mode];
  const label = index === null ? `${total} ${total === 1 ? one : many}` : `${index + 1} / ${total}`;
  const sources = LINK_SOURCES.filter((source) => counts[source] > 0);
  const filled = total > 0;
  return (
    <span
      ref={anchorRef}
      role="group"
      data-tour="suggest"
      aria-label="Durchgehen"
      className={`flex shrink-0 items-stretch overflow-hidden rounded-[var(--r-sm)] border ${
        filled ? 'border-accent-fill' : 'border-line'
      }`}
    >
      {/* Sein Tipp schließt die offene Karte nicht (`SuggestBar`); ▾ schon, sonst läge sie
          über dem Menü. */}
      <button
        type="button"
        data-suggest-keep=""
        title={PRIMARY_TITLE[mode]}
        disabled={!filled}
        onClick={(event) => {
          setOpen(false);
          const box = (anchorRef.current ?? event.currentTarget).getBoundingClientRect();
          onPrimary({ left: box.left, top: box.bottom + 4 });
        }}
        className={`${PART} px-[10px] whitespace-nowrap ${
          filled
            ? 'bg-accent-fill font-semibold text-white hover:bg-accent-fill-hover'
            : 'bg-surface text-mute'
        }`}
      >
        {label}
      </button>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Was durchgehen, Vorschlagsarten ein/aus"
        title="Was durchgehen, Vorschlagsarten ein/aus"
        onClick={() => setOpen((current) => !current)}
        className={`${PART} w-[26px] border-l [@media(pointer:coarse)]:w-[36px] ${
          filled
            ? 'border-accent-ink bg-accent-fill text-white hover:bg-accent-fill-hover'
            : 'border-line bg-surface text-ink hover:bg-sunken'
        }`}
      >
        ▾
      </button>
      <Popover ref={popoverRef} open={open} width={220} align="right" anchorRef={anchorRef}>
        <div role="menu" aria-label="Durchgehen" className="flex flex-col p-[4px]">
          <span className="px-[8px] pt-[2px] pb-[4px] font-mono text-[10.5px] text-mute">
            Durchgehen
          </span>
          {suggestTotal > 0 && (
            <Row
              role="menuitemradio"
              checked={mode === 'vorschlaege'}
              onClick={() => setMode('vorschlaege')}
              count={suggestTotal}
            >
              Vorschläge
            </Row>
          )}
          {markTotal > 0 && (
            <Row
              role="menuitemradio"
              checked={mode === 'stellen'}
              onClick={() => setMode('stellen')}
              count={markTotal}
            >
              Verknüpfungen
            </Row>
          )}
          {sources.length > 0 && (
            <>
              <span aria-hidden="true" className="mx-[4px] my-[4px] h-px bg-line" />
              <span className="px-[8px] pb-[4px] font-mono text-[10.5px] text-mute">
                Vorschläge zeigen
              </span>
              {sources.map((source) => (
                <Row
                  key={source}
                  role="menuitemcheckbox"
                  checked={suggest[source]}
                  onClick={() => setSuggest(source, !suggest[source])}
                  count={counts[source]}
                >
                  <span
                    aria-hidden="true"
                    className={`w-[10px] border-b-2 border-dashed ${SUGGEST_BORDER[source]}`}
                  />
                  {SOURCE_LABEL[source]}
                </Row>
              ))}
            </>
          )}
          {rejected !== null && (
            <>
              <span aria-hidden="true" className="mx-[4px] my-[4px] h-px bg-line" />
              <button
                type="button"
                role="menuitem"
                disabled={rejected === 0}
                onClick={() => {
                  setOpen(false);
                  onRejected();
                }}
                className={`${ROW_WARN} disabled:cursor-default disabled:opacity-60`}
              >
                <span aria-hidden="true" className="w-[10px]" />
                <span className="flex-1">Vom Kern verworfen</span>
                <span>{rejected} ›</span>
              </button>
            </>
          )}
        </div>
      </Popover>
    </span>
  );
}
