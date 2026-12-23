# POCKET

Every peso has a purpose. A personal finance and shared savings web app.

**Status:** Phase 5 (insights). Personal finance, Shared Spaces, analytics and downloadable reports run on Supabase.

## Run it

```bash
npm install
cp .env.example .env.local   # then fill it in, see below
npm run dev                  # http://localhost:3000
```

| Check | Command |
| --- | --- |
| Types | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit tests | `npm test` |
| Production build | `npm run build` |
| Database rules, on the linked database | `npx supabase db query --remote --file supabase/tests/<name>.sql` |

To check phone layouts, keep `npm run dev` running and use **Mobile Preview: Show** from the VS Code command palette (extension `lirobi.phone-preview`).

There is a database test for every module: `profiles_isolation`, `savings_goals`, `transactions`, `budgets`, `pockets`, `shared_spaces`, `space_members`, `shared_goals`, `shared_transactions`, `shared_budgets`, `notifications` and `insights`. Each creates its own users inside a transaction, tries to break the balances and reach another person's records, and rolls everything back.

## Connect Supabase

1. Copy the project URL and publishable key from the Supabase dashboard into `.env.local`. Until both are set, `/login` shows these steps instead of a form.
2. Apply the database and auth settings:

   ```bash
   npx supabase login
   npx supabase link
   npx supabase db push        # tables, policies, triggers
   npx supabase config push    # redirect URLs, password rules
   ```

3. After changing the schema, regenerate the types:

   ```bash
   npx supabase gen types typescript --remote --schema public > src/lib/supabase/database.types.ts
   ```

### Before real people sign up

- **Email.** Supabase's built-in email only reaches members of your Supabase team, a few messages an hour. Add an SMTP provider under Authentication > Emails > SMTP Settings.
- **Email links.** The default templates only work in the browser that asked for the email. With SMTP in place, point the links straight at the app so they work on any device:

  | Template | Link |
  | --- | --- |
  | Confirm sign up | `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email` |
  | Reset password | `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery` |

- **Space invitations.** POCKET sends no invitation email. Whoever invites copies the link and sends it themselves, and the invited person also sees the invitation in the app once they sign in with that address. The SMTP provider above doesn't change this, because Supabase Auth only sends its own emails. To email invitations, call a transactional email service from `inviteMember` in `src/features/spaces/member-actions.ts`, with its API key in a server-only variable (no `NEXT_PUBLIC_`). The link exists only at that moment, since the database keeps a hash.
- **Your domain.** In `supabase/config.toml`, set `site_url` to it and add `https://<your-domain>/auth/callback**` to `additional_redirect_urls`, then push the config. Set both environment variables on the host.

## Structure

```
src/
  app/              Routes only. Pages fetch data and compose features.
    (app)/          Every screen inside the app shell. Needs a session
    (auth)/         Login, registration, email confirmation, password reset
    auth/callback/  Where emailed links land
  proxy.ts          Refreshes the session and redirects signed-out visitors
  components/       Shared by more than one feature
    form/           Form and dialog wrappers, one component per kind of field
    layout/         Sidebar, mobile navigation, page header
    ui/             shadcn/ui (Base UI)
  config/           Navigation
  features/<name>/  schemas, server actions, data access, types and components for one module
  lib/              Money, dates, validation, form state, Supabase clients
supabase/           Migrations, auth settings, database tests
```

Add a feature folder when the module gets its first code.

## How the money adds up

Nothing stores a balance. Views and functions in the database add up the records each time, and every page reads those.

| Figure | Comes from |
| --- | --- |
| A goal's balance | Its deposits less its withdrawals (`savings_goal_entries`). A mistake is reversed by a new entry, never edited. |
| Income and expenses | `financial_transactions` that aren't voided. Putting money in a goal or pocket is neither. |
| A budget's spending | Expenses in its category between its dates. |
| A pocket's balance | Money put in, less money taken out and expenses paid from it (`pocket_entries` and `financial_transactions.pocket_id`). A transfer is one row, so it can't be half done. |
| Not in a pocket or goal | Income less expenses, less what is in goals and pockets that aren't archived (`money_position()`). |

- **Rules that depend on a balance are database triggers**, which lock the goal or pocket first. Two requests at once can't both spend the last peso.
- **History stays.** Transactions are voided, goal entries are reversed, and goals, budgets and pockets are archived. Only a budget, or a goal or pocket that never held money, can be deleted. Edits to a transaction are kept in `financial_audit_logs`.
- **Forms choose the new record's id**, so sending one twice saves it once.
- **Every personal record has an `owner_id`** that the database sets and nobody can change. Shared records live in their own `shared_` tables, so nothing in a space can reach someone's personal finances.

## How Shared Spaces work

| | Owner | Admin | Member | Viewer |
| --- | --- | --- | --- | --- |
| See everything in the space | Yes | Yes | Yes | Yes |
| Record contributions, expenses and own settlements | Yes | Yes | Yes | No |
| Change someone else's records | Yes | Yes | No | No |
| Goals, budgets, space settings | Yes | Yes | No | No |
| Invite and remove, change roles | Everyone | Members and viewers | No | No |
| Archive the space, hand over ownership | Yes | No | No | No |

- **The database decides, not the buttons.** Policies ask `private.my_space_ids(role)`, which reads the caller's active memberships, so a guessed space id gives nothing.
- **Invitations** are single use, last 7 days, and only work for the invited address. Only a hash of the token is stored.
- **Leaving or being removed** ends access at once. The records and the name on them stay for the others.
- **Splits are exact to the centavo.** The database divides the amount and hands out leftover centavos by largest remainder. `split.ts` shows the same result in the form.
- **Settling up is a record, not a payment.** POCKET moves no money. A settlement can't be more than what is still owed.
- **`shared_activity_logs` is written by triggers only.** Nobody can add, change or remove a line through the API.
- **Notifications** are written by triggers from the activity log. A budget alerts everyone once at 85% and once over its limit.
- **Live updates** use one private Realtime channel per person. Its messages are empty. They only make the open page load again.

## How Insights works

`/insights` has an overview, income and expenses, savings, budgets, shared spaces and reports. A space also has its own Insights tab.

**One database function per page** (`insights_overview`, `insights_spending`, `insights_savings`, `insights_budgets`, `insights_shared`) adds everything up and returns one document, so the browser never downloads a transaction history to work out a total. They run with the caller's own permissions, so Row Level Security applies to them like to any other query. `insights_shared` returns nothing to someone who isn't an active member of the space.

What each figure means is written once, in `src/features/insights/definitions.ts`. The info buttons, the reports page and the downloads all show that text.

| Figure | Rule |
| --- | --- |
| Income, expenses | Records dated in the period that aren't voided. A refund is recorded as income, so it raises income instead of lowering expenses. |
| Net cash flow | Income minus expenses. |
| Savings rate | Net cash flow ÷ income. Empty without income. It says what wasn't spent, not what went into goals. |
| Added to and taken out of goals | Deposits and withdrawals, shown apart. An entry that was reversed and its reversal both drop out. Never income or spending. |
| Goal completion | Held today ÷ target, each goal capped at its target, without archived goals. |
| Budget used | Expenses in the budget's category on the budget's own days ÷ its limit. |
| Shared income and expenses | Each original record once, at its full amount, however it is split. Settlements are neither. |
| Transfers between pockets | Not counted anywhere. The money stays yours. |

- **Periods are calendar dates in Asia/Manila** and end today at the latest. "The period before" has the same length, or the same days of the month or year before.
- **Forecasts** (`forecast.ts`) divide what is left by the recent pace: what was added less what was taken out over the last 90 days, or since the first entry when that is shorter, but never fewer than 30 days. The page states this next to the date, and gives no date when nothing was added on balance.
- **Findings** (`findings.ts`) are fixed rules over the same totals. A rule whose numbers aren't there says nothing.

### Reports

`features/insights/reports/build.ts` builds one description of a report. The page previews it, `csv.ts` and `pdf.ts` write it down, so they always agree. Downloads come from `/insights/reports/export`, which checks who is signed in, validates the filters and reads with that person's permissions. The files are made on request and never stored, and the response tells every cache not to keep it.

The PDF lists the latest 300 records and the CSV all of them. The PDF uses the app's typeface, Geist (SIL Open Font License, in `reports/fonts/`), because the fonts built into PDF have no ₱. It has no emoji.

## Rules

- **Check identity where the data is.** Every Server Action and data function that touches private data starts with `requireUser()`. The proxy is only the first check. Never use `getSession()` for this.
- **Every table gets Row Level Security, explicit grants and an isolation test** in the same change as its migration.
- **Never put a secret or service-role key in this app.** It only needs the publishable key.
- **Money is integer centavos**, in code and in the database (`BIGINT`). Only `src/lib/money.ts` turns it into text, and it throws on anything that isn't a whole number.
- **Amounts are positive.** A transaction's `type` carries the direction.
- **Dates display in Asia/Manila**, through `src/lib/dates.ts`.
- **The palette is monochrome**, with light and dark values in `src/app/globals.css`. Use tokens, never hex values, so both themes work. Amber and red are only for budget status and always appear with text. Form errors use an icon, a heavier border and a message.
- **The theme follows the system** until someone picks one with the toggle.
