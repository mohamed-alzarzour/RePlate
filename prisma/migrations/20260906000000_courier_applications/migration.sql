-- CreateEnum
CREATE TYPE "CourierApplicationStatus" AS ENUM ('PENDING', 'MORE_INFO_REQUESTED', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "courier_applications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "vehicleType" "VehicleType" NOT NULL DEFAULT 'MOTORCYCLE',
    "licensePlate" TEXT,
    "licenseNumber" TEXT,
    "nationalIdNumber" TEXT,
    "licenseImageUrl" TEXT,
    "vehicleImageUrl" TEXT,
    "notes" TEXT,
    "status" "CourierApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedByAdminId" TEXT,
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "courier_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courier_application_messages" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "isFromAdmin" BOOLEAN NOT NULL DEFAULT false,
    "content" TEXT NOT NULL,
    "attachmentUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "courier_application_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "courier_applications_userId_idx" ON "courier_applications"("userId");

-- CreateIndex
CREATE INDEX "courier_applications_city_status_idx" ON "courier_applications"("city", "status");

-- CreateIndex
CREATE INDEX "courier_applications_status_idx" ON "courier_applications"("status");

-- CreateIndex
CREATE INDEX "courier_application_messages_applicationId_createdAt_idx" ON "courier_application_messages"("applicationId", "createdAt");

-- AddForeignKey
ALTER TABLE "courier_applications" ADD CONSTRAINT "courier_applications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courier_applications" ADD CONSTRAINT "courier_applications_reviewedByAdminId_fkey" FOREIGN KEY ("reviewedByAdminId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courier_application_messages" ADD CONSTRAINT "courier_application_messages_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "courier_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courier_application_messages" ADD CONSTRAINT "courier_application_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
