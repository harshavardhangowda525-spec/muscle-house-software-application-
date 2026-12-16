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
  await page.locator('#fullName').fill(name);
  await page.locator('#phone').fill(mobile);
  await page.locator('#gender').getByRole('radio', { name: 'Female', exact: true }).click();
}
const cont = (page) => page.getByRole('button', { name: /^Continue/ }).last();
const selectPlan = (page, n) => page.getByRole('button', { name: /MONTHS?/ }).nth(n).click();

let memberRef = '', enquiryRef = '', enquiryPhone = '';

await step('Kiosk welcome screen shows three actions and footer', async () => {
  await k.goto(BASE + '/kiosk');
  await expectVisible(k.getByRole('button', { name: /Join the gym/i }), 'join');
  await expectVisible(k.getByRole('button', { name: /Enquiry/i }), 'enquire');
  await expectVisible(k.getByRole('button', { name: /Already enquired/i }), 'returning');
  await expectVisible(k.getByText('Powered by Infinity Web & Apps'), 'footer');
  if ((await k.getByRole('button', { name: /Join the gym/i }).getAttribute('aria-current')) !== 'true') throw new Error('Join the gym is not highlighted by default');
  if (!(await k.getByTestId('welcome-scenes').count())) throw new Error('Background images missing');
  if (/new year fitness offer/i.test(await k.locator('body').innerText())) throw new Error('New Year offer title still on the home page');
  await k.screenshot({ path: path.join(SHOTS, '01-welcome.png') });
});

await step('New membership + PT together: every field filled → check details → terms → UPI payment → I have paid', async () => {
  await k.getByRole('button', { name: /Join the gym/i }).click();
  await expectVisible(k.getByText(/Gym membership plans/i), 'plans');
  await expectVisible(k.getByText(/Personal training/i), 'PT section');
  await selectPlan(k, 1);
  await k.getByRole('button', { name: /Add to membership/ }).click();
  await expectVisible(k.getByText(/Selected · total/), 'membership + PT selected together');
  await k.screenshot({ path: path.join(SHOTS, '02-plans.png') });
  await cont(k).click();
  await expectVisible(k.getByLabel('Membership purchased date'), 'purchase date');
  await cont(k).click();
  await expectVisible(k.getByText('Enter your full name'), 'inline validation');
  await expectVisible(k.getByText(/highlighted field/), 'validation banner');
  await k.screenshot({ path: path.join(SHOTS, '03-details-errors.png') });
  await fillDetails(k, 'Test Member', phone());
  await k.locator('#email').fill('member@example.com');
  await k.locator('#dob').fill('1995-06-15');
  await k.locator('#address').fill('12, 27th Main, HSR Layout, Bengaluru');
  await k.locator('#ecName').fill('Ravi Kumar');
  await k.locator('#ecPhone').fill('9876501234');
  await k.getByRole('button', { name: 'Other', exact: true }).click();
  if ((await k.locator('#ecRel').inputValue()) !== 'Other') throw new Error('"Other" relationship chip did not fill the field');
  await k.screenshot({ path: path.join(SHOTS, '03b-details-filled.png'), fullPage: true });
  await cont(k).click();
  await expectVisible(k.getByText(/Check your/i), 'check details');
  await expectVisible(k.getByText(/Your plan \+ package/i), 'both plans on the summary');
  await expectVisible(k.getByText('Purchase date'), 'purchase date on review');
  await k.screenshot({ path: path.join(SHOTS, '03c-review.png') });
  await k.getByRole('button', { name: /Looks good/ }).click();
  const accept = k.getByRole('button', { name: /Accept & continue/ });
  await expectVisible(accept, 'terms');
  if (await k.getByRole('checkbox').isChecked()) throw new Error('Terms checkbox pre-ticked');
  await accept.click();
  await expectVisible(k.getByText(/You missed this step/), 'terms reminder');
  await k.screenshot({ path: path.join(SHOTS, '04-terms.png') });
  await k.getByRole('checkbox').check();
  await accept.click();
  await expectVisible(k.getByText(/How would you like to pay/i), 'payment');
  await expectVisible(k.getByRole('radio', { name: /Card/ }), 'card option');
  await expectVisible(k.getByRole('radio', { name: /Cash/ }), 'cash option');
  await expectVisible(k.getByRole('img', { name: /UPI QR code/ }), 'QR');
  memberRef = (await k.getByText(/GYM-MEM-\d{4}-\d{4}/).first().textContent()).match(/GYM-MEM-\d{4}-\d{4}/)[0];
  await expectVisible(k.getByText(/\+ Standard PT/).first(), 'payment covers membership + PT');
  await k.screenshot({ path: path.join(SHOTS, '05-payment.png') });
  await k.getByRole('button', { name: 'I have paid' }).click();
  await expectVisible(k.getByText(/Thank you,/i), 'thank you');
  await expectVisible(k.getByTestId('thanks-note').getByText(/Thank you for taking the gym membership at Muscle House/), 'membership thank-you note');
  await k.getByLabel(/UPI transaction ID/).fill('UTR998877665544');
  await k.getByRole('button', { name: 'Save' }).click();
  await expectVisible(k.getByText('Transaction ID saved'), 'txn saved');
  await k.screenshot({ path: path.join(SHOTS, '06-thank-you.png') });
  await k.getByRole('button', { name: 'Done' }).click();
  await expectVisible(k.getByRole('button', { name: /Join the gym/i }), 'back to welcome');
});

await step('Session isolation: previous customer data is cleared', async () => {
  await k.getByRole('button', { name: /Join the gym/i }).click();
  await selectPlan(k, 0);
  await cont(k).click();
  const v = await k.locator('#fullName').inputValue();
  if (v) throw new Error('Name field still contains: ' + v);
  await k.getByRole('button', { name: /^Cancel/ }).click();
  await k.getByRole('button', { name: 'Discard' }).click();
  await expectVisible(k.getByRole('button', { name: /Join the gym/i }), 'welcome');
});

await step('Enquiry: requirement form (no prices) → price list pop-up → submit (no terms step) → reference shown (optional)', async () => {
  enquiryPhone = phone();
  await k.getByRole('button', { name: /Enquiry/i }).click();
  await expectVisible(k.getByText(/Tell us about your/i), 'requirement form first');
  await k.getByRole('button', { name: /Join the gym/i }).waitFor({ state: 'detached' });
  if ((await k.locator('body').innerText()).includes('₹')) throw new Error('Prices shown on the enquiry form');
  await k.getByRole('button', { name: /View price list/ }).click();
  const dialog = k.getByRole('dialog', { name: /Price list/i });
  await expectVisible(dialog, 'price list');
  const prices = (await dialog.locator('[data-price]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-price')))));
  if (prices.length < 2) throw new Error('Price list is empty');
  if (prices.some((v, i) => i && v < prices[i - 1])) throw new Error('Price list not lowest-first: ' + prices.join(', '));
  await k.screenshot({ path: path.join(SHOTS, '07a-price-list.png') });
  await dialog.getByRole('button', { name: /12 Months/ }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  const chosen = await k.locator('#rq-plan option:checked').textContent();
  if (chosen !== '12 Months') throw new Error('Plan not picked from price list: ' + chosen);
  await k.locator('#rq-name').fill('Enquiry Person');
  await k.locator('#rq-phone').fill(enquiryPhone);
  await k.locator('#rq-source').selectOption('Instagram');
  await k.locator('#rq-gender').getByRole('radio', { name: 'Female', exact: true }).click();
  await k.locator('#rq-pt').getByRole('radio', { name: 'Yes', exact: true }).click();
  await k.locator('#rq-comments').fill('Prefers morning slots');
  await k.screenshot({ path: path.join(SHOTS, '07-requirement.png') });
  await k.getByRole('button', { name: /Submit enquiry/ }).click();
  await expectVisible(k.getByText(/Your reference ID · optional/i), 'enquiry done (no terms step)');
  enquiryRef = (await k.getByText(/GYM-ENQ-\d{4}-\d{4}/).first().textContent()).match(/GYM-ENQ-\d{4}-\d{4}/)[0];
  await k.screenshot({ path: path.join(SHOTS, '08-enquiry-done.png') });
  await k.getByRole('button', { name: 'Done' }).click();
});

await step('Returning customer: wrong reference is refused', async () => {
  await k.getByRole('button', { name: /Already enquired/i }).click();
  await k.locator('#lk-phone').fill(enquiryPhone);
  await k.getByRole('button', { name: /Have a reference ID/ }).click();
  await k.locator('#lk-ref').fill('20269999');
  await k.getByRole('button', { name: /^Find/ }).click();
  await expectVisible(k.getByText(/could not find a match/i), 'no match');
  await k.screenshot({ path: path.join(SHOTS, '09-lookup-fail.png') });
});

await step('Returning customer: mobile number only → details prefilled → card at front desk', async () => {
  await k.getByRole('button', { name: /Use mobile number only/ }).click();
  await k.getByRole('button', { name: /^Find/ }).click();
  await expectVisible(k.getByText(/Welcome back,/), 'welcome back');
  await k.screenshot({ path: path.join(SHOTS, '10-welcome-back.png') });
  await cont(k).click();
  const name = await k.locator('#fullName').inputValue();
  if (name !== 'Enquiry Person') throw new Error('Details not prefilled: ' + name);
  // Email, date of birth and address are required to join (not asked on the enquiry form).
  await k.locator('#email').fill('enquiry.person@example.com');
  await k.locator('#dob').fill('1998-02-20');
  await k.locator('#address').fill('Sector 2, HSR Layout, Bengaluru');
  await cont(k).click();
  await k.getByRole('button', { name: /Looks good/ }).click();
  // Enquiries skip terms, so they are accepted now, when joining.
  await k.getByRole('checkbox').check();
  await k.getByRole('button', { name: /Accept & continue/ }).click();
  await expectVisible(k.getByText(/How would you like to pay/i), 'payment');
  await k.getByRole('radio', { name: /Card/ }).click();
  await k.getByRole('button', { name: /Pay at front desk/ }).click();
  await expectVisible(k.getByText(/head to the/i), 'pay at desk');
  await k.screenshot({ path: path.join(SHOTS, '11-pay-at-desk.png') });
  await k.getByRole('button', { name: 'Done' }).click();
});

await step('Inactivity warning appears and session resets (real time — set a short timeout in Settings to speed this up)', async () => {
  const cfg = (await (await fetch(BASE + '/api/kiosk/config')).json()).data.kiosk;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  await p.goto(BASE + '/kiosk');
  await p.getByRole('button', { name: /Join the gym/i }).click();
  await selectPlan(p, 0); await cont(p).click();
  await p.locator('#fullName').fill('Idle Person');
  await p.getByText('Still there?').waitFor({ timeout: (cfg.inactivitySeconds + 10) * 1000 });
  await p.screenshot({ path: path.join(SHOTS, '12-idle-warning.png') });
  await p.getByRole('button', { name: /Join the gym/i }).waitFor({ timeout: (cfg.warningSeconds + 10) * 1000 });
  await p.getByRole('button', { name: /Join the gym/i }).click();
  await selectPlan(p, 0); await cont(p).click();
  if (await p.locator('#fullName').inputValue()) throw new Error('Data survived the inactivity reset');
  await ctx.close();
});

await step('Portrait tablet layout renders', async () => {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 }, hasTouch: true });
  const p = await ctx.newPage();
  await p.goto(BASE + '/kiosk');
  await p.getByRole('button', { name: /Join the gym/i }).click();
  await expectVisible(p.getByText(/Gym membership plans/i), 'plans portrait');
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (overflow) throw new Error('Horizontal overflow in portrait');
  await p.screenshot({ path: path.join(SHOTS, '13-portrait-plans.png'), fullPage: true });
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
  await a.screenshot({ path: path.join(SHOTS, '14-admin-overview.png'), fullPage: true });
});

await step('Verify the kiosk payment → membership active', async () => {
  await a.goto(BASE + '/admin/payments');
  await a.getByRole('link', { name: new RegExp(memberRef) }).click();
  await expectVisible(a.getByText('UTR998877665544'), 'customer txn shown');
  await a.screenshot({ path: path.join(SHOTS, '15-admin-verify.png'), fullPage: true });
  const btn = a.getByRole('button', { name: /Verify & activate/ });
  if (await btn.isEnabled()) throw new Error('Verify enabled before confirmation tick');
  await a.getByLabel(/full amount was received/).check();
  await btn.click();
  await a.waitForURL(/\/admin\/members\//);
  await expectVisible(a.getByText('Active').first(), 'active');
  await a.screenshot({ path: path.join(SHOTS, '16-admin-member.png'), fullPage: true });
});

await step('Enquiries table, filters and detail', async () => {
  await a.goto(BASE + '/admin/enquiries?q=' + encodeURIComponent(enquiryRef));
  await a.getByRole('link', { name: 'Open' }).first().click();
  await expectVisible(a.getByText(enquiryRef), 'detail');
  await a.goto(BASE + '/admin/enquiries');
  await a.screenshot({ path: path.join(SHOTS, '17-admin-enquiries.png'), fullPage: true });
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
  for (const [p, text, shot] of [['/admin/plans', 'Membership plans', '19-admin-plans.png'], ['/admin/terms', 'Terms & conditions', '20-admin-terms.png'], ['/admin/settings', 'Gym branding', '21-admin-settings.png'], ['/admin/backup', 'Create a backup now', '22-admin-backup.png']]) {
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
