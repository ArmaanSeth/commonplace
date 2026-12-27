import Link from "next/link";
import { notFound } from "next/navigation";
import { Familiarity } from "@/components/Familiarity";
import { FindExamples } from "@/components/FindExamples";
import { Related } from "@/components/Related";
import { Page } from "@/components/Masthead";
import { Senses } from "@/components/Senses";
import { WordForm } from "@/components/WordForm";
import { isId } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { getWord, listLinks, listTerms } from "@/lib/db/words";
import { requireUser } from "@/lib/session";

export default async function WordPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const { edit } = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const word = isId(id) ? await getWord(db, user.id, id) : null;
  if (!word) notFound();

  if (edit) {
    return (
      <Page title="Edit word" aside={<Link href={`/words/${word.id}`} className="link">Done</Link>}>
        <WordForm word={word} />
      </Page>
    );
  }

  const [terms, links] = await Promise.all([listTerms(db, user.id), listLinks(db, user.id)]);
  const added = new Date(word.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const times = (n: number) => (n === 1 ? "once" : `${n} times`);

  return (
    <Page>
      <Link href="/" className="link inline-block text-sm">All words</Link>
      <article className="space-y-5">
        <header className="plate">
          <h1 className="headword text-6xl sm:text-7xl">{word.term}</h1>
          <p className="mt-5 text-sm text-lilac">
            <Familiarity word={word} showLabel />
          </p>
        </header>
        <Senses meanings={word.meanings} />
        {word.meanings.every((meaning) => !meaning.examples.length) && <FindExamples id={word.id} />}
        <Related word={word} terms={terms} links={links} />
        <div className="space-y-1 px-1 text-sm text-muted">
          <p>Added {added}{word.source && <>, from <em className="font-serif text-base">{word.source}</em></>}.</p>
          <p>Looked up {times(word.lookupCount)}. In quizzes, {word.correctCount} right and {word.wrongCount} wrong.</p>
        </div>
        <Link href={`/words/${word.id}?edit=1`} className="btn-soft">Edit word</Link>
      </article>
    </Page>
  );
}
