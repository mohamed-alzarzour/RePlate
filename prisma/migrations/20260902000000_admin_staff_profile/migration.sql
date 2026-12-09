-- Additive migration: Detailed Admin Staff Profile fields on users table
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "surname" TEXT,
  ADD COLUMN IF NOT EXISTS "employeeNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "department" TEXT,
  ADD COLUMN IF NOT EXISTS "jobTitle" TEXT,
  ADD COLUMN IF NOT EXISTS "adminNotes" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "users_employeeNumber_key" ON "users"("employeeNumber");
