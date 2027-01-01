import type { Meaning } from "@/lib/types";

const short: Record<string, string> = { noun: "n.", verb: "v.", adjective: "adj.", adverb: "adv." };
export const partLabel = (part: string) => short[part.toLowerCase()] ?? part;

/** Meanings set the way a dictionary sets them: numbered when there is more than one. */
export function Senses({ meanings }: { meanings: Meaning[] }) {
  return (
    <ol data-lookup className="sheet divide-y divide-line px-5 sm:px-7">
      {meanings.map((meaning, index) => (
        <li key={index} className="flex gap-4 py-5">
          {meanings.length > 1 && <span className="w-3 pt-0.5 font-serif text-lg text-faint">{index + 1}</span>}
          <div className="min-w-0 flex-1">
            <p className="font-serif text-xl leading-relaxed break-words">
              {meaning.partOfSpeech && <em className="mr-2 text-plum">{partLabel(meaning.partOfSpeech)}</em>}
              {meaning.definition}
            </p>
            {meaning.examples.map((example, i) => (
              <p key={i} className="mt-2 border-l-2 border-lilac pl-3 font-serif text-lg leading-relaxed text-muted italic">
                {example}
              </p>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}
