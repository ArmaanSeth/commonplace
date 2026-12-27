import { fail, isId, withUser } from "@/lib/api";
import { saveRelations } from "@/lib/db/words";
import { relationsInput } from "@/lib/validation";

/** Stores what the dictionary says a word is related to; the browser fetches it, as with lookups. */
export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  withUser(async (db, userId) => {
    const { id } = await params;
    const relations = relationsInput.parse(await request.json());
    const linked = isId(id) ? await saveRelations(db, userId, id, relations) : null;
    return linked === null ? fail("Word not found", 404) : Response.json({ linked });
  });
