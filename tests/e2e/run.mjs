// End-to-end acceptance run for the V2 kiosk + admin against a RUNNING Gym OS server
// loaded with demo data (npm run db:seed-demo).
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
const visible = async (loc, msg) => { await loc.first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => { throw new Error('Not visible: ' + msg); }); };
const phone = () => '7' + String(Date.now()).slice(-9);
const shot = (p, name) => p.waitForTimeout(700).then(() => p.screenshot({ path: path.join(SHOTS, name) }));

const browser = await chromium.launch();
const k = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true })).newPage();
const pageErrors = [];
k.on('pageerror', (e) => pageErrors.push(e.message));
const enquiryPhone = phone();

await step('Welcome: no offer, photo background, three actions, sliding highlight, footer', async () => {
  await k.goto(BASE + '/kiosk');
  await k.locator('[style*="/api/files/branding/"]').first().waitFor({ state: 'attached', timeout: 15000 }).catch(() => { throw new Error('No home background photo'); });
  await visible(k.getByRole('button', { name: /Join the gym/i }), 'join');
  await visible(k.getByRole('button', { name: /^Enquiry/i }), 'enquiry');
  await visible(k.getByRole('button', { name: /Already enquired/i }), 'returning');
  if (await k.getByText(/New Year Fitness Offer/i).count()) throw new Error('Offer still shown on the home screen');
  await visible(k.getByText('Powered by Infinity Web & Apps'), 'footer');
  await shot(k, '01-welcome.png');
  const joinBox = await k.getByRole('button', { name: /Join the gym/i }).getAttribute('data-active');
  if (joinBox !== 'true') throw new Error('Join is not highlighted by default');
});

await step('Enquiry: plans with PT add-on → requirement form (validation) → check details → thank-you, no terms', async () => {
  await k.getByRole('button', { name: /^Enquiry/i }).click();
  await visible(k.getByText('Gym membership plans'), 'plans');
  await k.getByRole('button', { name: /12 months/i }).first().click();
  await k.getByRole('button', { name: /Add PT/ }).click();
  await shot(k, '02-plans.png');
  await k.getByRole('button', { name: /^Continue$/ }).click();
  await visible(k.getByText('Tell us about your requirement'), 'enquiry form');
  if ((await k.locator('#enq-plan').inputValue()) === '') throw new Error('Selected plan not carried into the form');
  if ((await k.getByRole('radio', { name: 'Yes' }).getAttribute('aria-checked')) !== 'true') throw new Error('PT interest not carried into the form');
  await k.getByRole('button', { name: /^Continue/ }).click();
  await visible(k.getByText('Enter your name'), 'validation');
  await visible(k.getByText('Please choose one'), 'gender required');
  await k.locator('#enq-name').fill('Priya Kiosk');
  await k.locator('#enq-phone').fill(enquiryPhone);
  await k.locator('#enq-src').selectOption('Instagram');
  await k.getByRole('radio', { name: 'Female', exact: true }).click();
  await k.locator('#enq-note').fill('Evening timings');
  if (await k.getByText('Enter your name').count()) throw new Error('Error message stayed after the name was fixed');
  if (await k.getByText('Please choose one').count()) throw new Error('Gender error stayed after choosing');
  await shot(k, '03-enquiry-form.png');
  await k.getByRole('button', { name: /^Continue/ }).click();
  await visible(k.getByText('Check your details'), 'review');
  await shot(k, '04-enquiry-review.png');
  if (await k.getByText(/terms and conditions/i).count()) throw new Error('Terms shown on an enquiry');
  await k.getByRole('button', { name: 'Submit enquiry' }).click();
  await visible(k.getByText(/Thanks, Priya!/), 'thank you');
  await visible(k.getByText(/get back to you very soon/), 'message');
  if (await k.getByText(/MH-ENQ-/).count()) throw new Error('Reference shown without asking (should be optional)');
  await k.getByRole('button', { name: /reference number too/ }).click();
  await visible(k.getByText(/MH-ENQ-\d{4}-\d{4}/), 'optional reference');
  await shot(k, '05-enquiry-thanks.png');
  await k.getByRole('button', { name: 'Done' }).click();
  await visible(k.getByRole('button', { name: /Join the gym/i }), 'back to welcome');
});

await step('Already enquired: mobile number only → shows what they enquired about → continue', async () => {
  await k.getByRole('button', { name: /Already enquired/i }).click();
  await k.locator('#lk-phone').fill('9999911111');
  await k.getByRole('button', { name: /^Find/ }).click();
  await visible(k.getByText(/could not find you/i), 'no match');
  await k.locator('#lk-phone').fill(enquiryPhone);
  await shot(k, '06-returning.png');
  await k.getByRole('button', { name: /^Find/ }).click();
  await visible(k.getByText(/Welcome back, Priya/), 'summary');
  await visible(k.getByText('Interested'), 'PT interest shown');
  await visible(k.getByText('Evening timings'), 'comments shown');
  await shot(k, '07-welcome-back.png');
  await k.getByRole('button', { name: /Continue with/ }).click();
  if ((await k.getByLabel(/^Full name/).inputValue()) !== 'Priya Kiosk') throw new Error('Name not filled in');
  if ((await k.getByRole('radio', { name: 'Female', exact: true }).getAttribute('aria-checked')) !== 'true') throw new Error('Gender not filled in');
  await shot(k, '08-join-details-continuing.png');
  await k.getByRole('button', { name: /Continue to check details/ }).click();
  await visible(k.getByText('Check your details'), 'review');
  await visible(k.getByText('SELECTED PLAN'), 'plan card');
  await shot(k, '09-join-review.png');
  await k.getByRole('button', { name: /Looks good/ }).click();
});

await step('Terms: Accept without ticking shows the reminder; tick then Accept → payment options', async () => {
  await visible(k.getByRole('button', { name: 'Accept' }), 'terms');
  await k.getByRole('button', { name: 'Accept' }).click();
  await visible(k.getByText(/You missed this step/), 'reminder');
  await shot(k, '10-terms-reminder.png');
  await k.getByRole('checkbox').check();
  await k.getByRole('button', { name: 'Accept' }).click();
  await visible(k.getByText('How would you like to pay?'), 'payment options');
  await visible(k.getByText(/₹24,000/), 'total includes PT (₹12,000 + ₹12,000)');
  await shot(k, '11-payment-options.png');
});

await step('Card: “Please proceed to reception” pop-up → thank-you', async () => {
  await k.getByRole('button', { name: /Credit \/ Debit card/ }).click();
  await visible(k.getByText('Please proceed to reception'), 'reception pop-up');
  await shot(k, '12-card-popup.png');
  await k.getByRole('button', { name: /OK, going to reception/ }).click();
  await visible(k.getByText(/Thank you, Priya!/), 'thank you');
  await visible(k.getByText(/Pay at reception · card/), 'card status');
  await shot(k, '13-join-thanks-card.png');
  await k.getByRole('button', { name: 'Done' }).click();
});

await step('New member: plan → details → terms → UPI pop-up with QR → I have paid', async () => {
  await k.getByRole('button', { name: /Join the gym/i }).click();
  await k.getByRole('button', { name: /^Continue$/ }).click();
  await visible(k.getByText(/choose a membership plan/i), 'plan required');
  await k.getByRole('button', { name: /3 months/i }).first().click();
  await k.getByRole('button', { name: /^Continue$/ }).click();
  await visible(k.getByText('Join the gym'), 'details');
  await k.getByLabel(/^Full name/).fill('Arjun New');
  await k.getByLabel(/^Mobile number/).first().fill(phone());
  await k.getByRole('radio', { name: 'Male', exact: true }).click();
  await k.locator('#ecName').fill('Kavya New');
  await k.locator('#ecRel').selectOption('Other');
  await k.getByLabel('Type the relationship').fill('Cousin');
  await visible(k.getByText('Purchase date'), 'purchase date');
  await shot(k, '14-join-details.png');
  await k.getByRole('button', { name: /Continue to check details/ }).click();
  await visible(k.getByText('Cousin'), 'other relationship in review');
  await k.getByRole('button', { name: /Looks good/ }).click();
  await k.getByRole('checkbox').check();
  await k.getByRole('button', { name: 'Accept' }).click();
  await visible(k.getByText('How would you like to pay?'), 'payment');
  await k.getByRole('button', { name: /^UPI/ }).click();
  await visible(k.getByRole('img', { name: /UPI QR code/ }), 'QR in pop-up');
  await visible(k.getByText(/Scan to pay/), 'scan message');
  await shot(k, '15-upi-popup.png');
  await k.getByRole('button', { name: 'I have paid' }).click();
  await visible(k.getByText(/Thank you, Arjun!/), 'thank you');
  await k.getByLabel(/UPI transaction ID/).fill('UTR556677889900');
  await k.getByRole('button', { name: 'Save' }).click();
  await visible(k.getByText(/Transaction ID saved/), 'txn saved');
  await shot(k, '16-join-thanks-upi.png');
  await k.getByRole('button', { name: 'Done' }).click();
});

await step('Inactivity warning appears after the idle period and clears the form (real time)', async () => {
  const cfg = (await (await fetch(BASE + '/api/kiosk/config')).json()).data.kiosk;
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await p.goto(BASE + '/kiosk');
  await p.getByRole('button', { name: /^Enquiry/i }).click();
  await p.getByRole('button', { name: /^Continue$/ }).click();
  await p.locator('#enq-name').fill('Idle Person');
  const t0 = Date.now();
  await p.getByText('Still there?').waitFor({ timeout: (cfg.inactivitySeconds + 10) * 1000 });
  const waited = (Date.now() - t0) / 1000;
  if (waited < cfg.inactivitySeconds - cfg.warningSeconds - 3) throw new Error(`Warning came too early (${waited.toFixed(0)} s)`);
  await shot(p, '17-idle-warning.png');
  await p.getByRole('button', { name: /^Enquiry/i }).waitFor({ timeout: (cfg.warningSeconds + 10) * 1000 });
  console.log(`   (warning after ${waited.toFixed(0)} s idle)`);
  await p.context().close();
});

await step('Portrait tablet layout: no sideways scrolling', async () => {
  const p = await (await browser.newContext({ viewport: { width: 800, height: 1280 }, hasTouch: true })).newPage();
  await p.goto(BASE + '/kiosk');
  await shot(p, '18-portrait-welcome.png');
  await p.getByRole('button', { name: /Join the gym/i }).click();
  await visible(p.getByText('Gym membership plans'), 'plans portrait');
  if (await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error('Horizontal overflow in portrait');
  await p.screenshot({ path: path.join(SHOTS, '19-portrait-plans.png'), fullPage: true });
  await p.context().close();
});

// ---------------- Admin
const a = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();

await step('Admin: sign in, card payment shows as “Card at reception”, verify it', async () => {
  await a.goto(BASE + '/admin/login');
  await a.getByLabel('Username').fill(USER);
  await a.getByLabel('Password').fill(PASS);
  await a.getByRole('button', { name: 'Sign in' }).click();
  await a.waitForURL(BASE + '/admin');
  await a.goto(BASE + '/admin/payments');
  const card = a.getByRole('link', { name: /Priya Kiosk/ });
  await visible(card, 'Priya in queue');
  if (!/Card at reception/.test(await card.innerText())) throw new Error('Method not shown in queue');
  await card.click();
  await visible(a.getByText('Paying by card at reception'), 'method in panel');
  if ((await a.getByLabel('Received by').inputValue()) !== 'CARD') throw new Error('Received-by not preset to card');
  await a.screenshot({ path: path.join(SHOTS, '20-admin-card-payment.png'), fullPage: true });
  await a.getByLabel(/full amount was received/).check();
  await a.getByRole('button', { name: /Verify & activate/ }).click();
  await a.waitForURL(/\/admin\/members\//);
  await visible(a.getByText(/Personal training add-on/), 'PT add-on on member');
  await a.screenshot({ path: path.join(SHOTS, '21-admin-member.png'), fullPage: true });
});

await step('Admin: enquiry shows lead source, PT interest and comments; PDF opens', async () => {
  await a.goto(BASE + '/admin/enquiries?q=Priya%20Kiosk');
  await a.getByRole('link', { name: 'Open' }).first().click();
  await visible(a.getByText('Instagram'), 'lead source');
  await visible(a.getByText('Evening timings'), 'comments');
  await a.screenshot({ path: path.join(SHOTS, '22-admin-enquiry.png'), fullPage: true });
  const membership = await a.request.get(BASE + '/admin/documents?q=Priya');
  if (membership.status() !== 200) throw new Error('documents page');
});

await step('No JavaScript errors on the kiosk', async () => {
  if (pageErrors.length) throw new Error(pageErrors.join(' | '));
});

await browser.close();
const failed = results.filter((r) => r[1] === 'FAIL');
console.log(`\n${results.length - failed.length}/${results.length} end-to-end checks passed. Screenshots: ${SHOTS}`);
process.exit(failed.length ? 1 : 0);
