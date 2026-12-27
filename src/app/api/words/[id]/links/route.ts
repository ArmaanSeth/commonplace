import { fail, isId, withUser } from "@/lib/api";
import { linkWords, unlinkWords } from "@/lib/db/words";
import { linkInput, unlinkInput } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const POST = (request: Request, { params }: Context) =>
  withUser(async (db, userId) => {
    const { id } = await params;
    const { otherId, kind } = linkInput.parse(await request.json());
    if (!isId(id) || !(await linkWords(db, userId, id, otherId, kind))) return fail("Word not found", 404);
    return Response.json({ ok: true });
  });

export const DELETE = (request: Request, { params }: Context) =>
  withUser(async (db, userId) => {
    const { id } = await params;
    const { otherId } = unlinkInput.parse(await request.json());
    if (!isId(id) || !(await unlinkWords(db, userId, id, otherId))) return fail("Link not found", 404);
    return Response.json({ ok: true });
  });
