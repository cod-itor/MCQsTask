import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Every Prisma model lives in Supabase's `public` schema, which the REST API
// exposes to the anon key unless RLS is on. This guards against a new model
// being added without a migration that locks it down.

const root = join(__dirname, "..")
const schema = readFileSync(join(root, "prisma/schema.prisma"), "utf8")
const migrationsDir = join(root, "prisma/migrations")
const allSql = readdirSync(migrationsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => readFileSync(join(migrationsDir, d.name, "migration.sql"), "utf8"))
  .join("\n")

const models = [...schema.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1])

describe("migrations", () => {
  it("finds the models", () => {
    expect(models).toContain("PracticeSet")
  })

  it.each(models)("enables RLS on %s", (model) => {
    expect(allSql).toContain(`ALTER TABLE "${model}" ENABLE ROW LEVEL SECURITY`)
  })

  it.each(models)("creates %s in a migration", (model) => {
    expect(allSql).toContain(`CREATE TABLE "${model}"`)
  })
})
