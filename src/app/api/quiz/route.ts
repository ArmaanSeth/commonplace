import { fail, withUser } from "@/lib/api";
import { listWords, savePreferences } from "@/lib/db/words";
import { buildQuiz } from "@/lib/quiz/build";
import { preferencesInput } from "@/lib/validation";

export const POST = (request: Request) =>
  withUser(async (db, userId) => {
    const preferences = preferencesInput.parse(await request.json());
    await savePreferences(db, userId, preferences);
    const questions = buildQuiz(await listWords(db, userId), preferences.quizTypes, preferences.questionCount);
    return questions.length
      ? Response.json(questions)
      : fail("Not enough words yet for these quiz types.", 400);
  });
