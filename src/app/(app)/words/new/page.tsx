import { Page } from "@/components/Masthead";
import { WordForm } from "@/components/WordForm";
import { getDb } from "@/lib/db/client";
import { listWords } from "@/lib/db/words";
import { requireUser } from "@/lib/session";

export default async function LookUpPage({ searchParams }: { searchParams: Promise<{ term?: string }> }) {
  const { term } = await searchParams;
  const user = await requireUser();
  const saved = (await listWords(await getDb(), user.id)).map(({ id, term }) => ({ id, term }));
  return (
    <Page title="Look up">
      <WordForm key={term} initialTerm={term} saved={saved} />
    </Page>
  );
}
