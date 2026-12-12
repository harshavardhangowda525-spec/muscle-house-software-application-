import crypto from 'node:crypto';
import { loadDotEnv, migrateDeploy, fail, flag } from './_common';

/**
 * Demonstration data — clearly labelled, fictitious people, sample prices.
 * Refuses to run on a database that already contains non-demo customer records.
 * Recommended: run on a separate data directory (GYM_OS_DATA_DIR=./gym-os-data-demo).
 */
loadDotEnv();
process.env.GYM_OS_DISABLE_SCHEDULER = 'true';

const DEMO_TERMS = `# 1. About these terms
1.1 DEMONSTRATION TEXT ONLY. These are not the gym's official terms and have no legal effect.
1.2 The gym owner will replace this text with the official terms before the system goes live.

# 2. Example section — membership
2.1 Example clause describing membership access.
2.2 Example clause describing membership validity and expiry.

# 3. Example section — payments
3.1 Example clause describing payment and verification.
3.2 Example clause describing refunds.

# 4. Example section — conduct and safety
4.1 Example clause.
4.2 Example clause.
- Example bullet point
- Example bullet point
`;

const PEOPLE = ['Aarav Demo', 'Diya Sample', 'Kabir Example', 'Isha Testcase', 'Rohan Placeholder', 'Meera Fictional', 'Vihaan Demo', 'Anika Sample', 'Arjun Example', 'Saanvi Testcase', 'Ishaan Placeholder', 'Myra Fictional'];

(async () => {
  migrateDeploy();
  const { prisma } = await import('../src/server/db');
  const { getSettings, saveSettings } = await import('../src/server/settings');
  const s0 = await getSettings();
  const realCustomers = await prisma.customer.count();
  if (realCustomers > 0 && !s0.demoMode) fail('This database already contains customer records and is not in demo mode. Demo data will not be mixed with production records. Use a separate data directory for demonstrations.');
  if (realCustomers > 0 && flag('skip-if-present')) { console.log('[Gym OS] Demo data already present — skipping seed.'); await prisma.$disconnect(); return; }
  if (realCustomers > 0 && !flag('force')) fail('Demo data already present. Use --force to add more, or reset with db:init-production.');

  const { createPlan } = await import('../src/server/services/plans');
  const { createDraft, publishTerms } = await import('../src/server/services/terms');
  const { createKioskEnquiry } = await import('../src/server/services/enquiries');
  const { createKioskRegistration, declarePayment, verifyPayment, rejectPayment } = await import('../src/server/services/memberships');
  const { generateEnquiryPdf, generateMembershipPdf } = await import('../src/server/services/documents');
  const { createAdminUser } = await import('../src/server/services/users');

  await saveSettings({
    ...s0, demoMode: true, gymName: 'Muscle House', referencePrefix: 'MH', address: 'Gym & Fitness Center · HSR Layout, Sector 2, Bengaluru',
    contactPhone: '[Demo phone]', pdfFooterNote: 'DEMONSTRATION DATA', welcomeHeadline: 'Your fitness. Your new year.',
    welcomeMessage: 'Join today, or tell us what you’re looking for — we’ll take it from there.',
    offerTitle: 'New Year Fitness Offer', offerBanner: 'New Year Fitness Offer • Save up to ₹3,000 • Free gym bag on 12-month membership • Personal training from ₹12,000',
    membershipCardNote: 'Limited-period New Year offer. Terms and conditions apply.',
    payment: { ...s0.payment, mode: 'UPI_ID', upiId: 'demo-gym@upi', payeeName: 'Muscle House' },
  });

  // Home-screen background photos (free-licence stock photos; replace with the gym's own in Settings).
  const { saveImageUpload } = await import('../src/server/services/uploads');
  const sNow = await getSettings();
  if (!sNow.homeImages.length) {
    const fs = await import('node:fs');
    const pathMod = await import('node:path');
    const dir = pathMod.join(process.cwd(), 'scripts', 'demo-assets');
    const names: string[] = [];
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jpg')).sort()) {
      names.push(await saveImageUpload(new File([fs.readFileSync(pathMod.join(dir, f))], f, { type: 'image/jpeg' }), 'branding'));
    }
    await saveSettings({ ...sNow, homeImages: names });
  }

  let adminId = (await prisma.adminUser.findFirst({ where: { role: 'OWNER' } }))?.id;
  if (!adminId) {
    const pw = process.env.GYM_OS_DEMO_PASSWORD || 'Demo' + crypto.randomBytes(6).toString('hex');
    const u = await createAdminUser({ username: 'demo-owner', displayName: 'Demo Owner', password: pw, role: 'OWNER' });
    adminId = u.id;
    console.log(process.env.GYM_OS_DEMO_PASSWORD ? '\n[Gym OS] Demo owner account "demo-owner" created with the configured password.' : `\n[Gym OS] Demo owner account: username "demo-owner", password "${pw}" (demo installation only).`);
  }

  if ((await prisma.membershipPlan.count()) === 0) {
    // Muscle House New Year Fitness Offer (as supplied by the client).
    const base = ['Full gym access', 'Strength & cardio equipment', 'Floor assistance from trainers', 'Locker & shower facilities'];
    const plans = [
      { name: '1 Month', duration: 1, durationUnit: 'MONTHS', originalPrice: '3500', finalPrice: '2500', benefits: base },
      { name: '3 Months', duration: 3, durationUnit: 'MONTHS', originalPrice: '7500', finalPrice: '5500', benefits: base },
      { name: '6 Months', duration: 6, durationUnit: 'MONTHS', originalPrice: '10000', finalPrice: '8000', benefits: base },
      { name: '12 Months', duration: 12, durationUnit: 'MONTHS', originalPrice: '15000', finalPrice: '12000', isFeatured: true, benefits: [...base, 'Free Muscle House gym bag'] },
    ];
    for (const p of plans) await createPlan({ description: 'New Year Fitness Offer', registrationFee: '0', ...p }, adminId);
    await createPlan({
      name: 'Standard PT', category: 'PERSONAL_TRAINING', duration: 22, durationUnit: 'DAYS', originalPrice: '12000', finalPrice: '12000', registrationFee: '0',
      description: '12 one-to-one sessions in 22 days (3–4 per week)',
      benefits: ['12 one-to-one PT sessions', '45–60 minutes per session', 'Initial fitness assessment', 'Personalised workout plan', 'Basic nutrition guidance'],
      services: ['Weekly progress monitoring', 'Trainer supervision', 'Workout progress report'],
    }, adminId);
  }
  let terms = await prisma.termsVersion.findFirst({ where: { isActive: true } });
  if (!terms) {
    const d = await createDraft({ version: 'DEMO-1', title: 'Demo Terms and Conditions', content: DEMO_TERMS, effectiveDate: new Date().toISOString().slice(0, 10) }, adminId);
    await prisma.termsVersion.update({ where: { id: d.id }, data: { isDemo: true } });
    terms = await publishTerms(d.id, adminId);
  }
  const plans = await prisma.membershipPlan.findMany({ where: { category: 'MEMBERSHIP' }, orderBy: { displayOrder: 'asc' } });
  const pt = await prisma.membershipPlan.findFirst({ where: { category: 'PERSONAL_TRAINING' } });
  const sources = ['Instagram', 'Walk-in / saw the gym', 'Google', 'Friend or family', 'Flyer / banner', 'Other'] as const;
  const today = new Date().toISOString().slice(0, 10);
  const key = () => crypto.randomBytes(16).toString('hex');
  const details = (i: number) => ({ fullName: PEOPLE[i % PEOPLE.length], phone: `90000${String(10000 + i).slice(-5)}`, dateOfBirth: `199${i % 10}-0${(i % 9) + 1}-1${i % 9}`, email: `demo${i}@example.com`, gender: (i % 2 ? 'FEMALE' : 'MALE') as 'MALE' | 'FEMALE', emergencyContactName: 'Demo Contact', emergencyContactRelation: 'Sibling' });
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000 - Math.floor(Math.random() * 8) * 3600000);

  for (let i = 0; i < 6; i++) {
    const d = details(i);
    const e = await createKioskEnquiry({ fullName: d.fullName, phone: d.phone, gender: d.gender, planId: plans[i % plans.length].id, leadSource: sources[i % sources.length], wantsPersonalTraining: i % 3 === 0, comments: i === 0 ? 'Evening timings, weight loss' : undefined, submissionKey: key() });
    const statuses = ['NEW', 'INTERESTED', 'FOLLOW_UP', 'READY', 'NEW', 'CLOSED'];
    await prisma.enquiry.update({ where: { id: e.enquiryId }, data: { status: statuses[i], createdAt: daysAgo(i * 3 + 1) } });
    await generateEnquiryPdf(e.enquiryId);
  }
  for (let i = 6; i < 12; i++) {
    const r = await createKioskRegistration({ details: details(i), planId: plans[i % plans.length].id, addOnPlanId: i === 8 && pt ? pt.id : null, startDate: today, acceptTerms: true, termsVersionId: terms.id, submissionKey: key() }, null);
    const m = await prisma.membership.findUniqueOrThrow({ where: { id: r.membershipId }, include: { payments: true } });
    await prisma.membership.update({ where: { id: m.id }, data: { createdAt: daysAgo((i - 6) * 4) } });
    if (i <= 9) {
      await declarePayment(m.id, i === 7 ? 'DEMO123456789' : null);
      const p = await prisma.payment.findFirstOrThrow({ where: { membershipId: m.id }, orderBy: { createdAt: 'desc' } });
      if (i <= 8) await verifyPayment(p.id, { method: 'UPI', note: 'Demo verification', confirmReceived: true }, adminId);
      if (i === 9) { /* left awaiting verification */ }
    } else if (i === 10) {
      await declarePayment(m.id, null);
      const p = await prisma.payment.findFirstOrThrow({ where: { membershipId: m.id }, orderBy: { createdAt: 'desc' } });
      await rejectPayment(p.id, 'Demo: no matching payment found', adminId);
    }
    await generateMembershipPdf(m.id);
  }
  console.log('[Gym OS] Demo data created: 4 plans, demo terms, 6 enquiries, 6 registrations with mixed payment states.\n');
  await prisma.$disconnect();
})().catch((e) => fail((e as Error).message));
