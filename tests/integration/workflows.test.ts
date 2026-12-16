import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@/server/db';
import { paths } from '@/server/env';
import { saveSettings, getSettings } from '@/server/settings';
import { createPlan, updatePlan } from '@/server/services/plans';
import { createDraft, publishTerms, needsTermsAcceptance } from '@/server/services/terms';
import { createKioskEnquiry, lookupForContinuation, setEnquiryStatus } from '@/server/services/enquiries';
import {
  createKioskRegistration, declarePayment, verifyPayment, rejectPayment, getPaymentScreen, convertEnquiryByStaff, cancelMembership, expireMemberships, checkAge,
} from '@/server/services/memberships';
import { generateEnquiryPdf, generateMembershipPdf } from '@/server/services/documents';
import { createBackup, validateBackup, restoreBackup, backupPath } from '@/server/services/backup';
import { createAdminUser } from '@/server/services/users';
import { login, sessionFromToken } from '@/server/auth';
import { issueKioskToken, verifyKioskToken } from '@/server/tokens';
import { markDistinct } from '@/server/services/customers';
import { todayISO, addDays, computeExpiry } from '@/lib/dates';
import { parseSnapshot, planTitle } from '@/lib/plan';

const key = () => crypto.randomBytes(16).toString('hex');
let adminId: string;
let quarterlyId: string;
let monthlyId: string;
let phoneSeq = 10000;
const nextPhone = () => `98${String(++phoneSeq).padStart(8, '0')}`;
const details = (name: string, phone = nextPhone()) => ({ fullName: name, phone, gender: 'FEMALE', dateOfBirth: '1995-05-05', email: 'test@example.com' });

async function activeTermsId() {
  return (await prisma.termsVersion.findFirstOrThrow({ where: { isActive: true } })).id;
}

beforeAll(async () => {
  const s = await getSettings();
  await saveSettings({ ...s, gymName: 'Test Gym', payment: { ...s.payment, mode: 'UPI_ID', upiId: 'testgym@okaxis', payeeName: 'Test Gym' } });
  const admin = await createAdminUser({ username: 'owner', displayName: 'Owner', password: 'StrongPass123', role: 'OWNER' });
  adminId = admin.id;
  monthlyId = (await createPlan({ name: 'Monthly', duration: 1, durationUnit: 'MONTHS', originalPrice: '1500', finalPrice: '1500', benefits: ['Gym floor'] }, adminId)).id;
  quarterlyId = (await createPlan({ name: 'Quarterly', duration: 3, durationUnit: 'MONTHS', originalPrice: '4500', finalPrice: '4000', registrationFee: '500', taxPercent: 18, benefits: ['Classes'] }, adminId)).id;
});

describe('terms gate', () => {
  it('blocks registration until official terms are published', async () => {
    await expect(createKioskRegistration({ details: details('No Terms'), planId: monthlyId, startDate: todayISO(), submissionKey: key() }, null))
      .rejects.toMatchObject({ code: 'TERMS_NOT_CONFIGURED' });
  });
  it('blocks registration with demo terms outside demo mode', async () => {
    const d = await createDraft({ version: 'DEMO', content: '# Demo\n1.1 Demonstration text for testing only.', effectiveDate: todayISO() }, adminId);
    await prisma.termsVersion.update({ where: { id: d.id }, data: { isDemo: true } });
    await publishTerms(d.id, adminId);
    await expect(createKioskRegistration({ details: details('Demo Terms'), planId: monthlyId, startDate: todayISO(), acceptTerms: true, termsVersionId: d.id, submissionKey: key() }, null))
      .rejects.toMatchObject({ code: 'TERMS_NOT_CONFIGURED' });
  });
  it('publishes official terms (long, multi-page)', async () => {
    const clauses = Array.from({ length: 80 }, (_, i) => `${Math.floor(i / 10) + 1}.${(i % 10) + 1} Clause ${i + 1}: ${'The member agrees to the reasonable rules of the gym. '.repeat(3)}`);
    const content = Array.from({ length: 8 }, (_, s) => `# ${s + 1}. Section ${s + 1}\n` + clauses.slice(s * 10, s * 10 + 10).join('\n')).join('\n\n');
    const d = await createDraft({ version: '1.0', content, effectiveDate: todayISO() }, adminId);
    const t = await publishTerms(d.id, adminId);
    expect(t.isActive).toBe(true);
    expect(await prisma.termsVersion.count({ where: { isActive: true } })).toBe(1);
  });
});

describe('enquiry workflow', () => {
  let ref = '';
  let phone = '';
  it('saves an enquiry without payment and is idempotent on resubmission', async () => {
    phone = nextPhone();
    const submissionKey = key();
    const input = { wantsPersonalTraining: false, details: details('Priya Enquirer', phone), planId: quarterlyId, acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey };
    const r = await createKioskEnquiry(input);
    expect(r.enquiryReference).toMatch(/^GYM-ENQ-\d{4}-0001$/);
    const again = await createKioskEnquiry(input);
    expect(again.enquiryReference).toBe(r.enquiryReference);
    expect(await prisma.enquiry.count()).toBe(1);
    ref = r.enquiryReference;
    const e = await prisma.enquiry.findUniqueOrThrow({ where: { enquiryReference: ref }, include: { termsAcceptances: true } });
    expect(e.status).toBe('NEW');
    expect(e.termsAcceptances).toHaveLength(1);
    expect(parseSnapshot(e.interestedPlanSnapshot)?.breakdown.payableAmountPaise).toBe(531000);
  });

  it('saves an enquiry with no terms step; terms are accepted later, when the customer joins', async () => {
    const e = await createKioskEnquiry({ wantsPersonalTraining: true, details: details('No Terms Step'), planId: quarterlyId, submissionKey: key() });
    const row = await prisma.enquiry.findUniqueOrThrow({ where: { id: e.enquiryId }, include: { termsAcceptances: true } });
    expect(row.termsAcceptances).toHaveLength(0);
    expect((await needsTermsAcceptance(row.customerId)).required).toBe(true);
    // A stale acceptance from an old kiosk screen is not recorded against the current terms.
    const stale = await createKioskEnquiry({ wantsPersonalTraining: false, details: details('Stale Terms'), acceptTerms: true, termsVersionId: 'old-version', submissionKey: key() });
    expect(await prisma.termsAcceptance.count({ where: { enquiryId: stale.enquiryId } })).toBe(0);
  });

  it('rejects lookup with a wrong reference or wrong phone without revealing which', async () => {
    await expect(lookupForContinuation({ phone, reference: 'GYM-ENQ-2026-9999' }, '10.0.0.1')).rejects.toMatchObject({ code: 'NO_MATCH' });
    await expect(lookupForContinuation({ phone: '9999999999', reference: ref }, '10.0.0.1')).rejects.toMatchObject({ code: 'NO_MATCH' });
  });

  it('rate-limits repeated lookup attempts', async () => {
    let limited = false;
    for (let i = 0; i < 12; i++) {
      try { await lookupForContinuation({ phone: '9876500000', reference: 'GYM-ENQ-2026-0500' }, '10.0.0.99'); }
      catch (e) { if ((e as { code?: string }).code === 'RATE_LIMITED') { limited = true; break; } }
    }
    expect(limited).toBe(true);
  });

  it('retrieves the enquiry with mobile + reference, discloses price changes, and converts without a duplicate customer', async () => {
    await updatePlan(quarterlyId, { name: 'Quarterly', duration: 3, durationUnit: 'MONTHS', originalPrice: '5000', finalPrice: '4500', registrationFee: '500', taxPercent: 18 }, adminId);
    const r = await lookupForContinuation({ phone, reference: ref }, '10.0.0.2');
    expect(r.kind).toBe('enquiry');
    if (r.kind !== 'enquiry') return;
    expect(r.previousPrice?.payablePaise).toBe(531000);
    expect(r.currentPrice?.payablePaise).toBe(590000);
    expect(r.termsAcceptanceRequired).toBe(false);
    const claim = verifyKioskToken(r.token, 'enquiry')!;
    const customersBefore = await prisma.customer.count();
    const reg = await createKioskRegistration({ details: details('Priya Enquirer', phone), planId: quarterlyId, startDate: todayISO(), submissionKey: key() }, claim.id);
    expect(await prisma.customer.count()).toBe(customersBefore);
    const m = await prisma.membership.findUniqueOrThrow({ where: { membershipReference: reg.membershipReference }, include: { enquiry: true } });
    expect(m.enquiry?.enquiryReference).toBe(ref);
    expect(m.payableAmountPaise).toBe(590000);
    expect(m.membershipStatus).toBe('PENDING_PAYMENT');

    // Customer declares payment: membership must NOT activate.
    await declarePayment(m.id, 'UTR123456789');
    const after = await prisma.membership.findUniqueOrThrow({ where: { id: m.id }, include: { payments: true, enquiry: true } });
    expect(after.membershipStatus).toBe('AWAITING_VERIFICATION');
    expect(after.payments[0].status).toBe('AWAITING_VERIFICATION');
    expect(after.enquiry?.status).toBe('READY');

    // Staff verifies → active, enquiry converted, audit logged.
    await verifyPayment(after.payments[0].id, { method: 'UPI', confirmReceived: true, note: 'matched' }, adminId);
    const done = await prisma.membership.findUniqueOrThrow({ where: { id: m.id }, include: { enquiry: true, payments: true } });
    expect(done.membershipStatus).toBe('ACTIVE');
    expect(done.enquiry?.status).toBe('CONVERTED');
    expect(done.enquiry?.convertedAt).toBeTruthy();
    expect(done.payments[0].verifiedById).toBe(adminId);
    expect(await prisma.auditLog.count({ where: { action: 'PAYMENT_VERIFIED', entityId: done.payments[0].id } })).toBe(1);
  });

  it('a historical registration keeps its price snapshot after plan edits', async () => {
    const m = await prisma.membership.findFirstOrThrow({ where: { planId: quarterlyId } });
    await updatePlan(quarterlyId, { name: 'Quarterly Plus', duration: 3, durationUnit: 'MONTHS', originalPrice: '9000', finalPrice: '9000' }, adminId);
    const again = await prisma.membership.findUniqueOrThrow({ where: { id: m.id } });
    expect(again.payableAmountPaise).toBe(590000);
    expect(parseSnapshot(again.planSnapshot)?.name).toBe('Quarterly');
  });
});

describe('new registration & payments', () => {
  it('requires explicit terms acceptance', async () => {
    await expect(createKioskRegistration({ details: details('No Accept'), planId: monthlyId, startDate: todayISO(), acceptTerms: false, submissionKey: key() }, null))
      .rejects.toMatchObject({ code: 'TERMS_REQUIRED' });
  });

  it('creates a pending registration, payment QR, and handles rejection', async () => {
    const r = await createKioskRegistration({ details: details('Rahul New'), planId: monthlyId, startDate: addDays(todayISO(), 3), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() }, null);
    const m = await prisma.membership.findUniqueOrThrow({ where: { membershipReference: r.membershipReference }, include: { payments: true } });
    expect(m.expiryDate).toBe(computeExpiry(addDays(todayISO(), 3), 1, 'MONTHS'));
    expect(m.payments[0].status).toBe('PENDING');
    const screen = await getPaymentScreen(m.id);
    expect(screen.qr.kind).toBe('GENERATED');
    if (screen.qr.kind === 'GENERATED') {
      expect(screen.qr.uri).toContain('am=1500.00');
      expect(screen.qr.uri).toContain('pa=testgym%40okaxis');
      expect(screen.qr.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    }
    await declarePayment(m.id, null);
    const p = await prisma.payment.findFirstOrThrow({ where: { membershipId: m.id, status: 'AWAITING_VERIFICATION' } });
    await rejectPayment(p.id, 'No matching payment', adminId);
    const after = await prisma.membership.findUniqueOrThrow({ where: { id: m.id }, include: { payments: { orderBy: { createdAt: 'asc' } } } });
    expect(after.membershipStatus).toBe('PENDING_PAYMENT');
    expect(after.payments.map((x) => x.status)).toEqual(['REJECTED', 'PENDING']);
    await expect(verifyPayment(p.id, { confirmReceived: true }, adminId)).rejects.toThrow();
    // Verifying without the explicit confirmation is refused.
    await expect(verifyPayment(after.payments[1].id, {}, adminId)).rejects.toThrow();
  });

  it('shows the uploaded merchant QR in merchant mode', async () => {
    const s = await getSettings();
    await saveSettings({ ...s, payment: { ...s.payment, mode: 'MERCHANT_QR', merchantQrFile: 'a'.repeat(32) + '.png' } });
    const m = await prisma.membership.findFirstOrThrow({ where: { membershipStatus: 'PENDING_PAYMENT' } });
    const screen = await getPaymentScreen(m.id);
    expect(screen.qr).toEqual({ kind: 'MERCHANT', imageUrl: `/api/files/payment-qr/${'a'.repeat(32)}.png` });
    await saveSettings(s);
  });

  it('rejects past start dates and enforces minimum age / guardian rules', async () => {
    await expect(createKioskRegistration({ details: details('Past Start'), planId: monthlyId, startDate: addDays(todayISO(), -1), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() }, null)).rejects.toThrow(/past/);
    const s = await getSettings();
    const teenDob = addDays(todayISO(), -(15 * 366));
    expect(() => checkAge(teenDob, s)).toThrow(/available from age/);
    expect(checkAge(teenDob, { ...s, minors: { allowMinors: true, minimumAge: 14, guardianRequiredUnder: 18 } })).toEqual({ guardianRequired: true });
  });

  it('cancels with a reason and expires memberships past their expiry date', async () => {
    const m = await prisma.membership.findFirstOrThrow({ where: { membershipStatus: 'PENDING_PAYMENT' } });
    await cancelMembership(m.id, 'Customer changed mind', adminId);
    const c = await prisma.membership.findUniqueOrThrow({ where: { id: m.id }, include: { payments: true } });
    expect(c.membershipStatus).toBe('CANCELLED');
    expect(c.payments.every((p) => ['CANCELLED', 'REJECTED'].includes(p.status))).toBe(true);
    const active = await prisma.membership.findFirstOrThrow({ where: { membershipStatus: 'ACTIVE' } });
    await prisma.membership.update({ where: { id: active.id }, data: { expiryDate: addDays(todayISO(), -1) } });
    expect(await expireMemberships()).toBe(1);
    expect((await prisma.membership.findUniqueOrThrow({ where: { id: active.id } })).membershipStatus).toBe('EXPIRED');
  });
});

describe('duplicates and updated terms', () => {
  it('flags customers sharing a mobile number without merging them', async () => {
    const phone = nextPhone();
    await createKioskEnquiry({ wantsPersonalTraining: false, details: details('Sibling One', phone), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() });
    await createKioskEnquiry({ wantsPersonalTraining: false, details: details('Sibling Two', phone), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() });
    const rows = await prisma.customer.findMany({ where: { normalizedPhone: phone } });
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.possibleDuplicate)).toBe(true);
    await markDistinct(rows[0].id, adminId);
    expect((await prisma.customer.findMany({ where: { normalizedPhone: phone } })).every((r) => !r.possibleDuplicate)).toBe(true);
  });

  it('requires re-acceptance after a material terms update, and staff conversion is blocked until then', async () => {
    const phone = nextPhone();
    const e = await createKioskEnquiry({ wantsPersonalTraining: false, details: details('Returning Later', phone), planId: monthlyId, acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() });
    const cust = (await prisma.enquiry.findUniqueOrThrow({ where: { id: e.enquiryId } })).customerId;
    expect((await needsTermsAcceptance(cust)).required).toBe(false);
    const d = await createDraft({ version: '2.0', content: '# Updated\n1.1 New material clause for all members.', effectiveDate: todayISO(), isMaterialChange: true }, adminId);
    await publishTerms(d.id, adminId);
    expect(await needsTermsAcceptance(cust)).toMatchObject({ required: true, reason: 'UPDATED', lastAcceptedVersion: '1.0' });
    await expect(convertEnquiryByStaff(e.enquiryId, { planId: monthlyId, startDate: todayISO() }, adminId)).rejects.toMatchObject({ code: 'TERMS_REQUIRED' });
    const look = await lookupForContinuation({ phone, reference: e.enquiryReference }, '10.0.0.3');
    expect(look.kind === 'enquiry' && look.termsAcceptanceRequired).toBe(true);
    // Accepting the stale version is refused.
    await expect(createKioskRegistration({ details: details('Returning Later', phone), planId: monthlyId, startDate: todayISO(), acceptTerms: true, termsVersionId: 'old', submissionKey: key() }, e.enquiryId)).rejects.toMatchObject({ code: 'TERMS_REQUIRED' });
    const reg = await createKioskRegistration({ details: details('Returning Later', phone), planId: monthlyId, startDate: todayISO(), acceptTerms: true, termsVersionId: d.id, submissionKey: key() }, e.enquiryId);
    expect(reg.membershipReference).toMatch(/MEM/);
    expect((await needsTermsAcceptance(cust)).required).toBe(false);
    const superseded = await prisma.termsAcceptance.count({ where: { customerId: cust, acceptanceStatus: 'SUPERSEDED' } });
    expect(superseded).toBe(1);
  });

  it('staff can convert an enquiry when the customer’s acceptance is current', async () => {
    const e = await createKioskEnquiry({ wantsPersonalTraining: false, details: details('Staff Convert'), planId: monthlyId, acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() });
    const m = await convertEnquiryByStaff(e.enquiryId, { planId: monthlyId, startDate: todayISO() }, adminId);
    expect(m.membershipStatus).toBe('PENDING_PAYMENT');
    await expect(setEnquiryStatus(e.enquiryId, 'CONVERTED', adminId)).rejects.toThrow();
  });
});

describe('recovery from interrupted operations', () => {
  it('rolls back the whole registration if any step fails (no orphan customer, reference or payment)', async () => {
    const before = { c: await prisma.customer.count(), m: await prisma.membership.count(), p: await prisma.payment.count(), r: await prisma.referenceCounter.findMany() };
    const gone = await createPlan({ name: 'Temp', duration: 1, durationUnit: 'MONTHS', originalPrice: '100', finalPrice: '100' }, adminId);
    await prisma.membershipPlan.update({ where: { id: gone.id }, data: { isActive: false } });
    await expect(createKioskRegistration({ details: details('Rollback Case'), planId: gone.id, startDate: todayISO(), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() }, null))
      .rejects.toMatchObject({ code: 'PLAN_UNAVAILABLE' });
    expect(await prisma.customer.count()).toBe(before.c);
    expect(await prisma.membership.count()).toBe(before.m);
    expect(await prisma.payment.count()).toBe(before.p);
    expect(await prisma.referenceCounter.findMany()).toEqual(before.r);
  });

  it('handles simultaneous kiosk submissions with unique references', async () => {
    const tid = await activeTermsId();
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => createKioskEnquiry({ wantsPersonalTraining: false, details: details('Parallel ' + String.fromCharCode(65 + i)), acceptTerms: true, termsVersionId: tid, submissionKey: key() })));
    expect(new Set(results.map((r) => r.enquiryReference)).size).toBe(12);
  });
});

describe('PDF documents', () => {
  it('generates enquiry and membership PDFs with privacy-safe filenames and multi-page terms', async () => {
    const e = await prisma.enquiry.findFirstOrThrow({ orderBy: { createdAt: 'asc' } });
    const d1 = await generateEnquiryPdf(e.id, adminId);
    expect(d1.fileName).toBe(`${e.enquiryReference}.pdf`);
    const m = await prisma.membership.findFirstOrThrow({ where: { termsAcceptances: { some: { termsVersion: { version: '1.0' } } } } });
    const d2 = await generateMembershipPdf(m.id, adminId);
    expect(d2.fileName).toMatch(/^GYM-MEM-\d{4}-\d{4}\.pdf$/);
    const buf = fs.readFileSync(path.join(paths.documents, d2.filePath));
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    const pages = (buf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;
    expect(pages).toBeGreaterThanOrEqual(3); // summary + multi-page terms
    expect(d2.fileName).not.toMatch(/\d{10}/);
  });
});

describe('authentication', () => {
  it('signs in, issues a session, and locks after repeated failures', async () => {
    const { token } = await login('owner', 'StrongPass123', '10.1.0.1');
    expect((await sessionFromToken(token))?.role).toBe('OWNER');
    expect(await sessionFromToken('forged-token')).toBeNull();
    await createAdminUser({ username: 'staff1', displayName: 'Staff', password: 'StaffPass123', role: 'STAFF' });
    for (let i = 0; i < 4; i++) await expect(login('staff1', 'wrong', '10.1.0.2')).rejects.toMatchObject({ code: 'BAD_CREDENTIALS' });
    await expect(login('staff1', 'wrong', '10.1.0.2')).rejects.toMatchObject({ code: 'LOCKED' });
    await expect(login('staff1', 'StaffPass123', '10.1.0.2')).rejects.toMatchObject({ code: 'LOCKED' });
  });
  it('rejects weak passwords', async () => {
    await expect(createAdminUser({ username: 'weak', displayName: 'W', password: 'short1', role: 'STAFF' })).rejects.toThrow(/10 characters/);
  });
  it('kiosk tokens cannot be forged or reused for another kind', () => {
    const t = issueKioskToken('membership', 'abc');
    expect(verifyKioskToken(t, 'membership')?.id).toBe('abc');
    expect(verifyKioskToken(t, 'enquiry')).toBeNull();
    const [body] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ kind: 'membership', id: 'other', exp: 9999999999 })).toString('base64url') + '.' + t.split('.')[1];
    expect(verifyKioskToken(forged, 'membership')).toBeNull();
    expect(body.length).toBeGreaterThan(10);
  });
});

describe('backup and restore', () => {
  it('creates a validated backup, restores it, and keeps a safety backup', async () => {
    const enquiriesAtBackup = await prisma.enquiry.count();
    const b = await createBackup('MANUAL', adminId);
    const v = await validateBackup(backupPath(b.fileName));
    expect(v.manifest.files['database/gym.sqlite']).toBeTruthy();
    // Change data after the backup, then restore.
    await createKioskEnquiry({ wantsPersonalTraining: false, details: details('After Backup'), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() });
    expect(await prisma.enquiry.count()).toBe(enquiriesAtBackup + 1);
    const r = await restoreBackup(b.fileName, adminId);
    expect(r.safetyBackup).toMatch(/safety/);
    expect(await prisma.enquiry.count()).toBe(enquiriesAtBackup);
    expect(fs.existsSync(path.join(paths.documents, 'enquiries'))).toBe(true);
  });
  it('detects a corrupted backup', async () => {
    const b = await createBackup('MANUAL', adminId);
    const abs = backupPath(b.fileName);
    const buf = fs.readFileSync(abs);
    buf[Math.floor(buf.length / 3)] ^= 0xff;
    fs.writeFileSync(abs, buf);
    await expect(validateBackup(abs)).rejects.toThrow();
  });
});

describe('client add-ons: requirement enquiry, personal training, mobile-or-reference lookup', () => {
  it('saves the requirement form fields on the enquiry and customer', async () => {
    const e = await createKioskEnquiry({
      details: { fullName: 'Kiran Requirement', phone: nextPhone(), gender: 'MALE' }, planId: monthlyId, wantsPersonalTraining: true,
      leadSource: 'Instagram', comments: 'Wants weight loss coaching, evenings only', acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key(),
    });
    const row = await prisma.enquiry.findUniqueOrThrow({ where: { id: e.enquiryId }, include: { customer: true } });
    expect(row).toMatchObject({ leadSource: 'Instagram', wantsPersonalTraining: true, comments: 'Wants weight loss coaching, evenings only' });
    expect(row.customer.gender).toBe('MALE');
    await expect(generateEnquiryPdf(e.enquiryId)).resolves.toBeTruthy();
  });

  it('requires gender and the personal-training answer on an enquiry', async () => {
    await expect(createKioskEnquiry({ details: { fullName: 'No Gender', phone: nextPhone() }, wantsPersonalTraining: false, acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() })).rejects.toThrow();
    await expect(createKioskEnquiry({ details: { fullName: 'No PT', phone: nextPhone(), gender: 'MALE' }, acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() })).rejects.toThrow();
  });

  it('finds an open enquiry by mobile number alone, and by reference alone', async () => {
    const phone = nextPhone();
    const e = await createKioskEnquiry({ wantsPersonalTraining: true, details: { fullName: 'Lookup Either', phone, gender: 'FEMALE' }, planId: quarterlyId, acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() });
    const byPhone = await lookupForContinuation({ phone }, '10.0.1.1');
    expect(byPhone).toMatchObject({ kind: 'enquiry', enquiryReference: e.enquiryReference, interestedPlanId: quarterlyId, wantsPersonalTraining: true });
    const byRef = await lookupForContinuation({ reference: e.enquiryReference }, '10.0.1.2');
    expect(byRef).toMatchObject({ kind: 'enquiry', enquiryReference: e.enquiryReference });
    await expect(lookupForContinuation({ phone: nextPhone() }, '10.0.1.3')).rejects.toMatchObject({ code: 'NO_MATCH' });
    await expect(lookupForContinuation({}, '10.0.1.4')).rejects.toMatchObject({ code: 'NO_MATCH' });
  });

  it('mobile lookup goes straight to an unpaid registration', async () => {
    const phone = nextPhone();
    const r = await createKioskRegistration({ details: details('Unpaid Member', phone), planId: monthlyId, startDate: todayISO(), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() }, null);
    expect(await lookupForContinuation({ phone }, '10.0.1.5')).toMatchObject({ kind: 'membership', membershipReference: r.membershipReference });
  });

  it('registers a personal-training package with its sessions, validity and conditions', async () => {
    const pt = await createPlan({
      name: 'Standard PT', category: 'PERSONAL_TRAINING', duration: 22, durationUnit: 'DAYS', originalPrice: '12000', finalPrice: '12000', sessions: 12,
      benefits: ['12 one-to-one PT sessions'], conditions: ['The PT package is valid for 22 calendar days from the activation date.'],
    }, adminId);
    expect(pt).toMatchObject({ category: 'PERSONAL_TRAINING', sessions: 12 });
    const r = await createKioskRegistration({ details: { ...details('PT Client'), emergencyContactRelation: 'Sister' }, planId: pt.id, startDate: todayISO(), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() }, null);
    const m = await prisma.membership.findUniqueOrThrow({ where: { id: r.membershipId }, include: { customer: true } });
    expect(m.expiryDate).toBe(computeExpiry(todayISO(), 22, 'DAYS'));
    expect(m.payableAmountPaise).toBe(1_200_000);
    expect(parseSnapshot(m.planSnapshot)).toMatchObject({ category: 'PERSONAL_TRAINING', sessions: 12 });
    expect(m.customer).toMatchObject({ gender: 'FEMALE', emergencyContactRelation: 'Sister' });
    await expect(generateMembershipPdf(m.id)).resolves.toBeTruthy();
  });

  it('registers a membership and a PT package together: one registration, one combined payment', async () => {
    const pt = (await prisma.membershipPlan.findFirstOrThrow({ where: { name: 'Standard PT' } })).id;
    const r = await createKioskRegistration({ details: details('Both Plans'), planId: monthlyId, addOnPlanIds: [pt], startDate: todayISO(), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() }, null);
    const m = await prisma.membership.findUniqueOrThrow({ where: { id: r.membershipId }, include: { payments: true } });
    expect(m.payableAmountPaise).toBe(150_000 + 1_200_000);
    expect(m.payments[0].amountPaise).toBe(1_350_000);
    expect(m.expiryDate).toBe(computeExpiry(todayISO(), 1, 'MONTHS'));
    const snap = parseSnapshot(m.planSnapshot);
    expect(planTitle(snap)).toBe('Monthly + Standard PT');
    expect((await getPaymentScreen(r.membershipId)).planName).toBe('Monthly + Standard PT');
    await expect(generateMembershipPdf(m.id)).resolves.toBeTruthy();
    // Only personal training can be added on top of a membership.
    await expect(createKioskRegistration({ details: details('Two Members'), planId: monthlyId, addOnPlanIds: [quarterlyId], startDate: todayISO(), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() }, null))
      .rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('card or cash at the front desk goes to the staff queue and never activates on its own', async () => {
    const r = await createKioskRegistration({ details: details('Desk Payer'), planId: quarterlyId, startDate: todayISO(), acceptTerms: true, termsVersionId: await activeTermsId(), submissionKey: key() }, null);
    await expect(declarePayment(r.membershipId, null, 'CHEQUE')).rejects.toThrow();
    const res = await declarePayment(r.membershipId, 'SHOULDBEIGNORED1', 'CARD');
    expect(res).toMatchObject({ status: 'AWAITING_VERIFICATION', method: 'CARD' });
    const m = await prisma.membership.findUniqueOrThrow({ where: { id: r.membershipId }, include: { payments: true } });
    expect(m.membershipStatus).toBe('AWAITING_VERIFICATION');
    expect(m.payments[0]).toMatchObject({ status: 'AWAITING_VERIFICATION', paymentMethod: 'CARD', transactionReference: null });
    expect((await getPaymentScreen(r.membershipId)).paymentMethod).toBe('CARD');
    await verifyPayment(m.payments[0].id, { method: 'CARD', confirmReceived: true }, adminId);
    expect((await prisma.membership.findUniqueOrThrow({ where: { id: r.membershipId } })).membershipStatus).toBe('ACTIVE');
  });
});
