// Meldung nach dem Laden einer Prüfung aus Conocto:core (0126): grün, weil
// nichts schiefging, mit „Ansehen“ in die Übersicht „Vom Kern verworfen“. Steht unter dem
// Hinweisband und bleibt, bis jemand sie schließt oder „Ansehen“ wählt.

import { useOptionalDocuments } from './DocumentsProvider';

export function KernNotice() {
  const documents = useOptionalDocuments();
  if (documents === null || !documents.kernNotice || documents.kern === null) return null;
  const { kern, kernDropped, showKernList, dismissKernNotice } = documents;
  const hidden = [...kernDropped.values()].reduce((sum, list) => sum + list.length, 0);
  const pdfs = kern.docs.size === 1 ? '1 PDF' : `${kern.docs.size} PDFs`;
  // Die Prüfung wirkt nur in offenen PDFs; sonst wirkt „0 verworfen“ wie ein Fehler.
  const open = documents.docs.filter((doc) => kern.docs.has(doc.id)).length;
  const openText = open === kern.docs.size ? '' : `, davon ${open} offen`;
  return (
    <section
      role="status"
      aria-label="Prüfung aus Conocto:core"
      className="flex items-center gap-[10px] border-b border-line bg-greenS px-[16px] py-[6px] font-mono text-[11.5px] leading-[1.6] text-ink"
    >
      <span aria-hidden="true" className="font-semibold text-greenD">
        ✓
      </span>
      <span className="min-w-0 flex-1">
        Prüfung aus Conocto:core geladen: {kern.gueltig} gültig, {kern.verworfen} verworfen
        {kern.eigene.length > 0 && `, ${kern.eigene.length} eigene Vorschläge`} in {pdfs}
        {openText}. Gilt bis zum Schließen des LV.
      </span>
      {hidden > 0 && (
        <button
          type="button"
          onClick={showKernList}
          title="Übersicht der verworfenen Vorschläge im offenen PDF"
          className="shrink-0 cursor-pointer border-0 bg-transparent px-[4px] font-mono text-[12px] font-semibold text-accent-ink hover:underline [@media(pointer:coarse)]:py-[8px]"
        >
          Ansehen
        </button>
      )}
      <button
        type="button"
        aria-label="Meldung schließen"
        onClick={dismissKernNotice}
        className="shrink-0 cursor-pointer border-0 bg-transparent px-[4px] font-mono text-[13px] leading-none text-ink [@media(pointer:coarse)]:py-[8px]"
      >
        ✕
      </button>
    </section>
  );
}
