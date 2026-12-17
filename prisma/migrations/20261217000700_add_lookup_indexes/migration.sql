-- Indexes for the lookups the app runs on every page and save.
-- Postgres doesn't index foreign keys by itself: without these, listing a user's
-- subjects and their sets, and deleting a set (which cascades to attempts, review
-- items and share links), scan whole tables.
-- Only adds indexes (no data changes); IF NOT EXISTS makes it safe to re-run.

-- A user's subjects, newest first (the dashboard's main query).
CREATE INDEX IF NOT EXISTS "Subject_userId_createdAt_idx" ON "Subject"("userId", "createdAt");

-- The sets of a subject.
CREATE INDEX IF NOT EXISTS "PracticeSet_subjectId_idx" ON "PracticeSet"("subjectId");

-- Review items of a set (questions removed in an edit; set deletion cascade).
CREATE INDEX IF NOT EXISTS "ReviewItem_practiceSetId_idx" ON "ReviewItem"("practiceSetId");

-- Attempts keep their history when a set or subject is deleted (ON DELETE SET NULL).
CREATE INDEX IF NOT EXISTS "Attempt_practiceSetId_idx" ON "Attempt"("practiceSetId");
CREATE INDEX IF NOT EXISTS "Attempt_subjectId_idx" ON "Attempt"("subjectId");
