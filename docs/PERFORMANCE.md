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
- Changes (saves, deletes, imports) still call `getUser()`, which asks Supabase Auth.
  A revoked session can't change data even while its token hasn't expired yet.

## 3. What the app does

- **Lazy set content.** `getSubjects()` returns subjects and set **metadata only**: id,
  title, type, item count (computed in Postgres) and `updatedAt`, all in one SQL round
  trip. A set's content (questions, passages, base64 images) is loaded with
  `getPracticeSetContent(id)` when the set is opened, then kept in the client context
  (`ensureSetContent` in `lib/subject-context.tsx`).
  - Choosing a file starts the load at once.
  - The practice, exam and editor routes show a skeleton until the content is there
    (`lib/active-set-gate.tsx`).
- **Auth.** Locally verified claims for rendering and reads (`getSessionUser`). Changes
  use `getCurrentUser`, which calls Supabase Auth. Both are `React.cache`d per request.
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
