import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getDb, type Db } from "./db/client";
import * as schema from "./db/schema";

export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export function createAuth(db: Db) {
  return betterAuth({
    appName: "Commonplace",
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 8 },
    socialProviders: googleEnabled()
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            prompt: "select_account",
          },
        }
      : {},
    // Each check would otherwise be a database query. A signed-out session can linger this long.
    session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
    // Database storage, because serverless instances don't share memory.
    rateLimit: { storage: "database" },
  });
}

const cache = globalThis as unknown as { memwordAuth?: Promise<ReturnType<typeof createAuth>> };

export function getAuth() {
  cache.memwordAuth ??= getDb()
    .then(createAuth)
    .catch((error) => {
      cache.memwordAuth = undefined;
      throw error;
    });
  return cache.memwordAuth;
}
