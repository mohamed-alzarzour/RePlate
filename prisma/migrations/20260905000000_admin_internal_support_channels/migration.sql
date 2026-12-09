-- CreateEnum
CREATE TYPE "TicketChannel" AS ENUM ('CUSTOMER_SUPPORT', 'ADMIN_INTERNAL');

-- AlterTable
ALTER TABLE "support_tickets"
ADD COLUMN "channel" "TicketChannel" NOT NULL DEFAULT 'CUSTOMER_SUPPORT',
ADD COLUMN "targetAdminId" TEXT,
ADD COLUMN "handledByAdminId" TEXT;

-- CreateIndex
CREATE INDEX "support_tickets_channel_targetAdminId_idx" ON "support_tickets"("channel", "targetAdminId");

-- CreateIndex
CREATE INDEX "support_tickets_channel_region_idx" ON "support_tickets"("channel", "region");

-- CreateIndex
CREATE INDEX "support_tickets_handledByAdminId_idx" ON "support_tickets"("handledByAdminId");

-- AddForeignKey
ALTER TABLE "support_tickets"
ADD CONSTRAINT "support_tickets_targetAdminId_fkey"
FOREIGN KEY ("targetAdminId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets"
ADD CONSTRAINT "support_tickets_handledByAdminId_fkey"
FOREIGN KEY ("handledByAdminId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
