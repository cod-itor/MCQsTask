# Production database runbook (fastiMQ)

This is for the owner. It switches production from `prisma db push` to versioned
migrations, locks the tables away from Supabase's public REST API, adds the
image bucket and the tables for progress, review and share links, and moves old
base64 images into Storage.

Run every command from your own machine, against production, one step at a time.
Pass secrets inline, and don't put them in files or shell history you share.

> **Why this matters now.** Before `20261217000100_enable_rls`, Supabase's REST API
> (`/rest/v1/...`) let anyone with the public anon key read the `User`,
> `Subject` and `PracticeSet` tables. On a copy of the schema, anon reads returned
> rows. After the migration they return `401 permission denied`.

## What gets applied

| Migration | What it does | Risk |
|---|---|---|
| `0_init` | Baseline: the three existing tables. **Not run on production**. It's only marked as applied (step 3). | none |
| `20261217000100_enable_rls` | Turns on RLS (with no policies) on `User`, `Subject` and `PracticeSet`, and revokes table grants from `anon` and `authenticated`. Prisma connects as the table owner and bypasses RLS, so the app is unaffected. | low (see the owner check in step 1) |
| `20261217000200_practice_images_bucket` | Creates the public `practice-images` Storage bucket (5 MB, images only), plus policies that let a signed-in user read, upload, update and delete only inside `<their user id>/`. | low |
| `20261217000300_backfill_question_ids` | Data change: adds an `"id"` to every question (and reading passage) in `PracticeSet.content` that has none. Existing ids are never changed. Safe to re-run. | low (it's the only migration that touches content, which is why you take a backup first) |
| `20261217000400_add_attempts` | New `Attempt` table (progress history), with RLS on. | none |
| `20261217000500_add_review_items` | New `ReviewItem` table (spaced repetition), with RLS on. | none |
| `20261217000600_add_share_links` | New `ShareLink` table, with RLS on. | none |

## Env vars to add in Vercel

| Name | Needed for | Notes |
|---|---|---|
| `DIRECT_URL` | `prisma migrate` only | The Supabase **direct** connection (port 5432, `db.<ref>.supabase.co`), or the session pooler. The app works without it: Prisma Client only uses `DATABASE_URL`, and the build and app were tested with it unset. Add it so future migrations can run from CI. |

No other new env vars. Uploads use the signed-in user's session with the existing
anon key and RLS. The image migration script (step 6) needs
`SUPABASE_SERVICE_ROLE_KEY`, but only on your machine, only for that one run.
**Never add the service role key to Vercel.**

## Supabase settings to check (Dashboard, no SQL)

Sign-up, email confirmation and the `?next=` return after sign-in depend on these:

| Where | Setting | Value |
|---|---|---|
| Authentication → URL Configuration | **Site URL** | `https://mcqs-task.vercel.app` |
| Authentication → URL Configuration | **Redirect URLs** | `https://mcqs-task.vercel.app/**`. The `/**` wildcard covers `https://mcqs-task.vercel.app/auth/confirm` (the email-link handler); add that exact URL as well if you prefer explicit entries. Keep `http://localhost:3000/**` for local development. |
| Authentication → Emails → Templates → **Confirm signup** (and **Magic Link**, if used) | Body | Must include `{{ .Token }}`: the app's verify page has a box for the code from the email. Keep a confirmation link too: either the default `{{ .ConfirmationURL }}`, or `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email` (both are handled by `/auth/confirm`). |
| Authentication → Providers → Email | **Email OTP length** | `6` (the code box accepts exactly 6 digits). |

After changing them, test by signing up with a new address. Both the link and the
6-digit code should work.

### "Forgot password?" email (Authentication → Emails → Templates → **Reset Password**)

The default template (`{{ .ConfirmationURL }}`) already works: Supabase checks the
link, then sends the user to `/auth/confirm?next=/reset-password&code=…`, which signs
them in and opens the "Set a new password" page. That needs the **Redirect URLs**
entry `https://mcqs-task.vercel.app/**` above. The default link only works in the
browser where the reset was requested (the app then asks the user to request a new one).

The template below is recommended: its link works in any browser, and it includes the
6-digit code for the "or enter the code" box on the forgot-password page.

- **Subject:** `Reset your fastiMQ password`
- **Body (HTML):**

```html
<h2>Reset your fastiMQ password</h2>
<p>We got a request to reset the password for your fastiMQ account.</p>
<p>
  <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">
    Set a new password
  </a>
</p>
<p>Or enter this code on the reset page: <strong>{{ .Token }}</strong></p>
<p>The link and code expire in 1 hour and can be used once.</p>
<p>If you didn't ask for this, you can ignore this email: your password stays the same.</p>
```

`{{ .SiteURL }}` is the **Site URL** above (`https://mcqs-task.vercel.app`), so the link
always goes to production, even when the reset was requested on a preview deployment.

To test: on `/login`, choose **Forgot password?**, request a link for your own account,
open it, set a new password (you land on your sets with "Password updated"), then sign
out and sign in with the new password. An unknown address shows the same "If an account
exists…" message, by design.

## Order of operations

The code is safe to deploy **before** the migrations run. Image uploads fall back to
the old inline base64 if the bucket doesn't exist yet. The Progress, Review and
Share features need their tables, though, so run the migrations right after
deploying, or deploy straight after migrating.

### 1. Check who owns the tables

RLS is skipped for the table owner. Prisma must connect as the owner, or as a role
with `BYPASSRLS`, or the app will stop seeing data after step 4. In the Supabase SQL
editor, run:

```sql
select tablename, tableowner from pg_tables
where schemaname = 'public' and tablename in ('User','Subject','PracticeSet');
select current_user;           -- run this through the same connection string as DATABASE_URL if you can
select rolname, rolbypassrls from pg_roles where rolname in ('postgres');
```

Expected result: the owner is `postgres`, and `DATABASE_URL` connects as `postgres`
(the pooler user `postgres.<project-ref>` is the same role). If the owner is
anything else, **stop** and ask before continuing.

### 2. Back up first

Pick either option:

- Supabase Dashboard → Database → Backups: check that a recent daily backup exists, or
  create a restore point (PITR) if your plan has it. **And** take a logical dump:

```bash
# Needs Postgres 15+ client tools. Prompts for the password: nothing is stored.
pg_dump "postgresql://postgres@db.<ref>.supabase.co:5432/postgres" \
  --schema=public --format=custom --file=fastimq-before-migrations.dump
```

Keep the file somewhere safe and private. It contains user data.

### 3. Mark the baseline as already applied

Production already has the `0_init` tables (made by `db push`), so record it
without running it. First check that the schema really matches:

```bash
# Read-only: shows what production is missing compared with the new schema.
npx prisma migrate diff --from-url '<direct url>' --to-schema-datamodel prisma/schema.prisma --script
```

Expected: **only** `CREATE TABLE "Attempt"`, `"ReviewItem"` and `"ShareLink"`, with their
`CREATE INDEX` / `ADD CONSTRAINT ... FOREIGN KEY` lines. If it shows any `ALTER` or
`DROP` on `User`, `Subject` or `PracticeSet`, production doesn't match the baseline:
**stop** and ask before continuing.

Then:

```bash
DATABASE_URL='<direct url>' DIRECT_URL='<direct url>' npx prisma migrate resolve --applied 0_init
```

### 4. Apply the rest

```bash
DATABASE_URL='<direct url>' DIRECT_URL='<direct url>' npx prisma migrate deploy
DATABASE_URL='<direct url>' DIRECT_URL='<direct url>' npx prisma migrate status   # "Database schema is up to date!"
```

`migrate deploy` only applies pending migrations. It never resets anything.

### 5. Verify

1. Open the live site, sign in and check that your subjects and files are all there. Open
   a practice, an exam and a listening deck.
2. Check that the REST API is closed (the anon key is public, it's in the site's JS):

```bash
curl -s "https://<ref>.supabase.co/rest/v1/User?select=id" -H "apikey: <anon key>"
# expected: {"code":"42501",...,"message":"permission denied for table User"}
```

3. In SQL: `select tablename, rowsecurity from pg_tables where schemaname='public';`
   should show `true` for all six tables.
4. Bucket: `select id, public from storage.buckets where id='practice-images';` returns one row.
5. Finish a practice session, then open **Progress**: the session shows up.

### 6. Move old base64 images into Storage (optional, any time after step 4)

Listening images used to be saved inside `PracticeSet.content` as base64. They keep
working as they are, and a set is converted automatically the next time it's saved
in the editor. This one-off script converts everything at once, which makes the
sets much smaller (faster loading, and saves stay under the 4.5 MB request limit).

```bash
# Dry run (default): only reports what it would do.
DATABASE_URL='<direct url>' npx -y tsx scripts/migrate-images-to-storage.ts

# Apply.
DATABASE_URL='<direct url>' \
NEXT_PUBLIC_SUPABASE_URL='https://<ref>.supabase.co' \
SUPABASE_SERVICE_ROLE_KEY='<service role key>' \
npx -y tsx scripts/migrate-images-to-storage.ts --apply
```

- **Idempotent.** It only touches base64 values. Files are named by content hash, so
  a re-run (or a run that stopped half way) reuses what's already uploaded. A second
  `--apply` reports `Sets updated: 0`.
- A set someone edits while the script runs is skipped (`Sets skipped (edited)`). Just run it again.
- If an upload fails, that set is left untouched and the script exits with code 1.

## Rolling back

Prefer rolling **forward** (fix and add a new migration). If you really need to undo:

| To undo | Run (SQL editor) |
|---|---|
| Share links | `drop table "ShareLink";` |
| Review | `drop table "ReviewItem";` |
| Progress | `drop table "Attempt";` |
| Question ids | Nothing needed: extra `id` fields are harmless. To fully restore content, restore `PracticeSet` from the dump in step 2. |
| Image bucket | First empty it in Dashboard → Storage, then `delete from storage.buckets where id='practice-images';` and drop the four `practice-images: …` policies on `storage.objects`. **Only after** converting images back. Content that points to Storage URLs would break. |
| RLS | `alter table "User" disable row level security;` (and the same for `Subject` and `PracticeSet`), then `grant all on table "User","Subject","PracticeSet" to anon, authenticated;`. **Not recommended**: this reopens the data leak. |

After dropping a table, also remove its row from `_prisma_migrations`
(`delete from _prisma_migrations where migration_name = '…';`) so `migrate deploy`
can re-apply it later. To restore everything from the dump:
`pg_restore --clean --if-exists --schema=public -d "<direct url>" fastimq-before-migrations.dump`.

## From now on

- Change `prisma/schema.prisma`, then run `npx prisma migrate dev --name <change>` locally
  (never against production). Commit the new folder in `prisma/migrations/`.
- **Every new table must turn on RLS** in its migration (copy the block at the end of
  `20261217000400_add_attempts/migration.sql`). `tests/migrations-rls.test.ts`
  fails if you forget.
- Deploy schema changes with `npx prisma migrate deploy` (step 4). Don't use `db push` on
  production any more.
