import { fail, isId, withUser } from "@/lib/api";
import { deleteWord, updateWord } from "@/lib/db/words";
import { wordInput } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

const missing = () => fail("Word not found", 404);

export const PUT = (request: Request, { params }: Context) =>
  withUser(async (db, userId) => {
    const { id } = await params;
    if (!isId(id)) return missing();
    const word = await updateWord(db, userId, id, wordInput.parse(await request.json()));
    return word ? Response.json(word) : missing();
  });

export const DELETE = (_request: Request, { params }: Context) =>
  withUser(async (db, userId) => {
    const { id } = await params;
    return isId(id) && (await deleteWord(db, userId, id)) ? Response.json({ ok: true }) : missing();
  });
