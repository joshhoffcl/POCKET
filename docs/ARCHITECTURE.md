# Architecture

POCKET is one Next.js app (App Router, React Server Components, TypeScript) on one Supabase project (PostgreSQL, Auth, Storage, Realtime). There is no other backend. The AI features call Google's Gemini from the server and can be left out.

## Structure

```
src/
  app/              Routes only. Pages fetch data and compose features.
    (app)/          Every screen inside the app shell. Needs a session
    (auth)/         Login, registration, email confirmation, password reset
    (legal)/        Privacy policy and terms, open to everyone
    auth/callback/  Where emailed links land
  proxy.ts          Refreshes the session and redirects signed-out visitors
  components/       Shared by more than one feature
    form/           Form and dialog wrappers, one component per kind of field
    layout/         Sidebar, mobile navigation, page header
    ui/             shadcn/ui (Base UI)
  config/           Navigation, and what the legal pages need to know
  features/<name>/  schemas, server actions, data access, types and components for one module
  lib/              Money, dates, validation, form state, Supabase clients
supabase/           Migrations, auth settings, database tests
docs/               How it works and how to run it
```

Add a feature folder when the module gets its first code.

## How a request travels

1. **`src/proxy.ts`** refreshes the session and sends signed-out visitors to the login page. It is a convenience, not the lock.
2. **A page** renders on the server. It reads through `src/features/<name>/data.ts`, and each of those functions calls `requireUser()` first.
3. **A form** posts to a Server Action in `src/features/<name>/actions.ts`, which calls `requireUser()`, validates with Zod and writes with the person's own session.
4. **The database** has the last word. Row Level Security decides which rows exist for that person, and triggers and constraints refuse anything that would break a balance. `src/lib/supabase/save-result.ts` turns those refusals into sentences.

Static parts of a page are made at build time and the private parts stream in for each request. Nothing private is cached between people: no data function uses a shared cache, and private responses say `no-store`.

## When something fails

- **Supabase refuses or can't be reached.** The page says it didn't load and offers “Try again”. A form keeps what was typed and says that nothing was saved. Sending it again can't save it twice, because the id stays the same.
- **Supabase never answers.** Every request from the server stops after 15 seconds (`fetchWithTimeLimit` in `src/lib/supabase/config.ts`), and then the same happens.
- **Supabase Auth is down.** People who are logged in can carry on. A server that has only just started can't check their session yet and sends them to the login page. The session itself stays, and works again afterwards.
- **A photo can't be stored.** The app says so, and no record points at a photo that isn't there. A goal or space is saved without its cover, a receipt isn't kept.
- **The AI is off, slow or wrong.** Only the assistant and the reading of receipts are affected, and both say so.
- **The device is offline.** See [Offline](#offline).

Error screens are `error.tsx`, `global-error.tsx` and `not-found.tsx`. A record that belongs to someone else looks exactly like one that doesn't exist.

## Insights

`/insights` has an overview, income and expenses, savings, budgets, shared spaces and reports. A space also has its own Insights tab.

**One database function per page** (`insights_overview`, `insights_spending`, `insights_savings`, `insights_budgets`, `insights_shared`) adds everything up and returns one document, so the browser never downloads a transaction history to work out a total. They run with the caller's own permissions, so Row Level Security applies to them like to any other query. `insights_shared` returns nothing to someone who isn't an active member of the space.

What each figure means is in [FINANCIAL-CALCULATIONS.md](FINANCIAL-CALCULATIONS.md).

- **Findings** (`findings.ts`) are fixed rules over the same totals. A rule whose numbers aren't there says nothing.

### Reports

`features/insights/reports/build.ts` builds one description of a report. The page previews it, `csv.ts` and `pdf.ts` write it down, so they always agree. Downloads come from `/insights/reports/export`, which checks who is signed in, validates the filters and reads with that person's permissions. The files are made on request and never stored, and the response tells every cache not to keep it.

The PDF lists the latest 300 records and the CSV all of them. The PDF uses the app's typeface, Geist (SIL Open Font License, in `reports/fonts/`), because the fonts built into PDF have no ₱. It has no emoji.

## AI features

**The AI never works out an amount and never writes a record.** POCKET's own functions add everything up. The model picks which of them to call, and puts the results in words.

| Part | Where |
| --- | --- |
| What POCKET asks of a model, whoever runs it | `features/ai/provider.ts`. Another provider means one more `AiProvider`, chosen in `config.ts`. |
| Consent, limits and usage, before and after every request | `features/ai/request.ts` and the database function `begin_ai_request` |
| What the assistant can look up | `features/ai/lookups.ts`. Read-only functions with checked arguments, run with the signed-in person's own session |
| Checking the answer | `features/ai/assistant.ts`. An answer has a fixed shape, and an amount that no lookup returned is refused |

- **Consent is per feature** and off until someone turns it on in Settings. The database checks it on every request, so turning it off works at once. Raise `CONSENT_VERSION` in `features/ai/features.ts` when the wording changes in meaning, and everyone is asked again.
- **As little as possible is sent.** Totals rather than records, never an email address, a person's name from an account, an id or a password. A chat about a space only uses that space's totals.
- **Text from records and receipts is data.** The model can't do anything but look things up, so an instruction hidden in a title has nothing to act with.
- **Limits:** 8 requests a minute and 100 in 24 hours per person, one question of limited length, and a time limit. They are counted in the database.
- **Retention:** chats are deleted 90 days after their last message, or sooner by their owner. The usage log keeps counts and never what was said. Server logs hold error codes only.

**Receipts.** The browser shrinks the photo and turns it into a JPEG, which also removes its location. It goes to the private bucket `receipts`, under its owner's id. What the AI reads only fills in a form, and nothing is recorded until its owner saves it. The same photo, receipt number or amount around the same day gives a warning first. Without the AI, the form can be filled in by hand. The lines of a receipt are for reference and count nowhere.

**Suggestions** (`features/suggestions/suggestions.ts`) are fixed rules over the figures of Insights. Each one shows its figures, days and assumptions, and says nothing when there is too little to go on. The AI can only explain one in other words.

## Automation

Supabase Cron runs `private.run_automation()` five minutes past every hour, so no browser has to be open. The first run after midnight in Manila does the new day's work, and the later ones only what failed. The migrations set this up, and it needs the `pg_cron` extension.

- **A recurring transaction is a plan, not a record.** On its day it asks its owner to check and record it. Only a plan that someone set to “Record it” is recorded by itself, and the history says so. No money moves either way.
- **Nothing happens twice.** Each planned day has one row, and that row and its transaction share an id.
- **Savings reminders and summaries** are off until someone asks for them. A summary covers the last finished week or month.
- **Notifications** have a key per subject, so an alert comes once for each budget, period and step (50, 75, 90 and 100%). Everyone chooses which kinds they get, under Notifications > Choices. A message about a space never carries anything personal.

To see how the runs went: `select status, return_message, start_time from cron.job_run_details order by start_time desc limit 20;`

## Offline

POCKET can be installed from the browser's menu, or under Settings. That needs HTTPS (or localhost) and a production build, because the service worker is not used in development.

- **The service worker** (`src/app/sw.js/route.ts`) stores the offline page and its public files, and nothing else. Private pages and answers are never stored.
- **A new transaction written offline stays on the device**, in `localStorage` under its owner's id, and is always shown as not saved. It counts in no total. Everything else needs a connection and says so.
- **When the connection returns**, `sendDraft` checks who is signed in, validates it again and saves it with the id it got on the device, so a lost answer never makes a second one. A likely duplicate, a record that changed meanwhile or a broken rule is shown with its reason, and its owner decides.
- **Logging out removes the drafts** and what the device knows about the account, after a warning. When a session merely ends, its drafts wait for the same account. Until then someone with this device could read them.
- **Updates.** Each build has a new service worker. It waits until the person presses Reload.
- **Web push isn't included.** It needs a push provider's keys (VAPID), a table of subscriptions, a server that sends, and a second consent. The place to start is a `push` listener in the service worker and a sender that reads new rows of `notifications`.
