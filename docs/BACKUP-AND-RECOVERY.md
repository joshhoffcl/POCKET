# Backup and recovery

## What has to be kept

| What | Where it lives | In a database backup |
| --- | --- | --- |
| Records, accounts, password hashes | Postgres | yes |
| Tables, rules, functions, scheduled jobs | `supabase/migrations` | rebuilt from the repository |
| Photos (receipts, covers, profile photos) | Supabase Storage | **no, copy them separately** |
| Keys and settings | Vercel and Supabase dashboards | no, keep them in a password manager |
| Drafts written offline | the person's own device | no, only they have them |

## What Supabase does by itself

| Plan | Automatic backups | You can lose |
| --- | --- | --- |
| Free | none, and the project pauses after a week without use | everything since your last own copy |
| Pro | daily, kept for 7 days | up to a day |
| Pro with point-in-time recovery (extra cost) | continuous | minutes |

Check [Supabase's page on backups](https://supabase.com/docs/guides/platform/backups) before relying on this table. Real people's records need Pro at least. None of the plans copies the photos.

## Making a copy yourself

Once a week, and before every migration on production. The Supabase CLI needs Docker for this. Check which project is linked first: `npx supabase projects list`.

```bash
mkdir backup
npx supabase db dump --remote --data-only --use-copy --schema auth,public -f backup/data.sql
for bucket in avatars goal-covers space-covers receipts; do
  npx supabase storage cp -r --experimental --remote "ss:///$bucket/" "backup/$bucket"
done
```

Keep the target folder relative: a Windows path such as `C:/…` is refused. An empty bucket gives an error, which is fine. So is the warning about circular foreign keys.

`data.sql` holds everyone's finances and password hashes. **Encrypt it, never commit it, limit who can open it, and delete it after 30 days.** The privacy policy has to name the same period, because deleted accounts stay in old copies until then.

## Getting it back

Never restore over production to try something. Restore into a new project, check it, then switch over.

1. Create a Supabase project in the same region with the same Postgres version. Link it.
2. `npx supabase db push` builds the tables, rules, functions, buckets and scheduled jobs. Don't use a schema dump instead: it leaves out the rules on photos and the trigger that creates profiles, because those belong to Storage and Auth.
3. Load the data in one go, so that it arrives completely or not at all:

   ```bash
   psql "$NEW_DATABASE_URL" --single-transaction -v ON_ERROR_STOP=1 \
     -c 'truncate public.transaction_categories cascade' \
     -f backup/data.sql \
     -c 'truncate auth.sessions cascade'
   ```

   The first line removes the categories that the migrations just made, since the records point at the ids in the backup. It also empties every table that uses them, so **check the address twice**. The last line ends all old sessions.
4. Copy each folder of photos back into its bucket with `npx supabase storage cp -r --experimental --remote`.
5. Check the result (next section).
6. Apply the settings from [DEPLOYMENT.md](DEPLOYMENT.md): site URL, email, templates, login limits.
7. Change the two Supabase variables in Vercel and deploy again. Everyone has to log in again. Their passwords still work.

If only the code is faulty, promote the previous deployment instead. If a single record is wrong, correct it in the app: `financial_audit_logs` has the earlier values.

## Checking a restored database

This gives every table and view, calculated balances included, a count and a fingerprint. Save it as a file, run it on both databases as `postgres` and compare. All lines must be the same.

```sql
select c.relname as name, f.n::text::bigint as n, coalesce(f.mark::text, '') as mark
from pg_class c, lateral (
  select (xpath('//n/text()', x))[1] as n, (xpath('//mark/text()', x))[1] as mark
  from query_to_xml(format('select count(*) as n, sum(hashtextextended(r::text, 0)) as mark from public.%I r', c.relname), false, false, '') x
) f
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
order by 1;
```

Then run `supabase/tests/exposure.sql` on the restored one. It shows that nothing is open by accident.

## What has been tried

On December 23, 2026, with test data only (449 accounts, 7,068 transactions, 50 photos):

- The copy of the data took about 75 seconds, the photos under a minute.
- Migrations and data went into an empty PostgreSQL 17 on a computer, with stand-ins for Supabase's own parts, in 13 seconds. All 46 tables and views had the same count and fingerprint, and all rules, functions and permissions were the same.
- It found a real fault: 15 functions depended on default permissions that a new project may not have. `20261224010000_state_every_permission.sql` fixed it.

Not tried yet, since it needs a second Supabase project: restoring into Supabase itself, putting the photos back, and switching over. **Do the whole list once on staging before launch, and then twice a year.**

## Who does what

Before launch, write down who makes the weekly copy, where it is kept, and who may restore. If a copy leaks, treat it as a data breach: change the keys, end all sessions, and check with the person responsible for data protection whether the National Privacy Commission and the people concerned have to be told.
