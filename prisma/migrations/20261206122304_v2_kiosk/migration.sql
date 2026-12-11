-- AlterTable
ALTER TABLE "Customer" ADD COLUMN "emergencyContactRelation" TEXT;
ALTER TABLE "Customer" ADD COLUMN "gender" TEXT;

-- AlterTable
ALTER TABLE "Enquiry" ADD COLUMN "comments" TEXT;
ALTER TABLE "Enquiry" ADD COLUMN "leadSource" TEXT;
ALTER TABLE "Enquiry" ADD COLUMN "wantsPersonalTraining" BOOLEAN;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Membership" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "membershipReference" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "enquiryId" TEXT,
    "planId" TEXT NOT NULL,
    "planSnapshot" TEXT NOT NULL,
    "basePricePaise" INTEGER NOT NULL,
    "discountPaise" INTEGER NOT NULL,
    "registrationFeePaise" INTEGER NOT NULL,
    "taxPaise" INTEGER NOT NULL,
    "addOnSnapshot" TEXT,
    "addOnPaise" INTEGER NOT NULL DEFAULT 0,
    "payableAmountPaise" INTEGER NOT NULL,
    "startDate" TEXT NOT NULL,
    "expiryDate" TEXT NOT NULL,
    "membershipStatus" TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
    "activatedAt" DATETIME,
    "cancelledAt" DATETIME,
    "cancelReason" TEXT,
    "guardianName" TEXT,
    "guardianPhone" TEXT,
    "guardianConsentAt" DATETIME,
    "submissionKey" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Membership_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Membership_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Membership_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MembershipPlan" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Membership" ("activatedAt", "basePricePaise", "cancelReason", "cancelledAt", "createdAt", "customerId", "discountPaise", "enquiryId", "expiryDate", "guardianConsentAt", "guardianName", "guardianPhone", "id", "membershipReference", "membershipStatus", "payableAmountPaise", "planId", "planSnapshot", "registrationFeePaise", "startDate", "submissionKey", "taxPaise", "updatedAt") SELECT "activatedAt", "basePricePaise", "cancelReason", "cancelledAt", "createdAt", "customerId", "discountPaise", "enquiryId", "expiryDate", "guardianConsentAt", "guardianName", "guardianPhone", "id", "membershipReference", "membershipStatus", "payableAmountPaise", "planId", "planSnapshot", "registrationFeePaise", "startDate", "submissionKey", "taxPaise", "updatedAt" FROM "Membership";
DROP TABLE "Membership";
ALTER TABLE "new_Membership" RENAME TO "Membership";
CREATE UNIQUE INDEX "Membership_membershipReference_key" ON "Membership"("membershipReference");
CREATE UNIQUE INDEX "Membership_submissionKey_key" ON "Membership"("submissionKey");
CREATE INDEX "Membership_membershipStatus_idx" ON "Membership"("membershipStatus");
CREATE INDEX "Membership_customerId_idx" ON "Membership"("customerId");
CREATE INDEX "Membership_expiryDate_idx" ON "Membership"("expiryDate");
CREATE INDEX "Membership_createdAt_idx" ON "Membership"("createdAt");
CREATE TABLE "new_MembershipPlan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "duration" INTEGER NOT NULL,
    "durationUnit" TEXT NOT NULL DEFAULT 'MONTHS',
    "originalPricePaise" INTEGER NOT NULL,
    "finalPricePaise" INTEGER NOT NULL,
    "registrationFeePaise" INTEGER NOT NULL DEFAULT 0,
    "taxBasisPoints" INTEGER NOT NULL DEFAULT 0,
    "category" TEXT NOT NULL DEFAULT 'MEMBERSHIP',
    "facilities" TEXT NOT NULL DEFAULT '[]',
    "services" TEXT NOT NULL DEFAULT '[]',
    "benefits" TEXT NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_MembershipPlan" ("benefits", "createdAt", "description", "displayOrder", "duration", "durationUnit", "facilities", "finalPricePaise", "id", "isActive", "isFeatured", "name", "originalPricePaise", "registrationFeePaise", "services", "taxBasisPoints", "updatedAt") SELECT "benefits", "createdAt", "description", "displayOrder", "duration", "durationUnit", "facilities", "finalPricePaise", "id", "isActive", "isFeatured", "name", "originalPricePaise", "registrationFeePaise", "services", "taxBasisPoints", "updatedAt" FROM "MembershipPlan";
DROP TABLE "MembershipPlan";
ALTER TABLE "new_MembershipPlan" RENAME TO "MembershipPlan";
CREATE INDEX "MembershipPlan_isActive_displayOrder_idx" ON "MembershipPlan"("isActive", "displayOrder");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
