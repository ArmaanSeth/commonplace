// Makes one demo account with sample words and a few days of activity, for trying the app.
//   npm run seed:demo
// It writes to .data-demo/ (or MEMWORD_DATA_DIR), never to the real local words in .data/,
// and refuses to run against a hosted database. Run the app on it with:
//   $env:MEMWORD_DATA_DIR=".data-demo"; npm run dev
import { mkdirSync } from "node:fs";
import { eq, inArray } from "drizzle-orm";
import { createAuth } from "../src/lib/auth";
import { createEmbeddedDb } from "../src/lib/db/client";
import { lookupEvents, user, words } from "../src/lib/db/schema";
import { createWord, recordAnswer } from "../src/lib/db/words";

// Sign-in needs an email address and a password of at least 8 characters, so these are as short as it allows.
export const DEMO = { email: "user@example.test", password: "pwd12345", name: "User" };
const OLD_DEMO_EMAILS = ["demo@example.test"];

if (process.env.DATABASE_URL) {
  console.error("DATABASE_URL is set. The demo account is for the local database only, so nothing was changed.");
  process.exit(1);
}

const dir = process.env.MEMWORD_DATA_DIR ?? ".data-demo";
mkdirSync(dir, { recursive: true });
const db = await createEmbeddedDb(`${dir}/pglite`);
const auth = createAuth(db);

// An earlier version of this script used another login. Its demo data is disposable.
await db.delete(user).where(inArray(user.email, OLD_DEMO_EMAILS));

const [existing] = await db.select().from(user).where(eq(user.email, DEMO.email));
if (existing) {
  console.log(`The demo account already exists in ${dir}.`);
} else {
  const { user: created } = await auth.api.signUpEmail({ body: DEMO });
  const samples: [string, string, string, string][] = [
    ["laconic", "adjective", "using very few words, especially in a way that may seem abrupt or curt", "His laconic reply ended the talk."],
    ["ephemeral", "adjective", "lasting for a very short time", "Fame on the internet is often ephemeral."],
    ["frugal", "adjective", "careful with money and reluctant to spend it", "She was frugal and saved every month."],
    ["ubiquitous", "adjective", "seeming to be everywhere at the same time", "Phone cameras are now ubiquitous."],
    ["serendipity", "noun", "the luck of finding something good by accident", "It was pure serendipity that we met at the station."],
    ["meticulous", "adjective", "extremely careful and precise", "She kept meticulous notes of every experiment."],
    ["resilient", "adjective", "able to recover quickly from difficulty", "Children are often more resilient than we expect."],
    ["quell", "verb", "to put an end to unrest or a strong feeling", "The captain spoke calmly to quell the panic."],
  ];
  const saved = [];
  for (const [term, partOfSpeech, definition, example] of samples) {
    saved.push(await createWord(db, created.id, { term, meanings: [{ partOfSpeech, definition, examples: [example] }], source: "Demo" }));
  }
  // A few quiz answers, so the familiarity marks differ.
  for (const [index, right] of [[0, true], [0, true], [1, false], [2, true], [3, false], [3, false], [5, true]] as const) {
    await recordAnswer(db, created.id, saved[index].id, "word-to-meaning", right);
  }
  // Look-ups on the last three days, for a streak.
  for (const ago of [1, 2, 3]) {
    await db.insert(lookupEvents).values({ userId: created.id, wordId: saved[0].id, createdAt: new Date(Date.now() - ago * 86_400_000 - 3_600_000) });
  }
  console.log(`Created the demo account in ${dir} with ${(await db.select().from(words).where(eq(words.userId, created.id))).length} words.`);
}

await auth.api.signInEmail({ body: { email: DEMO.email, password: DEMO.password } });
console.log(`Sign in with ${DEMO.email} and the password in .env.example.`);
process.exit(0);
