import { fail, isId, withUser } from "@/lib/api";
import { recordLookup } from "@/lib/db/words";

export const POST = (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  withUser(async (db, userId) => {
    const { id } = await params;
    return isId(id) && (await recordLookup(db, userId, id)) ? Response.json({ ok: true }) : fail("Word not found", 404);
  });
