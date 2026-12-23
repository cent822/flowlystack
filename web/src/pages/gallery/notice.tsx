// The notice on Structure and Repeats: the groups and the map come from the words, not from the meaning, when the stored embeddings do not cover the
// prompts or documents. Today's two sentences (../frontend/js/gallery/home.js, notice()). Below the number a chart needs the charts themselves say they need more.
import { InfoIcon } from "lucide-react";
import { noticeFrom, wordsOf } from "./mode";
import { useView } from "./view";

/** The slides that draw groups, the map or repeats (the same names in both modes). */
export const GROUPED_SLIDES = ["structure", "repeats"];

export function Notice({ slide }: { slide: string }) {
  const { snap, status } = useView(), noun = wordsOf(snap).noun;
  if (!GROUPED_SLIDES.includes(slide) || snap.method !== "tfidf-svd" || snap.n < noticeFrom(snap)) return null;
  return (
    <p data-notice="" role="note" className="mx-4 mt-3 flex items-start gap-2 rounded-lg bg-(--inf-bg) px-3.5 py-2.5 font-medium text-(--inf) text-[14px]">
      <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{status.model
        ? `Grouped by words, not meaning: the stored embeddings do not cover enough of your ${noun}s yet (indexing may still be running).`
        : <>Grouped by words, not meaning, because no embedding model is set. Choose one in <a href="#/settings/knowledge" className="underline">Settings &gt; Knowledge</a>.</>}</span>
    </p>
  );
}
