-- Additive migration: Operating city on courier_profiles for city-scoped admin oversight
ALTER TABLE "courier_profiles"
  ADD COLUMN IF NOT EXISTS "city" TEXT;

CREATE INDEX IF NOT EXISTS "courier_profiles_city_idx" ON "courier_profiles"("city");

-- Backfill courier city from their most recent assigned delivery's restaurant city if available
UPDATE "courier_profiles" cp
SET "city" = sub."city"
FROM (
  SELECT DISTINCT ON (o."courierId") o."courierId" AS "userId", r."city"
  FROM "orders" o
  JOIN "restaurants" r ON r."id" = o."restaurantId"
  WHERE o."courierId" IS NOT NULL
  ORDER BY o."courierId", o."createdAt" DESC
) sub
WHERE cp."userId" = sub."userId" AND cp."city" IS NULL;
