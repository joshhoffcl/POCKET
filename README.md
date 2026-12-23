# POCKET

Every peso has a purpose. A web app to track personal and shared money: income and expenses, savings goals, budgets, pockets, Shared Spaces with splits, analytics, reports, recurring transactions, receipt scanning and an optional AI assistant.

POCKET works with what people type in. It isn't connected to a bank or e-wallet, and it never holds or moves money.

## Run it

Node 24 and a Supabase project are needed.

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

## Connect Gemini

The AI features are optional. Without a key they say that AI isn't set up, and everything else works.

1. Make a Gemini API key in a Google project **with billing switched on**. On the unpaid service, Google may use what is sent to improve its products and have people read it, which isn't acceptable for financial records.
2. Set `GEMINI_API_KEY` in `.env.local` and on the host. It is read on the server only. Never give it the `NEXT_PUBLIC_` prefix.
3. Set a spending limit for the project in Google's console. POCKET's own limits are per person.

`GEMINI_MODEL` picks another model than the default in `src/features/ai/config.ts`. Read Google's [Gemini API terms](https://ai.google.dev/gemini-api/terms) before opening POCKET to others. They require users to be 18 or older, which the consent form asks people to confirm.

## Documentation

| | |
| --- | --- |
| [User guide](docs/USER-GUIDE.md) | What each part does, for people who use it |
| [Architecture](docs/ARCHITECTURE.md) | How the code is laid out, Insights, AI, automation, offline |
| [Database](docs/DATABASE.md) | Tables, conventions, migrations, scheduled jobs |
| [Authentication](docs/AUTHENTICATION.md) | Accounts, sessions, emails, deleting an account |
| [Security](docs/SECURITY.md) | Who can reach what, and what enforces it |
| [API](docs/API.md) | Routes, Server Actions and database functions |
| [Financial calculations](docs/FINANCIAL-CALCULATIONS.md) | Where every figure comes from |
| [Testing](docs/TESTING.md) | What is tested and how to run it |
| [Deployment](docs/DEPLOYMENT.md) | Staging, production, and the list to finish before launch |
| [Backup and recovery](docs/BACKUP-AND-RECOVERY.md) | What is backed up, and how to get it back |

## Rules

- **Check identity where the data is.** Every Server Action and data function that touches private data starts with `requireUser()`. The proxy is only the first check. Never use `getSession()` for this.
- **Every table gets Row Level Security, explicit grants and an isolation test** in the same change as its migration.
- **Never put a secret or service-role key in this app.** It only needs the publishable key.
- **Keep `GEMINI_API_KEY` on the server.** Only `src/features/ai/config.ts` reads it.
- **Money is integer centavos**, in code and in the database (`BIGINT`). Only `src/lib/money.ts` turns it into text, and it throws on anything that isn't a whole number.
- **Amounts are positive.** A transaction's `type` carries the direction.
- **Dates display in Asia/Manila**, through `src/lib/dates.ts`.
- **The logo is in `public/brand/`.** Show it with `PocketLogo` from `src/components/brand/pocket-logo.tsx`, which picks the right file for the theme. The PNG and ICO icons are drawn from `pocket-mark.svg`, so make them again when it changes.
- **The interface is monochrome**, with light and dark values in `src/app/globals.css`. The brand's green is for the logo, the app icons and the install screen, and is there as `brand-*` tokens. Use tokens, never hex values, so both themes work. Amber and red are only for budget status and always appear with text. Form errors use an icon, a heavier border and a message.
- **The theme follows the system** until someone picks one with the toggle.
