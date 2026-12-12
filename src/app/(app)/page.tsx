import { WordList } from "@/components/WordList";
import { getDb } from "@/lib/db/client";
import { listWords } from "@/lib/db/words";
import { getUser } from "@/lib/session";

export default async function WordsPage() {
  const user = (await getUser())!;
  return <WordList words={await listWords(await getDb(), user.id)} />;
}
