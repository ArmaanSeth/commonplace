import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getAuth } from "./auth";

/** Cached per request, so a layout and its page share one session check. */
export const getUser = cache(async () => {
  // Reading headers first keeps the build from opening the database.
  const requestHeaders = await headers();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  return session?.user ?? null;
});

/** For pages that need a signed-in user. Each page asks for itself: it can run before its layout has redirected. */
export async function requireUser() {
  return (await getUser()) ?? redirect("/signin");
}
