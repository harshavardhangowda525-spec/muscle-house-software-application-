// End-to-end acceptance run against a RUNNING Gym OS server (demo data loaded).
// Usage: GYM_OS_URL=http://127.0.0.1:3000 GYM_OS_ADMIN_USER=demo-owner GYM_OS_ADMIN_PASSWORD=... node tests/e2e/run.mjs
// Screenshots are written to E2E_SHOTS (default ./test-results/e2e).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
// Uses the machine's installed Playwright (npm i -g playwright, then npx playwright install chromium).
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.GYM_OS_URL || 'http://127.0.0.1:3000';
const USER = process.env.GYM_OS_ADMIN_USER || 'demo-owner';
const PASS = process.env.GYM_OS_ADMIN_PASSWORD;
const SHOTS = process.env.E2E_SHOTS || path.join(process.cwd(), 'test-results', 'e2e');
fs.mkdirSync(SHOTS, { recursive: true });
if (!PASS) { console.error('Set GYM_OS_ADMIN_PASSWORD'); process.exit(1); }

const results = [];
async function step(name, fn) {
  try { await fn(); results.push([name, 'PASS']); console.log('PASS', name); }
  catch (e) { results.push([name, 'FAIL', e.message]); console.log('FAIL', name, '\n   ', e.message.split('\n')[0]); }
}
const expectVisible = async (loc, msg) => { await loc.first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => { throw new Error('Not visible: ' + msg); }); };
const phone = () => '7' + String(Date.now()).slice(-9);

const browser = await chromium.launch();
const tablet = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const k = await tablet.newPage();

async function fillDetails(page, name, mobile) {
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Mobile number').fill(mobile);
  const dob = page.locator('#dob');
  if (await dob.count()) await dob.fill('1994-04-12');
}

let memberRef = '', enquiryRef = '', enquiryPhone = '';

await step('Kiosk welcome screen shows three actions and footer', async () => {
  await k.goto(BASE + '/kiosk');
  await expectVisible(k.getByRole('button', { name: /Join the gym/i }), 'join');
  await expectVisible(k.getByRole('button', { name: /Make an enquiry/i }), 'enquire');
  await expectVisible(k.getByRole('button', { name: /Already enquired/i }), 'returning');
  await expectVisible(k.getByText('Powered by Infinity Web & Apps'), 'footer');
  await k.screenshot({ path: path.join(SHOTS, '01-welcome.png') });
});

await step('New membership: plan → details (validation) → review → terms → payment → I have paid', async () => {
  await k.getByRole('button', { name: /Join the gym/i }).click();
  await expectVisible(k.getByText('Choose your membership'), 'plans');
  await k.screenshot({ path: path.join(SHOTS, '02-plans.png') });
  await k.getByRole('button', { name: 'Select plan' }).nth(1).click();
  await k.getByRole('button', { name: /Continue to review/ }).click();
  await expectVisible(k.getByText('Enter your full name'), 'inline validation');
  await k.screenshot({ path: path.join(SHOTS, '03-details-errors.png') });
  await fillDetails(k, 'Test Member', phone());
  await k.getByRole('button', { name: /Continue to review/ }).click();
  await expectVisible(k.getByText('Check your details'), 'review');
  await k.getByRole('button', { name: /Looks good/ }).click();
  const confirm = k.getByRole('button', { name: /Confirm & continue/ });
  await expectVisible(confirm, 'terms');
  if (await confirm.isEnabled()) throw new Error('Confirm enabled before accepting terms');
  if (await k.getByRole('checkbox').isChecked()) throw new Error('Terms checkbox pre-ticked');
  await k.screenshot({ path: path.join(SHOTS, '04-terms.png') });
  await k.getByRole('checkbox').check();
  await confirm.click();
  await expectVisible(k.getByText('AMOUNT TO PAY'), 'payment');
  await expectVisible(k.getByRole('img', { name: /UPI QR code/ }), 'QR');
  memberRef = (await k.getByText(/GYM-MEM-\d{4}-\d{4}/).first().textContent()).match(/GYM-MEM-\d{4}-\d{4}/)[0];
  await k.screenshot({ path: path.join(SHOTS, '05-payment.png') });
  await k.getByRole('button', { name: 'I have paid' }).click();
  await expectVisible(k.getByText(/awaiting verification/i), 'declared');
  await k.getByLabel(/UPI transaction ID/).fill('UTR998877665544');
  await k.getByRole('button', { name: 'Save' }).click();
  await expectVisible(k.getByText('Transaction ID saved'), 'txn saved');
  await k.screenshot({ path: path.join(SHOTS, '06-awaiting.png') });
  await k.getByRole('button', { name: 'Done' }).click();
  await expectVisible(k.getByRole('button', { name: /Join the gym/i }), 'back to welcome');
});

await step('Session isolation: previous customer data is cleared', async () => {
  await k.getByRole('button', { name: /Join the gym/i }).click();
  await k.getByRole('button', { name: 'Select plan' }).first().click();
  const v = await k.getByLabel('Full name').inputValue();
  if (v) throw new Error('Name field still contains: ' + v);
  await k.getByRole('button', { name: 'Cancel registration' }).click();
  await k.getByRole('button', { name: 'Discard' }).click();
  await expectVisible(k.getByRole('button', { name: /Join the gym/i }), 'welcome');
});

await step('Enquiry without payment → reference shown', async () => {
  enquiryPhone = phone();
  await k.getByRole('button', { name: /Make an enquiry/i }).click();
  await k.getByRole('button', { name: 'Select plan' }).nth(3).click();
  await fillDetails(k, 'Enquiry Person', enquiryPhone);
  await k.getByRole('button', { name: /Continue to review/ }).click();
  await k.getByRole('button', { name: /Looks good/ }).click();
  await k.getByRole('checkbox').check();
  await k.getByRole('button', { name: /Accept & submit/ }).click();
  await expectVisible(k.getByText('YOUR ENQUIRY REFERENCE'), 'enquiry done');
  enquiryRef = (await k.getByText(/GYM-ENQ-\d{4}-\d{4}/).first().textContent()).match(/GYM-ENQ-\d{4}-\d{4}/)[0];
  await k.screenshot({ path: path.join(SHOTS, '07-enquiry-done.png') });
  await k.getByRole('button', { name: 'Done' }).click();
});

await step('Returning customer: wrong reference is refused', async () => {
  await k.getByRole('button', { name: /Already enquired/i }).click();
  await k.locator('#lk-phone').fill(enquiryPhone);
  await k.locator('#lk-ref').fill('20269999');
  await k.getByRole('button', { name: 'Find my enquiry' }).click();
  await expectVisible(k.getByText(/could not find a match/i), 'no match');
  await k.screenshot({ path: path.join(SHOTS, '08-lookup-fail.png') });
});

await step('Returning customer: continue enquiry to payment without re-entering details', async () => {
  const digits = enquiryRef.split('-').slice(2).join('');
  await k.locator('#lk-ref').fill(digits);
  await k.getByRole('button', { name: 'Find my enquiry' }).click();
  await expectVisible(k.getByText(/Welcome back,/), 'summary');
  await k.screenshot({ path: path.join(SHOTS, '09-welcome-back.png') });
  await k.getByRole('button', { name: /Continue with/ }).click();
  const name = await k.getByLabel('Full name').inputValue();
  if (name !== 'Enquiry Person') throw new Error('Details not prefilled: ' + name);
  await k.getByRole('button', { name: /Continue to review/ }).click();
  await k.getByRole('button', { name: /Looks good/ }).click();
  await expectVisible(k.getByText('AMOUNT TO PAY'), 'payment (terms already accepted)');
  await k.getByRole('button', { name: 'Pay later' }).click();
  await expectVisible(k.getByText(/pending payment/i), 'pay later');
  await k.getByRole('button', { name: 'Done' }).click();
});

await step('Inactivity warning appears and session resets (real time — set a short timeout in Settings to speed this up)', async () => {
  const cfg = (await (await fetch(BASE + '/api/kiosk/config')).json()).data.kiosk;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  await p.goto(BASE + '/kiosk');
  await p.getByRole('button', { name: /Join the gym/i }).click();
  await p.getByRole('button', { name: 'Select plan' }).first().click();
  await p.getByLabel('Full name').fill('Idle Person');
  await p.getByText('Still there?').waitFor({ timeout: (cfg.inactivitySeconds + 10) * 1000 });
  await p.screenshot({ path: path.join(SHOTS, '10-idle-warning.png') });
  await p.getByRole('button', { name: /Join the gym/i }).waitFor({ timeout: (cfg.warningSeconds + 10) * 1000 });
  await p.getByRole('button', { name: /Join the gym/i }).click();
  await p.getByRole('button', { name: 'Select plan' }).first().click();
  if (await p.getByLabel('Full name').inputValue()) throw new Error('Data survived the inactivity reset');
  await ctx.close();
});

await step('Portrait tablet layout renders', async () => {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 }, hasTouch: true });
  const p = await ctx.newPage();
  await p.goto(BASE + '/kiosk');
  await p.getByRole('button', { name: /Join the gym/i }).click();
  await expectVisible(p.getByText('Choose your membership'), 'plans portrait');
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (overflow) throw new Error('Horizontal overflow in portrait');
  await p.screenshot({ path: path.join(SHOTS, '11-portrait-plans.png'), fullPage: true });
  await ctx.close();
});

// ---------------- Admin
const desk = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const a = await desk.newPage();

await step('Unauthenticated admin is redirected to sign-in', async () => {
  await a.goto(BASE + '/admin/members');
  await a.waitForURL(/\/admin\/login/);
});

await step('Wrong password shows attempts remaining', async () => {
  await a.getByLabel('Username').fill(USER);
  await a.getByLabel('Password').fill('wrong-password-1');
  await a.getByRole('button', { name: 'Sign in' }).click();
  await expectVisible(a.getByText(/attempt/), 'error');
});

await step('Admin sign-in and overview with real statistics', async () => {
  await a.getByLabel('Password').fill(PASS);
  await a.getByRole('button', { name: 'Sign in' }).click();
  await a.waitForURL(BASE + '/admin');
  await expectVisible(a.getByText('Awaiting verification'), 'kpi');
  await a.screenshot({ path: path.join(SHOTS, '12-admin-overview.png'), fullPage: true });
});

await step('Verify the kiosk payment → membership active', async () => {
  await a.goto(BASE + '/admin/payments');
  await a.getByRole('link', { name: new RegExp(memberRef) }).click();
  await expectVisible(a.getByText('UTR998877665544'), 'customer txn shown');
  await a.screenshot({ path: path.join(SHOTS, '13-admin-verify.png'), fullPage: true });
  const btn = a.getByRole('button', { name: /Verify & activate/ });
  if (await btn.isEnabled()) throw new Error('Verify enabled before confirmation tick');
  await a.getByLabel(/full amount was received/).check();
  await btn.click();
  await a.waitForURL(/\/admin\/members\//);
  await expectVisible(a.getByText('Active').first(), 'active');
  await a.screenshot({ path: path.join(SHOTS, '14-admin-member.png'), fullPage: true });
});

await step('Enquiries table, filters and detail', async () => {
  await a.goto(BASE + '/admin/enquiries?q=' + encodeURIComponent(enquiryRef));
  await a.getByRole('link', { name: 'Open' }).first().click();
  await expectVisible(a.getByText(enquiryRef), 'detail');
  await a.goto(BASE + '/admin/enquiries');
  await a.screenshot({ path: path.join(SHOTS, '15-admin-enquiries.png'), fullPage: true });
});

await step('Membership PDF can be previewed', async () => {
  await a.goto(BASE + '/admin/documents?q=' + memberRef);
  const href = await a.getByRole('link', { name: 'Preview' }).first().getAttribute('href');
  const r = await a.request.get(BASE + href);
  if (r.status() !== 200 || r.headers()['content-type'] !== 'application/pdf') throw new Error('PDF not served: ' + r.status());
  const anon = await browser.newContext();
  const r2 = await anon.request.get(BASE + href);
  if (r2.status() !== 401) throw new Error('PDF accessible without login: ' + r2.status());
  await anon.close();
});

await step('Plans, terms, settings and backup pages load', async () => {
  for (const [p, text, shot] of [['/admin/plans', 'Membership plans', '16-admin-plans.png'], ['/admin/terms', 'Terms & conditions', '17-admin-terms.png'], ['/admin/settings', 'Gym branding', '18-admin-settings.png'], ['/admin/backup', 'Create a backup now', '19-admin-backup.png']]) {
    await a.goto(BASE + p);
    await expectVisible(a.getByText(text), p);
    await a.screenshot({ path: path.join(SHOTS, shot), fullPage: true });
  }
});

await step('Manual backup from the dashboard', async () => {
  await a.goto(BASE + '/admin/backup');
  await a.getByRole('button', { name: 'Create backup' }).click();
  await expectVisible(a.getByText(/^Created gym-os-backup-/), 'backup created');
});

await browser.close();
const failed = results.filter((r) => r[1] === 'FAIL');
console.log(`\n${results.length - failed.length}/${results.length} end-to-end checks passed. Screenshots: ${SHOTS}`);
process.exit(failed.length ? 1 : 0);
