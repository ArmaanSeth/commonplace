import { bigint, boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { LinkKind, Meaning, QuizType, Relations } from "../types";

const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();
const updatedAt = () => at("updated_at").notNull().defaultNow();

// --- Better Auth ---------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    token: text("token").notNull().unique(),
    expiresAt: at("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: at("access_token_expires_at"),
    refreshTokenExpiresAt: at("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: at("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// --- App -----------------------------------------------------------------

export const words = pgTable(
  "words",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    term: text("term").notNull(),
    termNormalized: text("term_normalized").notNull(),
    meanings: jsonb("meanings").$type<Meaning[]>().notNull(),
    source: text("source"),
    score: integer("score").notNull().default(0),
    lookupCount: integer("lookup_count").notNull().default(0),
    lookupsSinceCorrect: integer("lookups_since_correct").notNull().default(0),
    correctCount: integer("correct_count").notNull().default(0),
    wrongCount: integer("wrong_count").notNull().default(0),
    lastReviewedAt: at("last_reviewed_at"),
    // The dictionary's synonyms and antonyms, fetched once, so later words can be linked to this one.
    related: jsonb("related").$type<Relations & { version?: number }>(),
    relatedCheckedAt: at("related_checked_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("words_user_term_idx").on(t.userId, t.termNormalized)],
);

const wordId = () =>
  uuid("word_id")
    .notNull()
    .references(() => words.id, { onDelete: "cascade" });

export const lookupEvents = pgTable(
  "lookup_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    wordId: wordId(),
    createdAt: createdAt(),
  },
  (t) => [index("lookup_events_word_idx").on(t.wordId)],
);

export const reviewEvents = pgTable(
  "review_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    wordId: wordId(),
    mode: text("mode").$type<QuizType>().notNull(),
    correct: boolean("correct").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("review_events_word_idx").on(t.wordId)],
);

export const userPreferences = pgTable("user_preferences", {
  userId: userId().primaryKey(),
  quizTypes: jsonb("quiz_types").$type<QuizType[]>().notNull(),
  questionCount: integer("question_count").notNull(),
  updatedAt: updatedAt(),
});

/** A similar or opposite pairing between two of a user's words. Stored once, smaller id first. */
export const wordLinks = pgTable(
  "word_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    wordA: uuid("word_a")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    wordB: uuid("word_b")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    kind: text("kind").$type<LinkKind>().notNull(),
    // Unlinked by the person: kept so automatic linking never brings it back.
    hidden: boolean("hidden").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("word_links_pair_idx").on(t.userId, t.wordA, t.wordB)],
);

/** A phone or browser that has asked for the daily word. Several per person are allowed. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    // The person's time zone and the hour (0 to 23) at which they want the word.
    zone: text("zone").notNull(),
    hour: integer("hour").notNull(),
    // The local date of the last notification sent, so a day's word goes out once.
    lastSentOn: text("last_sent_on"),
    createdAt: createdAt(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);
