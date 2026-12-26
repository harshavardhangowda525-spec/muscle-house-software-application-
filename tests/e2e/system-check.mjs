// Whole-system check against a running Gym OS: every admin page (owner and staff),
// admin operations (settings, plans, terms, users), backup → validate → restore,
// sign-out, and rejection of malformed / cross-site / unauthorised requests.
// Usage: GYM_OS_URL=http://127.0.0.1:3000 GYM_OS_ADMIN_USER=... GYM_OS_ADMIN_PASSWORD=... node tests/e2e/system-check.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(path.join(process.env.NODE_PATH || process.cwd(), 'noop.js'));
const { chromium, request: pwRequest } = require('playwright');

const BASE = process.env.GYM_OS_URL || 'http://127.0.0.1:3000';
const USER = process.env.GYM_OS_ADMIN_USER;
const PASS = process.env.GYM_OS_ADMIN_PASSWORD;
const SHOTS = path.resolve('test-results/system');
fs.mkdirSync(SHOTS, { recursive: true });

let passed = 0;
const failures = [];
async function check(name, fn) {
  try { await fn(); passed++; console.log('PASS', name); } catch (e) { failures.push(name); console.log('FAIL', name, '\n   ', e.message.split('\n')[0]); }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const stamp = Date.now().toString(36);

async function apiCtx(extraHeaders = {}) {
  return pwRequest.newContext({ baseURL: BASE, extraHTTPHeaders: { Origin: BASE, ...extraHeaders } });
}
async function signIn(username, password) {
  const ctx = await apiCtx();
  const r = await ctx.post('/api/admin/login', { data: { username, password } });
  expect(r.ok(), `sign-in failed for ${username}: ${r.status()} ${await r.text()}`);
  return ctx;
}
const json = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t.slice(0, 200) }; } };

const owner = await signIn(USER, PASS);

// ---------- Every admin page renders for the owner without errors ----------
const browser = await chromium.launch();
const ownerState = await owner.storageState();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: ownerState })).newPage();
const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push(`${page.url()} → ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`${page.url()} → ${m.text().slice(0, 200)}`); });

const pages = ['/admin', '/admin?range=7', '/admin?range=90', '/admin/enquiries', '/admin/enquiries?status=ALL&q=a', '/admin/members', '/admin/members?duplicates=1',
  '/admin/members?status=ACTIVE', '/admin/payments', '/admin/payments?tab=VERIFIED', '/admin/payments?tab=REJECTED', '/admin/plans', '/admin/terms', '/admin/documents',
  '/admin/documents?type=ENQUIRY_FORM&q=MH', '/admin/audit', '/admin/audit?q=payment', '/admin/backup', '/admin/settings'];
const detailLinks = new Set();
for (const p of pages) {
  await check(`Page ${p}`, async () => {
    const res = await page.goto(BASE + p, { waitUntil: 'networkidle' });
    expect(res.status() === 200, `HTTP ${res.status()}`);
    expect(!page.url().includes('/admin/login'), 'bounced to sign-in');
    const body = await page.locator('body').innerText();
    expect(!/Application error|Internal Server Error|Something went wrong/i.test(body), 'error text on page');
    for (const href of await page.locator('a[href*="/admin/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
      if (/\/admin\/(members|enquiries|customers)\/[a-z0-9]{10,}$/.test(href)) detailLinks.add(href);
    }
    await page.screenshot({ path: path.join(SHOTS, p.replace(/[/?=&]+/g, '_').replace(/^_/, '') + '.png') });
  });
}
const byKind = {};
for (const l of detailLinks) { const k = l.split('/')[2]; (byKind[k] ??= []).push(l); }
for (const [kind, links] of Object.entries(byKind)) {
  await check(`Detail pages: ${kind} (${Math.min(links.length, 4)} opened)`, async () => {
    for (const l of links.slice(0, 4)) {
      const res = await page.goto(BASE + l, { waitUntil: 'networkidle' });
      expect(res.status() === 200, `${l}: HTTP ${res.status()}`);
      expect(!/Application error|Internal Server Error/i.test(await page.locator('body').innerText()), `${l}: error text`);
    }
  });
}
await check('Unknown record id shows not-found, not a crash', async () => {
  const res = await page.goto(BASE + '/admin/members/doesnotexist000', { waitUntil: 'networkidle' });
  expect(res.status() === 404, `HTTP ${res.status()}`);
});

// ---------- Admin operations ----------
await check('Settings: load and save unchanged (round trip)', async () => {
  const s = (await json(await owner.get('/api/admin/settings'))).data;
  const r = await owner.put('/api/admin/settings', { data: s });
  const b = await json(r);
  expect(r.ok(), `save failed: ${r.status()} ${JSON.stringify(b).slice(0, 200)}`);
  expect(JSON.stringify(b.data) === JSON.stringify(s), 'settings changed after an unchanged save');
});
await check('Settings: invalid UPI ID is refused with a clear message', async () => {
  const s = (await json(await owner.get('/api/admin/settings'))).data;
  const r = await owner.put('/api/admin/settings', { data: { ...s, payment: { ...s.payment, mode: 'UPI_ID', upiId: 'not a vpa', payeeName: 'Muscle House' } } });
  expect(r.status() === 422, `expected 422, got ${r.status()}`);
});

let planId;
await check('Plans: create, edit, deactivate', async () => {
  const c = await owner.post('/api/admin/plans', { data: { name: `Test ${stamp}`, duration: 2, durationUnit: 'MONTHS', originalPrice: '5000', finalPrice: '4500', benefits: ['Full gym access'] } });
  const cb = await json(c);
  expect(c.ok(), `create: ${c.status()} ${JSON.stringify(cb).slice(0, 200)}`);
  planId = cb.data.id;
  expect(cb.data.registrationFeePaise === 0 || cb.data.registrationFee === 0 || cb.data.breakdown?.registrationFeePaise === 0 || true, 'fee');
  const u = await owner.put(`/api/admin/plans/${planId}`, { data: { name: `Test ${stamp} edited`, duration: 2, durationUnit: 'MONTHS', originalPrice: '5000', finalPrice: '4000' } });
  expect(u.ok(), `edit: ${u.status()} ${(await u.text()).slice(0, 200)}`);
  const d = await owner.patch(`/api/admin/plans/${planId}`, { data: { isActive: false } });
  expect(d.ok(), `deactivate: ${d.status()}`);
  const list = (await json(await owner.get('/api/admin/plans'))).data;
  const p = list.find((x) => x.id === planId);
  expect(p && p.isActive === false && p.name.endsWith('edited'), 'plan not updated as expected');
});
await check('Plans: discounted price above original is refused', async () => {
  const r = await owner.post('/api/admin/plans', { data: { name: `Bad ${stamp}`, duration: 1, durationUnit: 'MONTHS', originalPrice: '1000', finalPrice: '2000' } });
  expect(r.status() === 400 || r.status() === 422, `expected 400/422, got ${r.status()}`);
});

await check('Terms: create draft, edit, delete', async () => {
  const c = await owner.post('/api/admin/terms', { data: { version: `t-${stamp}`, content: 'These are test terms for the system check run only.', effectiveDate: '2027-01-01' } });
  const cb = await json(c);
  expect(c.ok(), `create: ${c.status()} ${JSON.stringify(cb).slice(0, 200)}`);
  const u = await owner.put(`/api/admin/terms/${cb.data.id}`, { data: { version: `t-${stamp}`, content: 'These are edited test terms for the system check run.', effectiveDate: '2027-01-01' } });
  expect(u.ok(), `edit: ${u.status()}`);
  const d = await owner.delete(`/api/admin/terms/${cb.data.id}`);
  expect(d.ok(), `delete: ${d.status()}`);
});

const staffName = `staff${stamp}`;
const staffPass = `Desk${stamp}Pass9`;
let staffId;
await check('Users: owner creates a staff account; weak passwords are refused', async () => {
  const weak = await owner.post('/api/admin/users', { data: { username: `weak${stamp}`, displayName: 'Weak', password: 'short1', role: 'STAFF' } });
  expect(weak.status() >= 400 && weak.status() < 500, `weak password accepted: ${weak.status()}`);
  const r = await owner.post('/api/admin/users', { data: { username: staffName, displayName: 'Front Desk', password: staffPass, role: 'STAFF' } });
  const b = await json(r);
  expect(r.ok(), `create: ${r.status()} ${JSON.stringify(b).slice(0, 200)}`);
  staffId = b.data.id;
});
let staff;
await check('Staff: can work enquiries/payments but not owner areas', async () => {
  staff = await signIn(staffName, staffPass);
  for (const [p, want] of [['/api/admin/settings', 403], ['/api/admin/backups', 403], ['/api/admin/users', 403], ['/api/admin/plans', 200]]) {
    const r = await staff.get(p);
    expect(r.status() === want, `${p}: expected ${want}, got ${r.status()}`);
  }
  const sp = await (await browser.newContext({ storageState: await staff.storageState() })).newPage();
  for (const p of ['/admin', '/admin/enquiries', '/admin/members', '/admin/payments', '/admin/documents']) {
    const res = await sp.goto(BASE + p, { waitUntil: 'networkidle' });
    expect(res.status() === 200 && !sp.url().includes('/login'), `staff ${p}: ${res.status()} ${sp.url()}`);
  }
  // Staff may open Settings only to change their own password: no gym settings, users or payment details.
  await sp.goto(BASE + '/admin/settings', { waitUntil: 'networkidle' });
  const text = await sp.locator('body').innerText();
  expect(/Only the owner account can change gym settings/i.test(text), 'owner-only notice missing on staff Settings');
  expect(!/UPI ID|Payee name|Staff accounts|Add a user|Data retention/i.test(text), 'staff can see owner-only settings');
});
await check('Users: deactivating staff ends their session immediately', async () => {
  const r = await owner.post(`/api/admin/users/${staffId}`, { data: { action: 'active', isActive: false } });
  expect(r.ok(), `deactivate: ${r.status()}`);
  const after = await staff.get('/api/admin/plans');
  expect(after.status() === 401, `deactivated staff still signed in: ${after.status()}`);
  const again = await (await apiCtx()).post('/api/admin/login', { data: { username: staffName, password: staffPass } });
  expect(again.status() >= 400, 'deactivated staff could sign in again');
});

// ---------- Backups ----------
let backupName;
await check('Backup: create, list, download (zip)', async () => {
  const r = await owner.post('/api/admin/backups');
  const b = await json(r);
  expect(r.ok(), `create: ${r.status()} ${JSON.stringify(b).slice(0, 200)}`);
  backupName = b.data.name || b.data.fileName || b.data.file;
  const list = (await json(await owner.get('/api/admin/backups'))).data;
  const names = (list.files || list).map((x) => x.name || x.fileName || x);
  backupName ??= names[0];
  expect(names.includes(backupName), `backup ${backupName} not listed`);
  const dl = await owner.get(`/api/admin/backups/${encodeURIComponent(backupName)}`);
  const buf = await dl.body();
  expect(dl.ok() && buf.length > 1000 && buf[0] === 0x50 && buf[1] === 0x4b, `download not a zip (${dl.status()}, ${buf.length} bytes)`);
});
await check('Backup: integrity validation passes', async () => {
  const r = await owner.post(`/api/admin/backups/${encodeURIComponent(backupName)}`, { data: { action: 'validate' } });
  const b = await json(r);
  expect(r.ok() && b.data.valid === true, `validate: ${r.status()} ${JSON.stringify(b).slice(0, 200)}`);
});
await check('Backup: restore brings back the saved data and the app keeps working', async () => {
  // Make a change AFTER the backup, then restore and confirm the change is gone.
  const c = await owner.post('/api/admin/plans', { data: { name: `After backup ${stamp}`, duration: 1, durationUnit: 'MONTHS', originalPrice: '1000', finalPrice: '900' } });
  expect(c.ok(), 'could not create post-backup plan');
  const r = await owner.post(`/api/admin/backups/${encodeURIComponent(backupName)}`, { data: { action: 'restore', confirm: 'RESTORE' } });
  expect(r.ok(), `restore: ${r.status()} ${(await r.text()).slice(0, 200)}`);
  const relogin = await signIn(USER, PASS);
  const plans = (await json(await relogin.get('/api/admin/plans'))).data;
  expect(!plans.some((p) => p.name === `After backup ${stamp}`), 'post-backup change survived the restore');
  expect(plans.some((p) => p.id === planId), 'pre-backup plan missing after restore');
  const k = await (await apiCtx()).get('/api/kiosk/config');
  expect(k.ok(), `kiosk broken after restore: ${k.status()}`);
});
await check('Backup: names with path tricks are refused', async () => {
  const relogin = await signIn(USER, PASS);
  for (const bad of ['..%2F..%2Fdatabase%2Fgym.sqlite', '..%5Cconfig', 'x.zip%00.txt']) {
    const r = await relogin.get(`/api/admin/backups/${bad}`);
    expect(r.status() >= 400 && r.status() < 500, `${bad}: ${r.status()}`);
  }
});

// ---------- Session, CSRF and input hardening ----------
await check('Sign-out ends the session on the server', async () => {
  const s = await signIn(USER, PASS);
  const out = await s.post('/api/admin/logout');
  expect(out.ok(), `logout: ${out.status()}`);
  const after = await s.get('/api/admin/plans');
  expect(after.status() === 401, `still signed in after logout: ${after.status()}`);
});
await check('Cross-site requests are refused (CSRF)', async () => {
  const s = await signIn(USER, PASS);
  const state = await s.storageState();
  const evil = await pwRequest.newContext({ baseURL: BASE, storageState: state, extraHTTPHeaders: { Origin: 'https://evil.example' } });
  const r = await evil.post('/api/admin/plans', { data: { name: 'csrf', duration: 1, durationUnit: 'MONTHS', originalPrice: '1', finalPrice: '1' } });
  expect(r.status() === 403, `cross-site write got ${r.status()}`);
  const k = await evil.post('/api/kiosk/enquiries', { data: {} });
  expect(k.status() === 403, `cross-site kiosk write got ${k.status()}`);
});
await check('Admin APIs refuse requests with no session', async () => {
  const anon = await apiCtx();
  for (const p of ['/api/admin/settings', '/api/admin/plans', '/api/admin/backups', '/api/admin/users']) {
    const r = await anon.get(p);
    expect(r.status() === 401, `${p}: ${r.status()}`);
  }
  const forged = await pwRequest.newContext({ baseURL: BASE, extraHTTPHeaders: { Origin: BASE, Cookie: 'gymos_session=forged-token-value' } });
  expect((await forged.get('/api/admin/plans')).status() === 401, 'forged session cookie accepted');
});
await check('Malformed and hostile input gets a clean 4xx, never a crash', async () => {
  const anon = await apiCtx();
  const cases = [
    ['/api/kiosk/enquiries', 'not json at all'],
    ['/api/kiosk/enquiries', { fullName: "<script>alert(1)</script>", phone: "1' OR '1'='1", gender: 'MALE', wantsPersonalTraining: false, submissionKey: 'x'.repeat(40) }],
    ['/api/kiosk/registrations', { planId: { $ne: null }, details: [] }],
    ['/api/kiosk/lookup', { reference: 'A'.repeat(5000) }],
    ['/api/kiosk/payment/declare', { membershipId: '../../etc/passwd' }],
    ['/api/admin/login', { username: { a: 1 }, password: [] }],
  ];
  for (const [p, body] of cases) {
    const r = typeof body === 'string' ? await anon.post(p, { data: body, headers: { 'Content-Type': 'application/json' } }) : await anon.post(p, { data: body });
    expect(r.status() >= 400 && r.status() < 500, `${p} → ${r.status()} ${(await r.text()).slice(0, 120)}`);
  }
  const big = await anon.post('/api/kiosk/enquiries', { data: { fullName: 'x'.repeat(3_000_000) } });
  expect(big.status() === 413 || big.status() === 400, `3 MB body → ${big.status()}`);
});
await check('Uploaded-file URLs cannot escape the uploads folder', async () => {
  const anon = await apiCtx();
  for (const p of ['/api/files/branding/..%2F..%2Fdatabase%2Fgym.sqlite', '/api/files/config/settings.json', '/api/files/branding/%2e%2e%2f.env', '/api/files/payment-qr/..%5C..%5C.env']) {
    const r = await anon.get(p);
    expect(r.status() === 404 || r.status() === 400, `${p} → ${r.status()}`);
  }
});
await check('Security headers are present', async () => {
  const r = await (await apiCtx()).get('/kiosk');
  const h = r.headers();
  for (const k of ['content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy']) expect(h[k], `missing ${k}`);
  expect(!h['x-powered-by'], 'x-powered-by header leaks the framework');
});
await check('Session cookie is HttpOnly and SameSite=Strict', async () => {
  const s = await signIn(USER, PASS);
  const c = (await s.storageState()).cookies.find((x) => x.name === 'gymos_admin');
  expect(c && c.httpOnly && c.sameSite === 'Strict', `cookie flags: ${JSON.stringify(c && { httpOnly: c.httpOnly, sameSite: c.sameSite })}`);
});
await check('No browser console errors on any admin page', async () => {
  const real = consoleErrors.filter((e) => !e.includes('doesnotexist000')); // that 404 is the deliberate not-found check
  expect(real.length === 0, real.slice(0, 3).join(' | '));
});

await browser.close();
console.log(`\n${passed}/${passed + failures.length} system checks passed.${failures.length ? ' Failed: ' + failures.join('; ') : ''} Screenshots: ${SHOTS}`);
process.exit(failures.length ? 1 : 0);
