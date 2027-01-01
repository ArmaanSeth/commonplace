# Commonplace

Keep the words you meet, look them up again, and quiz yourself on the ones you forget.

## Run locally

Needs Node 20.9 or newer.

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:3000. No accounts or settings are needed: without `DATABASE_URL` the data is
kept in `.data/`. Deleting that folder erases your local words.

```powershell
npm test
```

## Import

Account → Import words accepts pasted notes (one word per line, optionally `word - meaning`) and links
to Google searches or dictionary pages, such as the list Chrome on Android makes when you share tabs.
It also restores a CSV or JSON file from Account → Backup, into the same account or another one:
words, meanings, examples and sources come back unchanged, and JSON brings related-word links too.

## Deploy (Vercel + Neon)

1. Push this repository to GitHub.
2. Create a database at https://neon.tech and copy its **pooled** connection string.
3. In Vercel, import the repository and add these environment variables:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | The Neon pooled connection string |
| `BETTER_AUTH_SECRET` | Output of `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
| `BETTER_AUTH_URL` | The live address, e.g. `https://your-app.vercel.app` |

4. Deploy. Database tables are created during the build (`vercel-build`).

### Google sign-in (optional)

1. In https://console.cloud.google.com create an OAuth client of type **Web application**.
2. Add these authorised redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://YOUR-APP.vercel.app/api/auth/callback/google`
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (in Vercel, and in `.env.local` for local use), then redeploy.

The button appears only when both are set.

## Daily word notifications (optional)

Each person can turn these on from Account, on each device, and pick the hour. It needs three things:

1. A key pair: run `npm run vapid`, and set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in Vercel.
2. A secret: set `CRON_SECRET` in Vercel to any long random string.
3. An hourly trigger. Vercel's free plan only runs a job once a day, so `.github/workflows/daily-word.yml`
   does it: in the GitHub repository's Settings, Secrets and variables, Actions, add `APP_URL`
   (the live address) and the same `CRON_SECRET`.

Redeploy after setting the variables. Until the keys exist, Account says notifications aren't set up.
On an iPhone the app must be added to the Home Screen first. GitHub pauses scheduled runs after
60 days without activity in the repository.

## How the quiz picks words

Each word has a score from -3 to +5: a right answer adds 1, a wrong one subtracts 1.
Its chance of being picked is `2^(-score)`, raised for words not reviewed lately (up to 3x)
and words you keep looking up (up to 2x). See `src/lib/quiz/weight.ts`.

## Typed answers

"Type the meaning" asks Gemini (`gemini-3.5-flash-lite`, see `src/lib/quiz/grade.ts`) whether your
answer is correct, close or wrong. Each user adds their own key from https://aistudio.google.com/apikey
under Account. The key is kept in that browser only and the request goes straight to Google.
Every other feature, including the multiple-choice quizzes, works without it.

## Not included yet

Offline use, password reset by email.

Dictionary meanings come from https://dictionaryapi.dev, or from https://en.wiktionary.org when that
fails (content from Wiktionary, CC BY-SA).
Example sentences come from https://tatoeba.org (CC BY 2.0 FR).
