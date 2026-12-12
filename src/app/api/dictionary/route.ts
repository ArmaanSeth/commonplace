import { fail, withUser } from "@/lib/api";
import { LookupError, lookUp } from "@/lib/dictionary";
import { normalizeTerm } from "@/lib/text";

export const GET = (request: Request) =>
  withUser(async () => {
    const word = normalizeTerm(new URL(request.url).searchParams.get("word") ?? "");
    if (!word || word.length > 100) return fail("Enter a word first", 400);
    try {
      return Response.json(await lookUp(word));
    } catch (error) {
      if (error instanceof LookupError) return fail(error.message, error.status);
      throw error;
    }
  });
