import { fail, isId, withUser } from "@/lib/api";
import { addExamples, getWord } from "@/lib/db/words";
import { fetchExamples } from "@/lib/dictionary";

export const POST = (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  withUser(async (db, userId) => {
    const { id } = await params;
    const word = isId(id) ? await getWord(db, userId, id) : null;
    if (!word) return fail("Word not found", 404);
    if (word.meanings.some((meaning) => meaning.examples.length)) return Response.json(word);
    const examples = await fetchExamples(word.term);
    return examples.length
      ? Response.json(await addExamples(db, userId, id, examples))
      : fail("No example sentences found. You can write one with Edit.", 404);
  });
