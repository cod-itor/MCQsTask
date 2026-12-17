-- Data migration: give every question a stable "id" inside PracticeSet.content.
-- Progress tracking and spaced-repetition review refer to questions by this id.
-- Only items WITHOUT an id are touched (nothing else changes), so it's safe to re-run.
-- Editors already add ids when a set is opened and saved; this covers sets that
-- were never re-saved. The server also fills missing ids on every save.

CREATE OR REPLACE FUNCTION pg_temp.with_ids(items jsonb) RETURNS jsonb
LANGUAGE sql AS $$
  SELECT coalesce(jsonb_agg(
           CASE WHEN jsonb_typeof(elem) = 'object' AND coalesce(elem->>'id', '') = ''
                THEN elem || jsonb_build_object('id', gen_random_uuid()::text)
                ELSE elem END
           ORDER BY ord), '[]'::jsonb)
  FROM jsonb_array_elements(items) WITH ORDINALITY AS t(elem, ord)
$$;

-- MCQ and listening sets: an array of questions.
UPDATE "PracticeSet"
SET content = pg_temp.with_ids(content)
WHERE type IN ('mcq', 'listening')
  AND jsonb_typeof(content) = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(content) e
    WHERE jsonb_typeof(e) = 'object' AND coalesce(e->>'id', '') = ''
  );

-- Reading sets: an array of passages, each with an array of questions.
UPDATE "PracticeSet"
SET content = (
  SELECT coalesce(jsonb_agg(
           CASE WHEN jsonb_typeof(p) = 'object' AND jsonb_typeof(p->'questions') = 'array'
                THEN p || jsonb_build_object('questions', pg_temp.with_ids(p->'questions'))
                ELSE p END
           ORDER BY ord), '[]'::jsonb)
  FROM jsonb_array_elements(pg_temp.with_ids(content)) WITH ORDINALITY AS t(p, ord)
)
WHERE type = 'reading'
  AND jsonb_typeof(content) = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(content) p
    WHERE jsonb_typeof(p) = 'object' AND (
      coalesce(p->>'id', '') = ''
      OR (jsonb_typeof(p->'questions') = 'array' AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(p->'questions') q
        WHERE jsonb_typeof(q) = 'object' AND coalesce(q->>'id', '') = ''
      ))
    )
  );
