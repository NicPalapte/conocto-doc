// Karte im Modus „Verknüpfungen“ (Nico, 04.12.2026): wie die Vorschlagsleiste,
// aber für eigene Stellen. Kopf „Verknüpft · S. 14“ mit ‹ k / N ▾ ›, darunter je Position OZ
// und Kurztext mit „Position zeigen“ und „Lösen“. Geblättert wird nur hier (auch ← →), nicht
// im Kopf des Dokuments. Ein Klick daneben schließt die Karte; die Nummer bleibt.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useHostWindow } from '../common/hostWindow';
import { keyIsTaken } from '../common/keys';
import { JumpList } from './JumpList';
import { BUTTON, COUNT, STEP } from './SuggestBar';
import type { DocMark } from '../../lib/docs/docNotes';
import type { JumpRow } from '../../lib/docs/jumpList';

const WIDTH = 340;
const MARGIN = 8;

export function MarkCard({
  mark,
  index,
  total,
  left,
  top,
  positionOf,
  rows,
  onStep,
  onJump,
  onShow,
  onUnlink,
  onClose,
}: {
  mark: DocMark;
  /** Stelle ab 0 in der Liste aller eigenen Stellen. */
  index: number;
  total: number;
  left: number;
  top: number;
  positionOf: (id: string) => { oz: string; shortText: string } | null;
  rows: readonly JumpRow[];
  onStep: (step: 1 | -1) => void;
  /** Nummer ab 1 aus der Sprungliste. */
  onJump: (nr: number) => void;
  onShow: (id: string) => void;
  onUnlink: (id: string) => void;
  onClose: () => void;
}) {
  const host = useHostWindow();
  const ref = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLButtonElement>(null);
  const [listOpen, setListOpen] = useState(false);
  // Neue Funktionen je Render beim Aufrufer: über Refs, damit die Listener bleiben.
  const handlers = useRef({ onStep, onClose });
  useEffect(() => {
    handlers.current = { onStep, onClose };
  });
  useEffect(() => {
    const onDown = (event: MouseEvent): void => {
      const target = event.target as Node;
      if (ref.current?.contains(target) ?? false) return;
      const element =
        target.nodeType === Node.ELEMENT_NODE ? (target as Element) : target.parentElement;
      if (element?.closest('[data-suggest-keep]') != null) return;
      handlers.current.onClose();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') handlers.current.onClose();
      if (keyIsTaken(event, 'arrows') || event.altKey || event.ctrlKey || event.metaKey) return;
      const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (direction === 0) return;
      // Sonst blättert der Pfeil zusätzlich das PDF zur Seite.
      event.preventDefault();
      handlers.current.onStep(direction);
    };
    host.document.addEventListener('mousedown', onDown);
    host.document.addEventListener('keydown', onKey);
    return () => {
      host.document.removeEventListener('mousedown', onDown);
      host.document.removeEventListener('keydown', onKey);
    };
  }, [host]);

  const x = Math.max(MARGIN, Math.min(left, host.innerWidth - WIDTH - MARGIN));
  const linked = mark.links.length > 0;
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label="Verknüpfung"
      data-nonmodal=""
      className="ov-window fixed z-[70] flex flex-col gap-[8px] p-[10px]"
      style={{ left: x, top, width: WIDTH }}
    >
      <span className="flex items-center gap-[4px] font-mono text-[11px] text-mute">
        <span className="flex-1">
          {linked ? 'Verknüpft' : 'Angestrichen'} · S. {mark.page}
        </span>
        {total > 1 && (
          <button
            type="button"
            aria-label="Vorige Verknüpfung"
            title="Vorige Verknüpfung (←)"
            onClick={() => onStep(-1)}
            className={STEP}
          >
            ‹
          </button>
        )}
        <button
          ref={countRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={listOpen}
          title="Sprungliste: alle Verknüpfungen nach Seite"
          onClick={() => setListOpen((open) => !open)}
          className={COUNT}
        >
          {index + 1} / {total} ▾
        </button>
        {total > 1 && (
          <button
            type="button"
            aria-label="Nächste Verknüpfung"
            title="Nächste Verknüpfung (→)"
            onClick={() => onStep(1)}
            className={STEP}
          >
            ›
          </button>
        )}
      </span>
      {!linked && (
        <span className="font-sans text-[13px] text-mute">Nur angestrichen, ohne Position.</span>
      )}
      {mark.links.map((id) => {
        const position = positionOf(id);
        return (
          <span key={id} className="flex flex-col gap-[6px]">
            <span className="min-w-0 font-sans text-[13px] text-ink">
              <span className="font-mono font-semibold">{position?.oz ?? '?'}</span>
              {position !== null && position.shortText !== '' && (
                <span className="block truncate">{position.shortText}</span>
              )}
            </span>
            <span className="flex items-center gap-[6px]">
              <button
                type="button"
                onClick={() => onShow(id)}
                title="Position in Graph und Positionskarte zeigen"
                className={`${BUTTON} border-none bg-accent-fill font-semibold text-white hover:bg-accent-fill-hover`}
              >
                Position zeigen
              </button>
              <button
                type="button"
                onClick={() => onUnlink(id)}
                title="Verknüpfung dieser Stelle mit der Position lösen"
                className={`${BUTTON} border border-line bg-surface text-ink hover:border-line2`}
              >
                Lösen
              </button>
            </span>
          </span>
        );
      })}
      {listOpen && (
        <JumpList
          anchorRef={countRef}
          rows={rows}
          current={index + 1}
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
