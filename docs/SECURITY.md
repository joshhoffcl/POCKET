# Security

## What enforces what

| Threat | Protection |
| --- | --- |
| Reading or changing someone else's records | Row Level Security on every table, on top of `requireUser()` in the app. Changing an id in a request finds nothing |
| Taking over a record | Owner columns are set by the database and can't be written |
| Requests from other sites (CSRF) | Server Actions compare origin and host, cookies are `SameSite=Lax`, and `/api/assistant` only takes JSON |
| Script in a title, note or name (XSS) | React shows everything as text, there is no `dangerouslySetInnerHTML` with people's words, and the Content Security Policy blocks scripts from other sites |
| SQL injection | Every query goes through the Supabase client or typed function arguments. Search text is escaped in `src/lib/supabase/list.ts` |
| Formulas in a downloaded CSV | Text that a spreadsheet would run is written as text |
| Being sent to another site | Redirects only go to fixed paths. The invitation cookie has a strict pattern |
| Harmful uploads | The browser redraws every image as a JPEG, the server checks its first bytes, and the buckets only take JPEG up to 1 MB |
| Private files | All buckets are private, and links to photos expire |
| Instructions hidden in a record or receipt (prompt injection) | The model can only call read-only lookups with the person's own rights. It can't write, and an answer with an amount that no lookup returned is refused |
| Too many requests | AI: 8 a minute and 100 a day per person, counted in the database. Login and email: Supabase's own limits. See [DEPLOYMENT.md](DEPLOYMENT.md) for what to add on the host |
| Data in shared caches | Private responses say `private, no-store` |

## Headers

`next.config.ts` sets them for production builds: `Content-Security-Policy`, `Permissions-Policy`, `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy`. The host adds `Strict-Transport-Security`.

The policy allows inline scripts from POCKET itself. Pages are partly made at build time, and those parts can't carry the one-time code (nonce) that a stricter policy needs. Scripts, connections and frames from other sites are blocked. Reconsider this if POCKET ever shows HTML that people wrote.

## Shared Spaces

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

## Secrets

| Variable | Where it may be |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public by design. Row Level Security is what protects the data |
| `GEMINI_API_KEY` | Server only |
| Supabase secret or `service_role` key, database password | Not used by the app. Never put them in it |

If a key gets out: make a new one, put it on the host, deploy, then switch off the old one. Removing it from git isn't enough, because history and copies remain.

## Logs

Server logs hold error codes and never amounts, titles, questions, answers or addresses.

## Checks

- `supabase/tests/exposure.sql` fails when any table lacks Row Level Security, when something is open to visitors, or when a function runs with more rights than it should.
- `npm audit` runs on every push.
- Look at the Security Advisor in the Supabase dashboard after each migration.

## Reporting a problem

Write to the contact address in the privacy policy. Please don't open a public issue for it.
