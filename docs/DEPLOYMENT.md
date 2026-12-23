# Deployment

POCKET runs on Vercel and Supabase. It needs Node 24, which `package.json` asks for.

## Environments

| | Staging | Production |
| --- | --- | --- |
| Host | Vercel, Preview deployments | Vercel, Production |
| Branch | any except `main` | `main` |
| Supabase project | its own | its own |
| People | test accounts only | real people |
| Gemini key | its own, with a low spending limit | its own, with a spending limit |

**Never point staging at the production database**, and never copy real people's records to staging.

## Environment variables

Set each one separately for Preview and Production, and mark the Gemini key as sensitive.

| Variable | Needed | |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Different per environment |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | Different per environment |
| `NEXT_PUBLIC_OPERATOR_NAME` | before launch | Who runs POCKET, for the legal pages |
| `NEXT_PUBLIC_CONTACT_EMAIL` | before launch | Shown in Settings and on the legal pages |
| `NEXT_PUBLIC_DATA_REGION` | before launch | Where the database is, such as `Singapore` |
| `GEMINI_API_KEY` | for AI | Server only |
| `GEMINI_MODEL` | no | |

`NEXT_PUBLIC_` values are built into the pages, so changing one needs a new deployment.

## A new Supabase project

1. Pick a region near the people who use POCKET.
2. `npx supabase link`, then `npx supabase db push`. Check which project is linked first: `npx supabase projects list`.
3. In `supabase/config.toml`, set `site_url` to the environment's address and add `https://<address>/auth/callback**` to `additional_redirect_urls`. Then `npx supabase config push`. Don't commit staging's address over production's. Every preview has its own address: add the exact one, never a pattern, because anyone can take a matching name on `vercel.app`.
4. **Email.** The built-in email only reaches members of your Supabase team, a few messages an hour. Add an SMTP provider under Authentication > Emails.
5. **Email links.** The default templates only work in the browser that asked for the email. Point them at the app:

   | Template | Link |
   | --- | --- |
   | Confirm sign up | `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email` |
   | Reset password | `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery` |

6. **Login limits.** Supabase counts logins per IP address, and POCKET logs people in from the server, so everyone shares the host's addresses. Raise the limits under Authentication > Rate limits, and limit each visitor on the host instead (next section).
7. On a paid plan, switch on the check for leaked passwords.
8. Run the database tests on staging and look at the Security and Performance Advisors.

## The Vercel project

Vercel's [terms](https://vercel.com/legal/terms) allow the free Hobby plan for personal or non-commercial use only. On Hobby and trial plans they also let Vercel train its AI on your content until you opt out in the account settings. Do that first, or use a paid plan.

1. Import the repository. Set the production branch to `main`.
2. **Vercel always makes the first deployment of a new project a production deployment**, [even with `--target=preview`](https://vercel.com/docs/deployments/environments). Make that one before Production has any variables. POCKET then has no database to reach, and its login page only shows setup steps.
3. Add staging's values to Preview only, then deploy a branch. Look at the address of the database in its requests before anyone logs in. Production's values come last, for the launch. The framework has to be Next.js, which a project made from the command line doesn't have until you set it.
4. Set the function region to the one next to the database (new projects start in Washington, D.C.). Every page asks the database several times, so this matters more for speed than anything in the code. The free plan allows one region.
5. Add a firewall rule that limits `POST` requests to `/login`, `/register` and `/forgot-password` for each IP address. The free plan [allows one such rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting).
6. Add the domain. HTTPS and its header come with it.

Vercel puts its feedback toolbar into previews. POCKET's Content Security Policy blocks it, so the browser console of a preview shows one message about `vercel.live`. That is expected.

## Releasing

1. All checks pass, and the list in [TESTING.md](TESTING.md) is done on staging with the same commit.
2. **Back up production** if there is a migration. See [BACKUP-AND-RECOVERY.md](BACKUP-AND-RECOVERY.md).
3. Push the migration to production, then deploy the app. Migrations have to work with the version that is still running, so remove a column one release after the code stopped using it.
4. Check after the deployment: the login page, one login, the dashboard, a download, the response headers (a signed-in page has to say `Cache-Control: private, no-store`, which the host can change), the scheduled jobs, and the logs of the first hour.

**Going back:** promote the previous deployment in Vercel. That takes back code, not migrations. A faulty migration is fixed with a new one.

## Before the first launch

- [ ] SMTP provider set, and both emails received on a phone and a computer
- [ ] Backups running, and one restored as a test
- [ ] Operator, contact and region filled in. Privacy policy and terms reviewed by a lawyer, the marked gaps closed, `isReviewed` set in `src/config/legal.ts`
- [ ] Google's [Gemini API terms](https://ai.google.dev/gemini-api/terms) read, and a spending limit set
- [ ] One real receipt and a few real questions tried with the real key
- [ ] Error monitoring chosen. The host's logs are gone too soon to read them later

## Monitoring

Nothing is sent to a monitoring service. Errors go to the host's logs as a code, without amounts, names or text. Vercel [keeps those logs](https://vercel.com/docs/logs/runtime) for one hour on the free plan and one day on Pro, so choose a service before the launch. To add a service, add `src/instrumentation.ts` with an `onRequestError`, call the service from it and from the `error.tsx` files, send only the digest, the route and the code, and add its address to `connect-src` in `next.config.ts`. It then also belongs in the privacy policy.

Scheduled jobs keep their own log in the database: `select status, return_message, start_time from cron.job_run_details order by start_time desc limit 20;`

## Space invitations

POCKET sends no invitation email. Whoever invites copies the link, and the invited person also sees the invitation in the app. To send emails, call an email service from `inviteMember` in `src/features/spaces/member-actions.ts`, with its key in a server-only variable. The link exists only at that moment, since the database keeps a hash.
