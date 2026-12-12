import { headers } from "next/headers";
import { getAuth } from "./auth";

export async function getUser() {
  // Reading headers first keeps the build from opening the database.
  const requestHeaders = await headers();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  return session?.user ?? null;
}
