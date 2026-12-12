import { fail, withUser } from "@/lib/api";
import { recordAnswer } from "@/lib/db/words";
import { answerInput } from "@/lib/validation";

export const POST = (request: Request) =>
  withUser(async (db, userId) => {
    const { wordId, mode, correct } = answerInput.parse(await request.json());
    const word = await recordAnswer(db, userId, wordId, mode, correct);
    return word ? Response.json({ ok: true }) : fail("Word not found", 404);
  });
