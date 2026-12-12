import type { Word } from "@/lib/types";

/** How well a word is known, from its quiz score. */
function level(word: Word) {
  if (!word.correctCount && !word.wrongCount) return { filled: 0, label: "Not quizzed yet" };
  if (word.score <= 0) return { filled: 1, label: "Still learning" };
  if (word.score <= 2) return { filled: 2, label: "Getting there" };
  return { filled: 3, label: "Know it well" };
}

export function Familiarity({ word, showLabel }: { word: Word; showLabel?: boolean }) {
  const { filled, label } = level(word);
  // In a list, an empty meter only adds noise.
  if (!filled && !showLabel) return null;
  return (
    <span className="inline-flex items-center gap-2" title={label}>
      <span className="inline-flex gap-0.5" aria-hidden>
        {[1, 2, 3].map((step) => (
          <span key={step} className={`h-1 w-3 rounded-full ${step <= filled ? "bg-current" : "bg-current opacity-25"}`} />
        ))}
      </span>
      <span className={showLabel ? "" : "sr-only"}>{label}</span>
    </span>
  );
}
