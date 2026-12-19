# Testing report

## Full system check (December 2026)

Run on a fresh local install (SQLite database in `gym-os-data/`), production build, real browser.

| Suite | Command | Result |
|---|---|---|
| Type check | `npm run typecheck` | clean |
| Lint | `npm run lint` | clean |
| Unit + integration (real SQLite) | `npm test` | 45 / 45 |
| Kiosk + admin browser flows | `node tests/e2e/run.mjs` | 11 / 11 |
| Whole-system check | `node tests/e2e/system-check.mjs` | 42 / 42 |
| Dependency audit (shipped packages) | `npm audit --omit=dev` | 0 vulnerabilities |
| Busy-hour load (22 simultaneous submissions + 40 page loads) | — | all saved, unique references, 0 database-lock errors |

`system-check.mjs` opens every admin page as owner and as staff, follows detail links, round-trips
settings, creates/edits/deactivates a plan, drafts/edits/deletes terms, creates and disables a staff
account (session ends immediately), creates → downloads → validates → restores a backup (a change made
after the backup is gone; the app keeps working), signs out, and sends cross-site, unauthenticated,
forged-cookie, malformed, oversized and path-traversal requests (all refused with 4xx, never a crash).
Both browser scripts take `GYM_OS_URL`, `GYM_OS_ADMIN_USER` and `GYM_OS_ADMIN_PASSWORD`, and need
Playwright (`NODE_PATH=$(npm root -g)` when it is installed globally).

Fixed during this check:
- Security updates: Next.js 14.2.35 → 15.5.31 (14.x had unpatched advisories, including remote code
  execution on Windows-hosted servers), React 19, Zod 4, adm-zip 0.6.1 (backup files), PostCSS 8.5.35.
- framer-motion 11 → 12: version 11 froze kiosk screen changes under React 19.
- Zod 4: an owner-required *Gender* field could be skipped when the field was missing from the request.
  Fixed, with a regression test (`tests/unit/customer-schema.test.ts`).
- Opening a link to a record that no longer exists crashed the admin page (HTTP 500); it now shows a
  "Not found" page.

## V2 update (client revisions)

| Suite | Result |
|---|---|
| Unit + integration (`npm test`) | 41 passed — adds: enquiry without terms, enquiry required fields, lookup by mobile number only (reveals only name/number/gender + what was enquired), PT add-on pricing and snapshot, card-at-reception declaration never activates the membership, terms re-acceptance via the join flow |
| Browser run (`npm run test:e2e`, demo data) | 11/11 — welcome with offer banner; enquiry (plan + PT carried into the form, validation messages that clear when fixed, check details, thank-you with optional reference, no terms); returning by mobile only; terms reminder; card → reception pop-up; new member → UPI pop-up with QR → *I have paid* + transaction ID; idle warning after 60 s; portrait layout; admin card verification and PT add-on on the member; enquiry fields in admin; no JavaScript errors |
| Typecheck / lint / production build | clean |

The original V1 report follows.


Environment used for development testing: Linux, Node.js 22, Chromium (Playwright 1.63), production
build served by `server.mjs`. Windows-specific items and real UPI apps could not be exercised in the
development environment; they have on-site acceptance tests below.

## Automated suites

| Suite | Command | Result |
|---|---|---|
| Unit (dates, money, phone, UPI URI, terms parser) | `npm test` | 14 tests passed |
| Integration (services + real SQLite, temp database) | `npm test` | 24 tests passed |
| End-to-end browser run (kiosk 1280×800 & 800×1280, admin 1440×1000) | `npm run test:e2e` (server running, demo data) | 16/16 checks passed |
| Type check / lint / production build | `npm run typecheck`, `npm run build` | clean |

## Coverage of the required test list

| # | Scenario | How verified | Status |
|---|---|---|---|
| 1 | New membership registration | E2E kiosk flow; integration | Pass |
| 2 | Enquiry without payment | E2E; integration (idempotent resubmission) | Pass |
| 3 | Returning enquiry retrieval | E2E (prefilled details, straight to payment); integration | Pass |
| 4 | Invalid returning verification | E2E (wrong reference); integration (wrong phone/ref, identical generic error) + rate limit | Pass |
| 5 | Existing enquiry conversion | Integration (kiosk continuation & staff conversion, linked records) | Pass |
| 6 | Duplicate customer detection | Integration (flag both, mark distinct; merge implemented) | Pass |
| 7 | Plan selection | E2E | Pass |
| 8 | Price changes | Integration: previous vs current price disclosed; historical snapshot unchanged after plan edit | Pass |
| 9 | Terms acceptance | E2E: checkbox not pre-ticked, Continue disabled until ticked; integration: registration refused without acceptance; blocked when terms unpublished or demo-only | Pass |
| 10 | Updated terms re-acceptance | Integration: material update requires re-acceptance; stale version refused; old acceptance superseded | Pass |
| 11 | QR generation | Unit: exact `upi://pay` URI; integration: payment screen QR PNG | Pass |
| 12 | Uploaded merchant QR display | Integration (merchant mode returns image URL); upload magic-byte validation in code | Pass |
| 13 | Pending payment creation | Integration | Pass |
| 14 | Customer payment declaration | E2E + integration: status Awaiting verification, membership NOT active | Pass |
| 15 | Administrator payment verification | E2E (requires confirmation tick) + integration (audit log, verifier recorded) | Pass |
| 16 | Membership activation | E2E + integration; enquiry → Converted | Pass |
| 17 | Expiry calculation | Unit: calendar months, end-of-month clamp, leap years, year rollover, days/weeks; integration: auto-expire | Pass |
| 18 | Enquiry PDF | Integration + visual inspection | Pass |
| 19 | Membership PDF | Integration + visual inspection (verified & pending banners) | Pass |
| 20 | Multi-page terms PDF | Integration (80-clause terms → ≥3 pages); visual check of page breaks/footers | Pass |
| 21 | Admin authentication | E2E (redirect, wrong password message, sign-in); integration (sessions, forged token, lockout after 5 failures, weak passwords refused) | Pass |
| 22 | Unauthorised route access | HTTP probes: admin APIs/PDFs return 401 without session; cross-origin POST returns 403; E2E: PDF link 401 in anonymous browser | Pass |
| 23 | Kiosk inactivity reset | E2E real-time: warning shown, then reset with fields empty | Pass |
| 24 | Simultaneous tablet + admin usage | 28 concurrent kiosk submissions + 25 concurrent reads: all succeeded in 0.65 s, unique references; integration parallel test | Pass |
| 25 | Persistence after restart | Record counts identical before/after server restart; data folder outside build output | Pass |
| 26 | Backup creation | Integration + E2E dashboard button | Pass |
| 27 | Backup restoration | Integration: restore reverts later changes, safety backup created; corrupted ZIP rejected | Pass |
| 28 | Offline operation | Browser with all non-local requests blocked: 0 external requests; fonts load from bundle | Pass |
| 29 | Recovery after interrupted operations | Integration: failure mid-registration leaves no customer, membership, payment or reference consumed | Pass |
| 30 | Responsive tablet layouts | E2E landscape 1280×800 and portrait 800×1280 (no horizontal overflow) | Pass |

## Issues found and fixed during testing

- **Concurrent writes timed out** under load (SQLite lock contention between pooled connections).
  Fixed by serialising write transactions in-process and using a single SQLite connection with busy timeout;
  re-tested with 28 parallel registrations — no errors.
- Payment verification panel kept the previous customer's form state when switching records — fixed (keyed per payment).
- Chart's last date label clipped — fixed.

## Chart colours

Two-series chart colours (`#5A7BD6` enquiries, `#7FA82A` registrations) were validated on the dark
surface `#17191C`: lightness band, chroma, colour-vision-deficiency separation (ΔE 28.4), normal-vision
separation and contrast all pass. Charts also have a legend, hover values and a *View as table* option.

## On-site acceptance tests (cannot be done in development)

| Test | Steps | Expected |
|---|---|---|
| Windows install | Run `setup.bat` on the reception PC | Completes with "Setup complete"; owner account created |
| Auto-start | `install-autostart.bat`, restart PC, sign in | Gym OS window starts minimised; tablet loads kiosk |
| Firewall / LAN | `allow-firewall.bat`; open kiosk URL on the tablet | Kiosk loads over Wi-Fi; a phone on mobile data cannot reach it |
| Stable IP | Reserve IP in router; reboot router and PC | Same IP, tablet bookmark works |
| UPI apps | Settings → Generate ₹1 test QR; scan with GPay, PhonePe, Paytm, BHIM | Each shows correct payee and ₹1.00; complete one ₹1 payment and verify it in the merchant app |
| Merchant QR | Upload printed merchant QR; run a registration | QR displays; instructions say to enter the amount manually |
| Tablet lock | Android screen pinning / iPad Guided Access | Customer cannot leave the kiosk without the PIN |
| Printing | Admin → member → Print | A4 prints cleanly on the gym printer |
| External backup | Set USB/NAS folder; Create backup | File appears in the external folder |
| Restore drill | Restore yesterday's backup on a spare PC | Records, PDFs and logo present |
| Power cut | Switch off the PC mid-day, restart | Gym OS restarts; no data loss beyond the interrupted request |
