import { Quiz } from "@/components/Quiz";
import { getDb } from "@/lib/db/client";
import { getPreferences, listWords } from "@/lib/db/words";
import { availableTypes } from "@/lib/quiz/build";
import { requireUser } from "@/lib/session";

export default async function QuizPage() {
  const user = await requireUser();
  const db = await getDb();
  const [words, preferences] = await Promise.all([listWords(db, user.id), getPreferences(db, user.id)]);
  return <Quiz userId={user.id} available={availableTypes(words)} preferences={preferences} wordCount={words.length} />;
}
