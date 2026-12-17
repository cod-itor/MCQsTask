-- Security: lock the app tables away from Supabase's auto-generated REST/GraphQL API.
--
-- Supabase exposes every table in the `public` schema through PostgREST to the
-- `anon` and `authenticated` roles. The app never uses that API: all reads and
-- writes go through Prisma, which connects as the table owner and therefore
-- bypasses RLS. So we turn RLS on with NO policies (deny everything over REST)
-- and also revoke the table grants from the API roles.
--
-- Every new app table must do the same in its own migration
-- (tests/migrations-rls.test.ts checks this).

ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Subject" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PracticeSet" ENABLE ROW LEVEL SECURITY;

-- The API roles only exist on Supabase (not on a plain Postgres / Prisma shadow DB).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE "User", "Subject", "PracticeSet" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE "User", "Subject", "PracticeSet" FROM authenticated';
  END IF;
END
$$;
