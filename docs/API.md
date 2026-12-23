# API

POCKET has no public API. These are the ways in, all for the app itself.

## Route handlers

| Route | Method | Who | What |
| --- | --- | --- | --- |
| `/api/assistant` | POST, JSON up to 4,000 characters | Signed in, with AI consent | One question, answered with figures from read-only lookups. `401` no session, `403` no consent, `404` no access to the space, `429` over the limit, `503` no AI key |
| `/insights/reports/export` | GET `format=csv` or `pdf`, plus the report's filters | Signed in. A space's report needs membership, otherwise `404` | The report as a file |
| `/settings/export` | GET | Signed in | Everything the person stored, as JSON |
| `/auth/callback` | GET | Anyone with an emailed link | Turns the link into a session |
| `/sw.js` | GET | Anyone | The service worker |

## Server Actions

In `src/features/<name>/*actions.ts`. All take a form, check the session, validate with the Zod schema next to them, and return a `FormState`: `status`, `message`, and `errors` by field.

| Feature | Actions |
| --- | --- |
| Accounts | register, log in, log out, resend, reset, name and photo, delete account |
| Transactions | add, update, void. The same for shared ones, plus settlements |
| Goals, budgets, pockets | create, update, archive, restore, delete when unused. Goals: add, correct and reverse entries. Pockets: move money |
| Shared Spaces | create, update, archive, invite, renew, cancel, respond, change role, remove or leave, transfer ownership |
| Automation | recurring transactions, reminders, notification choices |
| AI | consent, chats, receipts, explanations |
| Offline | `sendDraft` saves a transaction written without a connection |

## Database functions

Those in `public` can be called by signed-in people, and only do what the caller may do. The most important ones:

| Function | What it does |
| --- | --- |
| `money_position()`, `transaction_totals(…)`, `insights_*(…)` | Totals |
| `create_savings_goal(…)`, `create_money_pocket(…)` | A record together with its first amount |
| `correct_goal_entry(…)`, `correct_shared_goal_entry(…)` | A reversal and its replacement in one step |
| `invite_to_space(…)`, `respond_to_space_invitation(…)`, `set_space_member_role(…)`, `transfer_space_ownership(…)`, `end_space_membership(…)` | Membership |
| `confirm_receipt(…)`, `record_occurrence(…)` | Turn a draft or a due plan into a transaction, once |
| `begin_ai_request(…)`, `finish_ai_request(…)` | Consent, limits and usage of the AI |
| `export_my_data()`, `account_files()`, `delete_my_account()` | A copy of everything, and leaving |
