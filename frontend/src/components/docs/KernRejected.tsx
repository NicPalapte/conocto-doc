// Übersicht „Vom Kern verworfen“ (neu-kern-pruefung): was die Prüfung aus Conocto:core im
// offenen PDF ausblendet, je Zeile OZ, der kurze Satz des Kerns, Seite und Grund als Kapsel.
// „Zur Stelle“ springt hin, „Doch vorschlagen“ holt den Vorschlag für diese Sitzung zurück
// in die Karte; entschieden wird dort wie immer mit „Verknüpfen“ oder „Nein“.

import { useCallback, useRef, type RefObject } from 'react';
import { useDismiss } from '../common/useDismiss';
import { Popover } from '../ui/Popover';
import { KERN_GRUND_LABEL, type KernVerworfen } from '../../lib/docs/kernPruefung';
import { suggestionKey, type DocSuggestion } from '../../lib/docs/docSuggest';

const LINK =
  'shrink-0 cursor-pointer border-0 bg-transparent p-0 font-mono text-[12px] text-accent-ink hover:underline [@media(pointer:coarse)]:py-[10px] [@media(pointer:coarse)]:text-[13px]';

export function KernRejected({
  anchorRef,
  docName,
  items,
  onClose,
  onShow,
  onRestore,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  docName: string;
  items: readonly KernVerworfen[];
  onClose: () => void;
  onShow: (suggestion: DocSuggestion) => void;
  onRestore: (suggestion: DocSuggestion) => void;
}) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => onClose(), [onClose]);
  useDismiss([anchorRef, popoverRef], true, close);
  return (
    <Popover ref={popoverRef} open width={380} align="right" anchorRef={anchorRef}>
      <section
        role="dialog"
        aria-label="Vom Kern verworfen"
        className="flex max-h-[min(70vh,520px)] w-[min(380px,calc(100vw-32px))] flex-col"
      >
        <header className="flex shrink-0 items-center gap-[8px] border-b border-line bg-panel px-[12px] py-[6px]">
          <span className="font-display text-[13px] font-semibold text-ink">
            Vom Kern verworfen
          </span>
          <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-mute">
            {items.length} · {docName}
          </span>
          <button
            type="button"
            aria-label="Schließen"
            onClick={onClose}
            className="shrink-0 cursor-pointer border-0 bg-transparent px-[6px] font-mono text-[14px] text-mute hover:text-ink [@media(pointer:coarse)]:py-[8px]"
          >
            ✕
          </button>
        </header>
        {items.length === 0 ? (
          <p className="m-0 px-[12px] py-[10px] font-sans text-[13px] text-mute">
            In diesem PDF blendet der Kern nichts aus.
          </p>
        ) : (
          <ul className="m-0 min-h-0 list-none overflow-auto p-0">
            {items.map(({ suggestion, grund, begruendung }) => (
              <li
                key={suggestionKey(suggestion)}
                className="flex flex-col gap-[4px] border-b border-line px-[12px] py-[8px] last:border-b-0"
              >
                <span className="flex items-baseline gap-[8px] font-sans text-[13px]">
                  <span className="shrink-0 font-mono font-semibold text-ink">
                    {suggestion.text.replace(/\s+/g, '')}
                  </span>
                  <span className="min-w-0 flex-1 text-mute">{begruendung ?? ''}</span>
                  <span className="shrink-0 font-mono text-[11.5px] whitespace-nowrap text-mute">
                    S. {suggestion.page}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-x-[14px] gap-y-[2px]">
                  {grund !== null && (
                    <span className="rounded-full bg-amberS px-[8px] py-[1px] font-mono text-[11px] text-amber">
                      {KERN_GRUND_LABEL[grund]}
                    </span>
                  )}
                  <span className="flex-1" />
                  <button type="button" onClick={() => onShow(suggestion)} className={LINK}>
                    Zur Stelle
                  </button>
                  <button
                    type="button"
                    title="Nur für diese Sitzung wieder als Vorschlag zeigen"
                    onClick={() => onRestore(suggestion)}
                    className={LINK}
                  >
                    Doch vorschlagen
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Popover>
  );
}
