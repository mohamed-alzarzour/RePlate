-- Additive migration: 3-tier Admin Pyramid Hierarchy (GLOBAL -> REGION -> CITY)
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "adminTier" TEXT NOT NULL DEFAULT 'CITY',
  ADD COLUMN IF NOT EXISTS "adminScopeRegion" TEXT,
  ADD COLUMN IF NOT EXISTS "supervisorId" TEXT;

-- Self-referencing foreign key for explicit supervisor -> subordinate pyramid link
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_supervisorId_fkey'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_supervisorId_fkey"
      FOREIGN KEY ("supervisorId") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "users_supervisorId_idx" ON "users"("supervisorId");

-- Backfill existing Global Super Admins (empty adminJurisdiction)
UPDATE "users"
SET "adminTier" = 'GLOBAL'
WHERE "role" = 'ADMIN'
  AND ("adminJurisdiction" IS NULL OR cardinality("adminJurisdiction") = 0);
