# Financial calculations

Money is a whole number of centavos everywhere: `BIGINT` in the database, `number` in the code. Only `src/lib/money.ts` turns it into text, and it throws on anything that isn't a whole number. No calculation uses fractions of a centavo.

## Where each figure comes from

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

## The rules

| # | Rule | How it is kept |
| --- | --- | --- |
| 1 | A transfer between pockets is neither income nor spending | It is one `pocket_entries` row, which no income or expense total reads |
| 2 | Money put in a goal isn't an expense | Goals have their own ledger, `savings_goal_entries` |
| 3 | Splitting an expense doesn't multiply it | `shared_transactions` holds it once. `shared_expense_splits` only says who carries which part |
| 4 | Settling up isn't income | `shared_settlements` is read only to work out what is still owed |
| 5 | Voided transactions count nowhere | Every total filters on `voided_at is null` |
| 6 | Reversals leave the right balance | A reversal is an opposite entry that points at the original. A trigger copies its amount, so it can't differ |
| 7 | Every figure can be traced | Nothing is overwritten without a line in `financial_audit_logs` or `shared_activity_logs`, and nobody can edit those |
| 8 | Centavos never appear or vanish | Splits hand out leftover centavos by largest remainder: 1,000.00 between three is 333.34 + 333.33 + 333.33 |
| 9 | Simultaneous entries are all counted, and no balance goes below zero | Triggers lock the goal, pocket or expense before they check it |
| 10 | A budget counts its own days | Expenses in its category from `starts_on` to `ends_on`, in Manila dates |

`supabase/tests/insights.sql` and the test of each module compare these with amounts worked out by hand.

## Insights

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

## Shared expenses

- What a member owes is their share less their settlements that weren't cancelled. The payer owes nothing on their own expense.
- When someone deletes their account, their entries stay under “Former member”, so the others' balances don't move. The payer's own share still isn't owed to anyone: `shared_split_balances` compares payer and member in a way that also works when both are gone. Before deletion existed this couldn't come up, so no recorded balance was affected.

## Limits worth knowing

- Balances are what people typed in. POCKET is not connected to any bank or e-wallet and can't check them.
- A space has one currency, chosen when it is made. Nothing is converted.
- A refund is recorded as income, so it raises income instead of lowering expenses.
- One amount can be at most 1,000,000,000.00.
