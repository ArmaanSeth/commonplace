import { withUser } from "@/lib/api";
import { createWord, listWords } from "@/lib/db/words";
import { wordInput } from "@/lib/validation";

export const GET = () => withUser(async (db, userId) => Response.json(await listWords(db, userId)));

export const POST = (request: Request) =>
  withUser(async (db, userId) => {
    const input = wordInput.parse(await request.json());
    return Response.json(await createWord(db, userId, input), { status: 201 });
  });
