# Database

PostgreSQL on Supabase. The migrations in `supabase/migrations/` are the only source of the schema. Never change it in the dashboard, or the next push will not match.

## Tables

| Module | Tables |
| --- | --- |
| People | `profiles` |
| Personal money | `transaction_categories`, `financial_transactions`, `financial_audit_logs`, `savings_goals`, `savings_goal_entries`, `budgets`, `money_pockets`, `pocket_entries` |
| Shared Spaces | `shared_spaces`, `shared_space_members`, `shared_space_invitations`, `shared_activity_logs` |
| Shared money | `shared_savings_goals`, `shared_savings_goal_entries`, `shared_transactions`, `shared_expense_splits`, `shared_settlements`, `shared_budgets` |
| Automation | `recurring_transactions`, `recurring_occurrences`, `savings_reminders`, `notifications`, `notification_settings`, `summary_schedules` |
| Receipts and suggestions | `receipts`, `suggestion_dismissals` |
| Not used | `ai_consents`, `ai_requests`, `ai_conversations`, `ai_messages`, and `receipts.reading`. The app had AI features until December 2026. Nothing writes to these any more |

The views (`*_summaries`, `*_history`, `shared_split_balances`, `shared_debts` and others) add records up. They run with the reader's own permissions (`security_invoker`).

## Conventions

- **Row Level Security is on for every table**, and grants are narrow: a migration first takes everything away from `anon` and `authenticated`, then gives back single operations, often on single columns. New tables start closed. Write down who may run a new function as well: the defaults differ between Supabase projects, and `exposure.sql` fails without it.
- **Functions that need more than the caller's rights** live in the schema `private`, which the API doesn't serve. They are `security definer` with an empty `search_path`, check `auth.uid()` themselves, and are reached through a plain wrapper in `public`.
- **The browser chooses the id of a new record**, so sending a form twice saves it once.
- **Owners are set by the database** (`default auth.uid()`), and no grant lets anyone write or change them.
- **Composite foreign keys** such as `(goal_id, owner_id)` make it impossible for a record to point at someone else's.
- **Money is `BIGINT` centavos.** Dates are calendar days in Asia/Manila. `public.today_in_manila()` is the only "today".
- **Refusals are short codes** (`settlement_too_large`), which `src/lib/supabase/save-result.ts` turns into sentences.

## Changing the schema

1. `npx supabase migration new <name>` and write the change, its grants and policies.
2. Add or extend the module's test in `supabase/tests/`.
3. Apply it to the **staging** database (`npx supabase db push`), run every test there, and look at the advisors in the dashboard.
4. Regenerate `src/lib/supabase/database.types.ts` (command in the README).
5. Production comes last, after a backup. See [DEPLOYMENT.md](DEPLOYMENT.md).

Migrations only go forward. To undo one, write another. Never edit a migration that has been applied anywhere.

## Scheduled jobs

| Job | When | What it does |
| --- | --- | --- |
| `run-automation` | Five past every hour | Due recurring transactions, reminders, summaries, alerts |
| `forget-old-ai-data` | 3:15 at night in Manila | Nothing any more. It emptied the unused AI tables above |

They need the `pg_cron` extension, which the migrations switch on. A Supabase project that is paused runs no jobs.

## Files

Four private buckets, JPEG only, up to 1 MB: `avatars`, `goal-covers`, `space-covers` and `receipts`. Paths start with the id of the person or space they belong to, and the storage policies check it. The app shows photos through links that expire.
