# Performance notes

How the app keeps clicks fast, and the settings to check in Vercel and Supabase.

## Where the time goes

Every page the server renders pays for its round trips to Supabase (Auth and Postgres).
Those round trips are only short when the **Vercel Functions run in the same region as
the Supabase project**. With the functions in `iad1` (Washington DC) and the database in
Asia, each query crosses the Pacific (about 200 ms or more per round trip). That is
slower than everything else in this file put together.

## 1. Match the Functions region to the Supabase region (owner action)

1. Find the Supabase region: Supabase dashboard, then **Project Settings, General**
   (for example "Southeast Asia (Singapore)", which is `ap-southeast-1`).
2. Pick the matching Vercel region:

   | Supabase region | Vercel region |
   | --- | --- |
   | ap-southeast-1 (Singapore) | `sin1` |
   | ap-northeast-1 (Tokyo) | `hnd1` |
   | ap-northeast-2 (Seoul) | `icn1` |
   | ap-south-1 (Mumbai) | `bom1` |
   | ap-southeast-2 (Sydney) | `syd1` |
   | us-east-1 (N. Virginia) | `iad1` |
   | us-west-1 (N. California) | `sfo1` |
   | eu-central-1 (Frankfurt) | `fra1` |
   | eu-west-1 (Ireland) | `dub1` |
   | eu-west-2 (London) | `lhr1` |

3. Set it in **one** of these two ways:
   - **Vercel dashboard (no code change):** Project, **Settings, Functions, Function
     Region**, choose the region, then redeploy.
   - **In the repo:** add a `vercel.json` at the root, for example:

     ```json
     { "regions": ["sin1"] }
     ```

     The repo has no `vercel.json` on purpose: the region is set once the Supabase
     region is confirmed.
4. Check it: in the browser's network tab, the response header `x-vercel-id` reads
   `<edge>::<function region>-…`, for example `sin1::sin1-…`. The second part must be
   the new region.

The proxy (`proxy.ts`) runs where Vercel decides for the project. It no longer calls
Supabase on each request (see section 2), so its region matters much less.

## 2. Supabase Auth: JWT signing keys (owner check)

`proxy.ts`, the `(Main)` layout and read-only data use `supabase.auth.getClaims()`.
With **asymmetric JWT signing keys** (ECC or RSA), this checks the session token's
signature locally against the project's public keys. The keys are fetched once and
cached, so there is **no Auth request per page**. With the legacy shared JWT secret
(HS256), `getClaims()` still works but falls back to a `getUser()` network call each
time.

- **Check:** Supabase dashboard, **Project Settings, JWT Keys**. The current key should
  be "ECC (P-256)" or "RSA". If it still says "Legacy HS256 (Shared Secret)", migrate to
  signing keys, following Supabase's "JWT signing keys" guide. Running both during the
  rotation is supported and logs nobody out.

### Auth checks: which call where

| Work | Check | Network call to Supabase Auth? |
| --- | --- | --- |
| Proxy (every page and action request) | `getClaims()` | No (ES256 key, cached) |
| Rendering pages, reading data | `getSessionUser()` (`getClaims()`) | No |
| Saves, renames, deletes, share links, progress, review answers, imports | `getSessionUser()` (`getClaims()`) | No |
| Changing the password or email, deleting the account | `getCurrentUser()` (`getUser()`) | Yes |

Checking the token's ES256 signature on the server is Supabase's recommended way to
authenticate requests. The one trade-off: a token stays valid until it expires (the
project's JWT expiry, one hour by default) even if the session was revoked a moment
ago, for example by signing out on another device. During that window the old token
can still change that user's own data. It can never touch another user's data: every
query checks ownership in the database (`userId` on the subject, `ownerId` on share
links). Signing out on the same device removes the cookies at once. A shorter access
token expiry (in Supabase's JWT settings) shortens the window, at the cost of more
frequent token refreshes.

The session cookie is refreshed only when the token is within 90 seconds of expiring
(the Supabase client's own rule). Otherwise the proxy does no network work at all.

## 3. Database connection string (owner action)

How Prisma connects decides how many round trips **every query** costs. Measured
locally with 150 ms added per round trip:

| `DATABASE_URL` | Round trips per query | One simple save |
| --- | --- | --- |
| Transaction pooler (port 6543) with `?pgbouncer=true` | **about 6** (`DEALLOCATE ALL`, `BEGIN`, the query in two steps, `COMMIT`) | about 1.1–1.5 s |
| Session pooler (port 5432 on the pooler host), no `pgbouncer` flag | **1** (2 the first time a query runs on a connection) | about 0.5–0.7 s |

With `pgbouncer=true`, Prisma can't reuse prepared statements, so it wraps every query
in its own transaction. Recommended:

- **Use the session pooler.** Supabase dashboard: **Connect** (top bar), then **ORMs,
  Prisma**, or **Connection string, Session pooler**. Then in Vercel: **Settings,
  Environment Variables**, set
  `DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?connection_limit=1`.
  Redeploy.
  - `connection_limit=1`: one connection per function instance. With Fluid compute
    (below), one instance serves many requests, so the session pool (its size is shown
    in Supabase under **Database, Settings, Connection pooling**) is plenty for this app.
  - Keep `DIRECT_URL` as it is (the direct connection). Only `prisma migrate` uses it.
- **If the transaction pooler (6543) must stay** (very many concurrent users), keep
  `?pgbouncer=true&connection_limit=1`; that is the only safe setting there. The code
  already keeps every save to as few statements as possible, which matters most in
  this mode.

Never commit these values: they live only in Vercel's environment variables.

## 4. Vercel Fluid compute (owner action)

Fluid compute lets one function instance handle many requests at once, and keeps
instances warm longer. That means fewer cold starts, each of which costs a new database
connection (TCP, TLS and login, several round trips) and the Prisma engine start-up.

- Vercel: Project, **Settings, Functions, Fluid Compute**, turn it **on**, then
  redeploy. It's the default for new projects; older ones may still have it off.
- The Prisma client is created once per instance (`lib/prisma.ts`) and reused by every
  request on it.

## 5. What the app does

- **Lazy set content.** `getSubjects()` returns subjects and set **metadata only**: id,
  title, type, item count (computed in Postgres) and `updatedAt`, all in one SQL round
  trip. A set's content (questions, passages, base64 images) is loaded with
  `getPracticeSetContent(id)` when the set is opened, then kept in the client context
  (`ensureSetContent` in `lib/subject-context.tsx`).
  - Choosing a file starts the load at once.
  - The practice, exam and editor routes show a skeleton until the content is there
    (`lib/active-set-gate.tsx`).
- **Auth.** Locally verified claims for rendering, reads and ordinary changes
  (`getSessionUser`). `getCurrentUser` (a Supabase Auth call) is kept only for
  password, email and account changes. Both are `React.cache`d per request.
- **One statement per save.** Creating, saving, renaming and deleting a file are each a
  single SQL statement with the ownership check inside it. A save no longer sends the
  content back unless the server changed it (for example by adding question ids), so
  saving a listening set with images doesn't download it again. Clean-up that nothing
  waits for runs after the response (`after()` from `next/server`): removing review
  items of deleted questions, and adding wrong answers to Review.
- **Proxy.** It runs on page and action requests only: static files (images, icons,
  fonts, media, `robots.txt`, source maps, `sw.js`, the manifest) skip it entirely.
  Prefetch requests are not skipped: a prefetched page is shown later without asking
  the server again, so it must already include the sign-in redirects.
- **User row.** The "ensure user" write only runs when the user's row is missing or its
  email changed. Whether it's needed is known from the same query, so it isn't an extra
  round trip.
- **Router cache.** `experimental.staleTimes.dynamic = 30` reuses recently rendered
  pages for back/forward and revisits. Progress and Review refresh in the background
  when they're reused (`lib/refresh-on-revisit.tsx`).
- **Instant feedback.** `app/(Main)/loading.tsx` shows a skeleton as soon as a link is
  clicked, and the file picker prefetches the practice and editor pages in full.
- **Indexes.** Migration `20261217000700_add_lookup_indexes` adds indexes on the foreign
  keys used by the dashboard query and by set deletion. It only creates indexes
  (`IF NOT EXISTS`), so it's safe to apply after the other migrations.

## Measuring locally

These numbers come from a production build against the local Supabase, with 150 ms
added to every round trip to Auth and Postgres. The test account had 15 sets, about
2.6 MB of content including two listening sets with images.

| | Before | After |
| --- | --- | --- |
| Hard load of `/mcqs`: HTML size | 2,617 KB | 43 KB |
| Hard load of `/mcqs`: TTFB | 1,126 ms | 192 ms |
| Hard load: Supabase Auth calls | 4 | 0 |
| Hard load: DB round trips | 8 | 3 |
| Client click (for example dashboard to practice): Auth calls | 1 | 0 |
| Client click: page request | about 200 ms | about 10–35 ms |
| Opening a set the first time (one-off content load) | (already in the page) | 165–335 ms; 770 KB for the largest listening set |
| Revisit within 30 s | new server request | none (router cache) |

### Saves, renames and deletes

Same setup, transaction pooler with `pgbouncer=true` (the slowest case). The figures are
Supabase Auth calls / DB round trips the user waits for, before → after:

| Action | Before | After |
| --- | --- | --- |
| Create, rename, favourite or delete a subject | 1 / 6 | 0 / 6 |
| Create a file | 1 / 12 | 0 / 6 |
| Save a file (MCQ) | 1 / 21 | 0 / 6 (review clean-up after the response) |
| Rename a file | 1 / 16 | 0 / 6 |
| Delete a file | 1 / 15 | 0 / 6 |
| Load a file's content | 0 / 6 | 0 / 6 |
| Share: check / create / turn off a link | 1 / 12, 1 / 19, 1 / 12 | 0 / 6, 0 / 12, 0 / 6 |
| Record a finished practice (progress) | 1 / 27 | 0 / 6 (review items after the response) |

With the session pooler (section 3), divide the DB column by about 6: every action
above becomes one DB round trip.
