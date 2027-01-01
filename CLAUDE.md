# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Commonplace is a multi-user vocabulary catalogue and quiz app: Next.js 16 (App Router), Drizzle, Postgres, Better Auth, Tailwind 4. It is meant for Vercel + Neon. `README.md` has the deployment and Google sign-in steps.

## Commands

```bash
npm run dev          # local app on :3000, no env vars or accounts needed
npm test             # all tests (Vitest, in-memory database)
npx vitest run tests/quiz.test.ts -t "halves on a correct answer"   # one test
npm run typecheck    # next typegen + tsc; there is no linter
npm run build
npm run db:generate  # new migration after editing src/lib/db/schema.ts
npx drizzle-kit generate --custom --name <name>   # hand-written data migration
```

`npm run db:migrate` only acts when `DATABASE_URL` is in the process environment (it does not read `.env` files). Vercel runs it through `vercel-build`.

Next 16 differs from older versions; its docs are in `node_modules/next/dist/docs/`.

## Local database

- Without `DATABASE_URL`, `src/lib/db/client.ts` uses PGlite (embedded Postgres) in `.data/`. **`.data/` holds the user's real words: don't delete it, and don't open it from a second process.**
- The connection is cached on `globalThis` and migrations run when it opens, so a new migration needs a dev server restart.
- To check the app without touching that data, run a production build on another port with `MEMWORD_DATA_DIR` set to a scratch folder, plus `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. Browse it on `127.0.0.1`, because cookies are shared across `localhost` ports.
- For a login to test with, use the one demo account: `npm run demo` creates it (with sample words and a streak) in `.data-demo/` and serves the app on it at http://localhost:3001 (`npm run seed:demo` only creates it); the address and password are in `.env.example`. The dev server on :3000 does not have it unless started with `MEMWORD_DATA_DIR=.data-demo`. The script refuses to run when `DATABASE_URL` is set. Never create it on the live site.

## Architecture

**Request path.** Pages under `src/app/(app)/` are server components: they read the database directly and pass data to client components in `src/components/`. Mutations go from the client through `api()` (`src/lib/client.ts`) to route handlers in `src/app/api/`, which are wrapped in `withUser()` (`src/lib/api.ts`). That wrapper supplies `db` and `userId` and turns duplicate-word and Zod errors into responses.

**Data isolation.** All queries live in `src/lib/db/words.ts`, take `userId` as an argument and filter on it. The id comes from the session, never from the request.

**Lazy initialisation.** `getDb()` and `getAuth()` are created on first use, and `getUser()` reads `headers()` before touching auth, so that `next build` never opens a database.

**Quiz.** `src/lib/quiz/weight.ts` (score and weighted sampling) and `build.ts` (question and option generation) are pure functions with injectable randomness. The server builds the whole quiz, including answers. The client reports each result to `/api/quiz/answer`, which updates the word's counters and appends a `review_events` row.

**Typed answers.** `src/lib/quiz/grade.ts` calls Gemini **from the browser** with the user's own key, which is kept in `localStorage` (`src/lib/gemini-key.ts`). The key must not reach the server, the database or a URL.

**Word matching.** `src/lib/text.ts` defines what counts as the same word (`normalizeTerm`, also the stored lowercase form) and finds inflected forms (`termPattern`), used for blanking answers and picking example sentences.

**Word of the day.** `src/lib/daily.ts` holds a built-in list (no outside service, same word for everyone). The browser picks by its own local date, so the server's time zone never matters. Changing the list's order or length changes which word falls on which day.

**Related words.** `word_links` stores one row per pair (smaller id first) with a kind, similar or opposite; `linkWords` checks both words belong to the user. The word page draws them with `WordGraph.tsx`, a hand-written force simulation (`src/lib/force.ts`) in the Neo4j style: drag, pan, pinch or wheel zoom, tap to select, expand to pull in more links. Links are made automatically: `RelationSync` (mounted in the app layout) fetches each unchecked word's synonyms, antonyms and "means like" words from dictionaryapi.dev and Datamuse in the browser, once (raise `RELATIONS_VERSION` to recheck all words after changing sources), and `saveRelations` stores them on the word and links matches in both directions. Unlinking sets `hidden` so automatic linking never brings a link back.

**Streaks.** No table of their own: `activityDays` (`src/lib/db/activity.ts`) takes the distinct days, in the caller's time zone, on which the user answered a quiz question, opened a word from search or saved a word, and `computeStreak` (`src/lib/streak.ts`) does the counting. The browser sends its IANA zone (`?tz=`), and `validZone` must vet it before use. A streak stays alive until the day ends.

**Selection lookup.** `SelectionLookup` (mounted in the app layout) offers "Look up" for text selected inside any element marked `data-lookup` (`Senses` sets it): a custom right-click menu with a pointer, a button under the selection on touch screens. It navigates to `/words/new?term=…`, which already looks the word up. The native selection toolbar on phones can't be extended, hence the button.

**Daily notifications.** Web Push, with VAPID keys in `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (make a pair with `npm run vapid`). `public/sw.js` shows the push; `DailyNotifications` on the account page subscribes a device and stores it (with time zone and chosen hour) in `push_subscriptions`. Nothing sends by itself: `.github/workflows/daily-word.yml` calls `POST /api/cron/daily-word` (bearer `CRON_SECRET`) every hour, and `sendDue` (`src/lib/push.ts`) sends each device its word once its local hour has come, using `dailyWordOn` for the device's own date. Vercel's free cron runs only once a day, which is why the trigger is GitHub Actions. Endpoints are limited to known push services (`isPushEndpoint`) because the server posts to them. Without the keys the account page says so and the API returns 503.

**Lookup.** Runs in the browser: the dictionaries rate-limit by address, and Vercel's shared addresses got 429s. `src/lib/dictionary.ts` gets meanings from dictionaryapi.dev (Wiktionary's own API as backup, in case the first fails) and examples from Tatoeba. Either can be missing or down, and manual entry must keep working.

## Product decisions

- AI is optional and used only for grading typed answers. Everything else works without a key.
- Words are lowercase.
- Multiple-choice options come only from the user's own words, so those quiz types stay locked below 4 words.
- A lookup is counted when a word is opened from search results or looked up again, not when a word is merely shown in the list.
- The design is a personal lexicon: cool near-white, plum ink, Newsreader for words and meanings, Schibsted Grotesk for controls, and a plum panel (`.plate`) that displays the word (tokens in `src/app/globals.css`). The user rejected two earlier looks: beige and card-based, then a stark white, blue and black-ruled page that felt like a government site.

## Version constraints

The local machine runs Node 20.17. Vite is held at 6, TypeScript at 5.9, and `magic-string` is overridden to 0.30 in `package.json` because newer releases fail to load there. If a build still reports an old module error after a dependency change, delete `.next/`.
