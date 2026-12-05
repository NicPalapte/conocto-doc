// Leiste zu einem Vorschlag im Begleitdokument (Entscheidung 0080): welche Position
// passt und warum (OZ, Menge, Betonsorte 0106, gemeinsame Wörter mit dem Kurztext), dazu
// „Verknüpfen“, „Nein“ und „Position zeigen“. Erst der Klick legt die Verknüpfung an;
// „Nein“ merkt sich die Ablehnung in den Notizen. Hat Conocto:core den Vorschlag geprüft,
// steht das im Kopf. Hat der Kern ihn selbst gefunden, zeigt die Karte kurz PDF- und
// LV-Auszug mit dem Fundkriterium und, was abweicht (amber, nie rot).

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useHostWindow } from '../common/hostWindow';
import { keyIsTaken } from '../common/keys';
import { Highlighted } from '../common/Highlighted';
import { JumpList } from './JumpList';
import type { JumpRow } from '../../lib/docs/jumpList';
import { suggestionKey, type DocSuggestion, type KernBefund } from '../../lib/docs/docSuggest';
import { quoteAround } from '../../lib/docs/kernPruefung';
import { placeNextTo, SUGGEST_GAP as GAP, type Box } from '../../lib/docs/suggestPlace';

const WIDTH = 290;
/** Grobe Höhe, solange die Leiste noch nicht gemessen ist. */
const HEIGHT = 180;

export const STEP =
  'h-[22px] w-[22px] cursor-pointer rounded-[var(--r-sm)] border border-line bg-surface text-[12px] text-ink hover:border-line2';

/** „k / N ▾“: öffnet die Sprungliste. */
export const COUNT =
  'h-[22px] cursor-pointer rounded-[var(--r-sm)] border border-line bg-surface px-[6px] font-mono text-[11px] text-ink hover:border-line2 [@media(pointer:coarse)]:h-[32px]';

const BEFUND_LABEL: Readonly<Record<KernBefund, string>> = {
  gleich: 'Beton gleich',
  teilmenge: 'Beton gleich, PDF nennt weniger',
  weicht_ab: 'Beton weicht ab',
};

/** Auszug in der Karte: höchstens zwei Zeilen, Fundkriterium gestrichelt. */
const QUOTE = 'line-clamp-2 min-w-0 font-sans text-[12.5px] leading-[1.4] text-ink';

export const BUTTON =
  'h-[30px] cursor-pointer rounded-[var(--r-sm)] px-[12px] font-mono text-[12px] [@media(pointer:coarse)]:h-[40px] [@media(pointer:coarse)]:text-[14px]';

export function SuggestBar({
  suggestion,
  oz,
  shortText,
  left,
  top,
  onLink,
  onReject,
  onShow,
  onShowAll,
  onClose,
  place = null,
  onStep,
  bounds = null,
  jumpRows,
  onJump,
}: {
  suggestion: DocSuggestion;
  oz: string;
  shortText: string;
  left: number;
  top: number;
  onLink: () => void;
  onReject: () => void;
  /** Wählt die Position und zeigt sie; die Leiste bleibt offen zum Entscheiden. */
  onShow: () => void;
  /** Nur bei Beton: filtert nach der Sorte, also alle Positionen mit ihr. */
  onShowAll?: () => void;
  onClose: () => void;
  /** Stelle in der Liste der offenen Vorschläge (Issue #191); `null` = nicht darin. */
  place?: { index: number; total: number } | null;
  /** Voriger / nächster Vorschlag; auch mit ← und →. */
  onStep?: (step: 1 | -1) => void;
  /** PDF-Ansicht: die Leiste bleibt in ihr, auch wenn die Stelle hinausscrollt. */
  bounds?: HTMLElement | null;
  /** Sprungliste hinter „k / N ▾“: alle offenen Vorschläge; `onJump` mit Nummer ab 1. */
  jumpRows?: readonly JumpRow[];
  onJump?: (nr: number) => void;
}) {
  const host = useHostWindow();
  const ref = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLButtonElement>(null);
  const [listOpen, setListOpen] = useState(false);
  // Neue Funktion je Render beim Aufrufer: über Ref, damit der Listener nicht ständig wechselt.
  const stepRef = useRef(onStep);
  useEffect(() => {
    stepRef.current = onStep;
  });
  useEffect(() => {
    const onDown = (event: MouseEvent): void => {
      const target = event.target as Node;
      if (ref.current?.contains(target) ?? false) return;
      // Knopf „N Vorschläge“ in der Kopfleiste (`StepNav`): sein Tipp entscheidet selbst.
      const element =
        target.nodeType === Node.ELEMENT_NODE ? (target as Element) : target.parentElement;
      if (element?.closest('[data-suggest-keep]') != null) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
      const step = stepRef.current;
      if (step === undefined || keyIsTaken(event, 'arrows')) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (direction === 0) return;
      // Sonst blättert der Pfeil zusätzlich das PDF zur Seite.
      event.preventDefault();
      step(direction);
    };
    host.document.addEventListener('mousedown', onDown);
    host.document.addEventListener('keydown', onKey);
    return () => {
      host.document.removeEventListener('mousedown', onDown);
      host.document.removeEventListener('keydown', onKey);
    };
  }, [host, onClose]);

  // An der Stelle hängen: je Bild nachsehen, wo sie gerade ist (Blättern, Scrollen, Zoom).
  const key = suggestionKey(suggestion);
  const [spot, setSpot] = useState<Box>({ left, top: top - GAP, right: left, bottom: top - GAP });
  const [height, setHeight] = useState(HEIGHT);
  const [view, setView] = useState<Box | null>(null);
  useEffect(() => {
    let frame = 0;
    const follow = (): void => {
      const anchor = [...host.document.querySelectorAll<HTMLElement>('[data-suggest]')].find(
        (element) => element.dataset.suggest === key,
      );
      if (anchor !== undefined) {
        const rect = anchor.getBoundingClientRect();
        setSpot((prev) =>
          prev.left === rect.left &&
          prev.top === rect.top &&
          prev.right === rect.right &&
          prev.bottom === rect.bottom
            ? prev
            : { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
        );
      }
      const area = bounds?.getBoundingClientRect();
      setView((prev) =>
        area === undefined
          ? null
          : prev !== null &&
              prev.left === area.left &&
              prev.top === area.top &&
              prev.right === area.right &&
              prev.bottom === area.bottom
            ? prev
            : { left: area.left, top: area.top, right: area.right, bottom: area.bottom },
      );
      const own = ref.current?.offsetHeight;
      if (own !== undefined && own > 0) setHeight(own);
      frame = host.requestAnimationFrame(follow);
    };
    follow();
    return () => host.cancelAnimationFrame(frame);
  }, [host, key, bounds]);
  const area = view ?? { left: 0, top: 0, right: host.innerWidth, bottom: host.innerHeight };
  const placed = placeNextTo(spot, { width: WIDTH, height }, area);
  // Von Hand weggezogen, weil sie sonst Text verdeckt: Versatz zur Stelle, gilt
  // nur für diesen Vorschlag und bleibt in der PDF-Ansicht.
  const [moved, setMoved] = useState<{ key: string; dx: number; dy: number } | null>(null);
  const shift = moved?.key === key ? moved : { dx: 0, dy: 0 };
  const within = (value: number, low: number, high: number) =>
    Math.max(low, Math.min(value, Math.max(low, high)));
  const at = {
    left: within(placed.left + shift.dx, area.left + GAP, area.right - WIDTH - GAP),
    top: within(placed.top + shift.dy, area.top + GAP, area.bottom - height - GAP),
  };
  const startDrag = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button') !== null) return;
    event.preventDefault();
    const from = { x: event.clientX - shift.dx, y: event.clientY - shift.dy };
    const onMove = (move: PointerEvent): void =>
      setMoved({ key, dx: move.clientX - from.x, dy: move.clientY - from.y });
    const onUp = (): void => {
      host.document.removeEventListener('pointermove', onMove);
      host.document.removeEventListener('pointerup', onUp);
      host.document.removeEventListener('pointercancel', onUp);
    };
    host.document.addEventListener('pointermove', onMove);
    host.document.addEventListener('pointerup', onUp);
    host.document.addEventListener('pointercancel', onUp);
  };

  const { amount, sorte, kernVergleich } = suggestion;
  const weichtAb = kernVergleich?.ergebnis === 'weicht_ab';
  // Fundkriterium: was beide nennen; weicht ein Wert ab, auch der abweichende Wert je Seite.
  const pdfTerms = [
    ...(kernVergleich?.kriterien ?? []),
    ...(kernVergleich?.abweichungen.flatMap((abweichung) => abweichung.pdf) ?? []),
  ];
  const lvTerms = [
    ...(kernVergleich?.kriterien ?? []),
    ...(kernVergleich?.abweichungen.flatMap((abweichung) => abweichung.lv) ?? []),
  ];
  const label =
    kernVergleich !== undefined
      ? BEFUND_LABEL[kernVergleich.ergebnis]
      : suggestion.source === 'oz'
        ? 'OZ im Text'
        : suggestion.source === 'menge'
          ? 'Menge passt zu'
          : suggestion.source === 'text'
            ? 'Kurztext im Text'
            : 'Betonsorte passt zu';
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label="Vorschlag verknüpfen"
      data-nonmodal=""
      className="ov-window fixed z-[70] flex flex-col gap-[8px] p-[10px]"
      style={{ left: at.left, top: at.top, width: WIDTH }}
    >
      <span
        onPointerDown={startDrag}
        title="Zum Verschieben ziehen"
        className="flex cursor-grab touch-none select-none items-center gap-[4px] font-mono text-[11px] text-mute active:cursor-grabbing"
      >
        <span
          className={`flex-1 ${weichtAb ? 'font-semibold text-amber' : ''}`}
          title={kernVergleich?.begruendung ?? undefined}
        >
          {label}
          {suggestion.kern === 'gueltig' && (
            <span
              className="text-greenD"
              title="Conocto:core hat den Vorschlag geprüft und nichts dagegen gefunden"
            >
              {' '}
              · vom Kern geprüft
            </span>
          )}
        </span>
        {onStep !== undefined && place !== null && place.total > 1 && (
          <>
            <button
              type="button"
              aria-label="Voriger Vorschlag"
              title="Voriger Vorschlag (←)"
              onClick={() => onStep(-1)}
              className={STEP}
            >
              ‹
            </button>
            {jumpRows !== undefined && onJump !== undefined ? (
              <button
                ref={countRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={listOpen}
                title="Sprungliste: alle Vorschläge nach Seite"
                onClick={() => setListOpen((open) => !open)}
                className={COUNT}
              >
                {place.index + 1} / {place.total} ▾
              </button>
            ) : (
              <span>
                {place.index + 1} / {place.total}
              </span>
            )}
            <button
              type="button"
              aria-label="Nächster Vorschlag"
              title="Nächster Vorschlag (→)"
              onClick={() => onStep(1)}
              className={STEP}
            >
              ›
            </button>
          </>
        )}
      </span>
      {sorte !== undefined && (
        <span className="font-mono text-[11.5px] text-ink">
          {sorte.key}
          {sorte.matches > 1 && (
            <span className="text-mute"> · {sorte.matches} Positionen im LV</span>
          )}
        </span>
      )}
      {sorte?.pdf !== undefined && (
        <span className="font-mono text-[11.5px] text-mute">Im PDF nur: {sorte.pdf}</span>
      )}
      {kernVergleich !== undefined && (
        <span className={QUOTE} title={kernVergleich.zitatPdf}>
          <span className="font-mono text-[11px] text-mute">PDF </span>
          <Highlighted text={quoteAround(kernVergleich.zitatPdf, pdfTerms)} dashed={pdfTerms} />
        </span>
      )}
      <span
        className={`min-w-0 font-sans text-[13px] text-ink ${kernVergleich ? 'truncate' : ''}`}
        title={shortText}
      >
        <span className="font-mono font-semibold">{oz}</span>
        {/* Bei Kern-Vorschlägen steht der LV-Auszug darunter; der Kurztext käme doppelt. */}
        {shortText !== '' && kernVergleich === undefined && (
          <span className="block truncate">{shortText}</span>
        )}
        {shortText !== '' && kernVergleich !== undefined && (
          <span className="text-mute"> {shortText}</span>
        )}
      </span>
      {kernVergleich !== undefined && kernVergleich.zitatLv !== '' && (
        <span className={QUOTE} title={kernVergleich.zitatLv}>
          <span className="font-mono text-[11px] text-mute">LV </span>
          <Highlighted text={quoteAround(kernVergleich.zitatLv, lvTerms)} dashed={lvTerms} />
        </span>
      )}
      {kernVergleich?.abweichungen.map((abweichung) => (
        <span key={abweichung.merkmal} className="font-mono text-[11.5px] text-amber">
          {abweichung.merkmal}: PDF {abweichung.pdf.join(', ') || '-'} · LV{' '}
          {abweichung.lv.join(', ') || '-'}
        </span>
      ))}
      {suggestion.words !== undefined && (
        <span className="truncate font-mono text-[11.5px] text-mute">
          {sorte !== undefined ? 'Grenzt ein: ' : 'Auch im Kurztext: '}
          {suggestion.words.join(', ')}
        </span>
      )}
      {amount !== undefined && (
        <span className={`font-mono text-[11.5px] ${amount.same ? 'text-mute' : 'text-amber'}`}>
          PDF {amount.pdf} · LV {amount.lv ?? '-'}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-[6px]">
        <button
          type="button"
          onClick={onLink}
          className={`${BUTTON} border-none bg-accent-fill font-semibold text-white hover:bg-accent-fill-hover`}
        >
          Verknüpfen
        </button>
        <button
          type="button"
          onClick={onReject}
          title="Diesen Vorschlag nicht mehr zeigen"
          className={`${BUTTON} border border-line bg-surface text-ink hover:border-line2`}
        >
          Nein
        </button>
        {sorte !== undefined && sorte.matches > 1 && onShowAll !== undefined && (
          <button
            type="button"
            onClick={onShowAll}
            title="Nach dieser Sorte filtern"
            className={`${BUTTON} border border-line bg-surface text-ink hover:border-line2`}
          >
            Alle {sorte.matches}
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          onClick={onShow}
          title="Position in Graph und Positionskarte zeigen"
          className={`${BUTTON} border-none bg-transparent px-[6px] text-accent-ink hover:underline`}
        >
          Position zeigen ›
        </button>
      </span>
      {listOpen && jumpRows !== undefined && onJump !== undefined && (
        <JumpList
          anchorRef={countRef}
          rows={jumpRows}
          current={place === null ? null : place.index + 1}
          onPick={(nr) => {
            setListOpen(false);
            onJump(nr);
          }}
          onClose={() => setListOpen(false)}
        />
      )}
    </div>,
    host.document.body,
  );
}
