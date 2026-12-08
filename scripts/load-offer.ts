import { loadDotEnv, fail, flag } from './_common';
import { OFFER_PLANS, OFFER_SETTINGS } from './muscle-house-offer';

/**
 * Loads the Muscle House New Year Fitness Offer (4 membership plans) and the Standard PT
 * package into the database. Safe to run more than once: a plan with the same name is
 * updated in place (existing registrations keep the price they were registered at).
 * Other plans are left alone; pass --deactivate-others to hide them from the kiosk.
 * Works while Gym OS is running. The database must already be set up (setup.bat).
 */
loadDotEnv();
process.env.GYM_OS_DISABLE_SCHEDULER = 'true';
(async () => {
  const { prisma } = await import('../src/server/db');
  const { getSettings, saveSettings } = await import('../src/server/settings');
  const { createPlan, updatePlan, setPlanActive, reorderPlans } = await import('../src/server/services/plans');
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
  if (flag('demo-branding') && s.demoMode) {
    // Cloud preview only: keep the online demo showing the current Muscle House branding and offer.
    const { DEFAULT_SETTINGS } = await import('../src/lib/settings-schema');
    await saveSettings({ ...s, ...OFFER_SETTINGS, formFields: DEFAULT_SETTINGS.formFields, gymName: 'Muscle House', address: 'Gym & Fitness Center · HSR Layout, Sector 2, Bengaluru', payment: { ...s.payment, payeeName: 'Muscle House' } });
  } else {
    await saveSettings({ ...s, promo: s.promo.title ? s.promo : OFFER_SETTINGS.promo });
  }
  console.log(`[Gym OS] Offer banner: "${(await getSettings()).promo.title}". Change it any time in Admin → Settings.`);
  await prisma.$disconnect();
})().catch((e) => {
  const msg = (e as Error).message;
  fail(/no such (column|table)/i.test(msg) ? 'The database is not up to date. Run setup.bat first, then run this again.' : msg);
});
