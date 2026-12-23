# Testing

| Level | Where | Run |
| --- | --- | --- |
| Types, lint | whole project | `npm run typecheck`, `npm run lint` |
| Unit | `src/**/*.test.ts` | `npm test` |
| Database rules | `supabase/tests/*.sql` | `npx supabase db query --remote --file supabase/tests/<name>.sql` |
| Every push to `main` and every pull request | `.github/workflows/check.yml` | types, lint, unit tests, build, known vulnerabilities |

## Unit tests

They cover the parts that decide something without a database: money and dates, validation, splits, budget periods and status, forecasts, findings, suggestions, recurring dates, reading receipts, checking the assistant's answers, and offline drafts. They use Node's own test runner, so a tested file imports with relative paths and the `.ts` ending.

## Database tests

One for each module, plus:

- `insights.sql` compares every figure with amounts worked out by hand,
- `account.sql` covers deleting an account and exporting data,
- `exposure.sql` checks that nothing in the whole database is open by accident.

Each makes its own people inside a transaction, tries to break balances and to reach other people's records, and rolls everything back. Still, **run them against staging, not production**.

A new table needs a test in the same change as its migration.

## Before a release

Run these by hand on staging, on a production build (`npm run build && npm start`), with test accounts:

1. Register, confirm the address, log in, create a goal, add to it, record an expense, set a budget. The dashboard and Insights show the same totals.
2. Create a space, invite a second account, accept. Both add to a shared goal. Record an expense, split it, settle it.
3. Turn an AI feature on, ask a question, compare the answer with Insights, turn it off. The assistant refuses.
4. Scan a receipt, correct what was read, save it. One transaction appears.
5. Install the app, switch the connection off, write a transaction, switch it on. It is saved once.
6. Download your data, then delete the account. The other member still sees the shared history.
7. Look at the main pages at 320, 390, 768 and 1280 pixels, in light and dark, and go through a form with the keyboard alone.

There are no automated browser tests in the repository. If releases become frequent, automate this list first.
