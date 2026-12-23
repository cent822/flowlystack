// The notice on Structure (and, in step 3, Repeats): the groups and the map come from the words, not from the meaning, when the stored embeddings do not cover the
// prompts. Today's two sentences (../frontend/js/gallery/home.js, notice()). Below 50 prompts the charts themselves say they need more.
import { InfoIcon } from "lucide-react";
import { useView } from "./view";

/** The slides that draw groups, the map or repeats. Repeats joins in step 3. */
export const GROUPED_SLIDES = ["structure"];

export function Notice({ slide }: { slide: string }) {
  const { snap, status } = useView();
  if (!GROUPED_SLIDES.includes(slide) || snap.method !== "tfidf-svd" || snap.n < 50) return null;
  return (
    <p data-notice="" role="note" className="mx-4 mt-3 flex items-start gap-2 rounded-lg bg-(--inf-bg) px-3.5 py-2.5 font-medium text-(--inf) text-[14px]">
      <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{status.model
        ? "Grouped by words, not meaning: the stored embeddings do not cover enough of your prompts yet (indexing may still be running)."
        : <>Grouped by words, not meaning, because no embedding model is set. Choose one in <a href="#/settings/knowledge" className="underline">Settings &gt; Knowledge</a>.</>}</span>
    </p>
  );
}
