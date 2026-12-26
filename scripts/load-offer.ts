import { loadDotEnv, fail, flag } from './_common';
import { GYM_IDENTITY, OFFER_FORM_FIELDS, OFFER_PLANS, OFFER_SETTINGS } from './muscle-house-offer';

/**
 * Loads the Muscle House setup (name, home text, 4 membership plans, Standard PT package,
 * join-form fields) into the database. Safe to run more than once: a plan with the same name is
 * updated in place (existing registrations keep the price they were registered at).
 * Other plans are left alone; pass --deactivate-others to hide them from the kiosk.
 * --if-empty does nothing when any plan already exists (used by setup.bat, so re-running
 * setup for an update never overwrites the owner's own changes).
 * Works while Gym OS is running. The database must already be set up (setup.bat).
 */
loadDotEnv();
process.env.GYM_OS_DISABLE_SCHEDULER = 'true';
(async () => {
  const { prisma } = await import('../src/server/db');
  const { DEFAULT_SETTINGS } = await import('../src/lib/settings-schema');
  const { getSettings, saveSettings } = await import('../src/server/settings');
  const { createPlan, updatePlan, setPlanActive, reorderPlans } = await import('../src/server/services/plans');
  if (flag('if-empty') && (await prisma.membershipPlan.count()) > 0) { console.log('[Gym OS] Plans already set up - left as they are.'); await prisma.$disconnect(); return; }
  const owner = await prisma.adminUser.findFirst({ where: { role: 'OWNER', isActive: true } });
  if (!owner) fail('Create the owner account first (create-admin.bat), then run this again.');

  const ids: string[] = [];
  for (const p of OFFER_PLANS) {
    const existing = await prisma.membershipPlan.findFirst({ where: { name: p.name }, orderBy: { createdAt: 'desc' } });
    const saved = existing ? await updatePlan(existing.id, { ...p, isActive: true }, owner.id) : await createPlan(p, owner.id);
    ids.push(saved.id);
    console.log(`[Gym OS] ${existing ? 'Updated' : 'Added'} plan: ${p.name}`);
  }
  const others = await prisma.membershipPlan.findMany({ where: { id: { notIn: ids }, isActive: true } });
  if (flag('deactivate-others')) {
    for (const o of others) { await setPlanActive(o.id, false, owner.id); console.log(`[Gym OS] Hidden from kiosk: ${o.name}`); }
  } else if (others.length) {
    console.log(`[Gym OS] ${others.length} other active plan(s) left as they are: ${others.map((o) => o.name).join(', ')}`);
  }
  await reorderPlans([...ids, ...others.map((o) => o.id)], owner.id);

  const s = await getSettings();
  // Earlier offer texts (New Year headline etc.) are replaced only if the owner has not changed them.
  const OLD_HEADLINES = ['Your fitness. Your new year.', 'Your fitness starts here.', 'Stronger starts today.'];
  const OLD_MESSAGES = ['Join in a few minutes, tell us what you are looking for, or pick up where you left off.', 'Explore our memberships, register in a few minutes, or pick up where you left off.'];
  await saveSettings({
    ...s,
    gymName: s.gymName === DEFAULT_SETTINGS.gymName ? GYM_IDENTITY.gymName : s.gymName,
    address: s.address || GYM_IDENTITY.address,
    // The gym no longer wants the New Year offer banner anywhere on the kiosk.
    promo: s.promo.title === 'New Year Fitness Offer' ? { title: '', tagline: '' } : s.promo,
    welcomeHeadline: OLD_HEADLINES.includes(s.welcomeHeadline) ? OFFER_SETTINGS.welcomeHeadline : s.welcomeHeadline,
    welcomeMessage: OLD_MESSAGES.includes(s.welcomeMessage) ? OFFER_SETTINGS.welcomeMessage : s.welcomeMessage,
    contactPhone: !s.contactPhone || s.contactPhone === '[Demo phone]' ? OFFER_SETTINGS.contactPhone : s.contactPhone,
    // The gym asked for email, date of birth, address and start date to be required on the join form.
    formFields: OFFER_FORM_FIELDS,
  });
  console.log('[Gym OS] Muscle House name, home text and join form are set. Change them any time in Admin > Settings.');
  await prisma.$disconnect();
})().catch((e) => {
  const msg = (e as Error).message;
  fail(/no such (column|table)/i.test(msg) ? 'The database is not up to date. Run setup.bat first, then run this again.' : msg);
});
