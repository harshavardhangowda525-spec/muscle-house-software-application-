-- Client add-ons: personal training packages, plan ribbons/conditions,
-- gender and emergency-contact relationship, enquiry requirement details.
ALTER TABLE "Customer" ADD COLUMN "emergencyContactRelation" TEXT;
ALTER TABLE "Customer" ADD COLUMN "gender" TEXT;

ALTER TABLE "MembershipPlan" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'MEMBERSHIP';
ALTER TABLE "MembershipPlan" ADD COLUMN "badge" TEXT NOT NULL DEFAULT '';
ALTER TABLE "MembershipPlan" ADD COLUMN "sessions" INTEGER;
ALTER TABLE "MembershipPlan" ADD COLUMN "conditions" TEXT NOT NULL DEFAULT '[]';

ALTER TABLE "Enquiry" ADD COLUMN "leadSource" TEXT;
ALTER TABLE "Enquiry" ADD COLUMN "wantsPersonalTraining" BOOLEAN;
ALTER TABLE "Enquiry" ADD COLUMN "comments" TEXT;
