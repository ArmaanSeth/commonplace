import { z } from "zod";
import { getDb, type Db } from "./db/client";
import { DuplicateWordError } from "./db/words";
import { getUser } from "./session";

export const fail = (error: string, status: number, extra?: object) => Response.json({ error, ...extra }, { status });

/** Runs an API handler for the signed-in user, turning known errors into responses. */
export async function withUser(handler: (db: Db, userId: string) => Promise<Response>) {
  const user = await getUser();
  if (!user) return fail("Please sign in again", 401);
  try {
    return await handler(await getDb(), user.id);
  } catch (error) {
    if (error instanceof DuplicateWordError) return fail(error.message, 409, { existingId: error.existingId });
    if (error instanceof z.ZodError) return fail(error.issues[0].message, 400);
    if (error instanceof SyntaxError) return fail("Invalid request", 400);
    console.error(error);
    return fail("Something went wrong. Please try again.", 500);
  }
}

export const isId = (value: string) => z.uuid().safeParse(value).success;
