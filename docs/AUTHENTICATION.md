# Authentication

Supabase Auth with email and password. There are no social logins and no anonymous users.

| | |
| --- | --- |
| Password | At least 10 characters with an uppercase letter, a lowercase letter and a number. Checked in the form, on the server and by Supabase |
| Email | Has to be confirmed before the first login |
| Emailed links | Work once, for one hour |
| Session | A short-lived signed token and a refresh token, in cookies that are `Secure` and `SameSite=Lax`. `src/proxy.ts` refreshes them |
| Settings | `supabase/config.toml`, applied with `npx supabase config push` |

## Who is asking?

- `getClaims()` checks the token's signature. `requireUser()` builds on it and sends anyone else to the login page. **Never use `getSession()` on the server**, because it believes whatever the cookie says.
- Every Server Action, route handler and data function asks for itself. Being sent to the login page by the proxy is only the first check.
- The database asks again, through `auth.uid()`.

## Flows

- **Register:** needs a tick for the terms, the privacy policy and being 18 or older. The version agreed to (`legal.version` in `src/config/legal.ts`) is kept with the account. An address that already has an account gets the same screen as a new one, so nobody can find out who uses POCKET.
- **Confirm and reset:** both links land on `/auth/callback`. With the templates in [DEPLOYMENT.md](DEPLOYMENT.md) they work on any device.
- **New password:** only in a session that began with an emailed link less than an hour ago. Afterwards every device is logged out.
- **Invitations:** someone who opens an invitation without a session logs in or registers first, and then continues there.
- **Log out:** ends this device's session and removes its offline drafts.

## Deleting an account

Settings > Delete account, with the password. The database checks once more that the password was given less than five minutes ago, and refuses while the person owns a space that others still use.

1. The app removes their photos. `delete_my_account()` refuses while any is left.
2. The function removes the spaces only they were in, their open invitations, and their name from other people's logs and notifications.
3. It deletes the account, and with it everything personal.

What they recorded in a space that others still use stays, under “Former member”, so the others' totals don't change. Notes and titles stay as written. Copies in backups disappear when those backups expire.

`supabase/tests/account.sql` proves each of these points.
