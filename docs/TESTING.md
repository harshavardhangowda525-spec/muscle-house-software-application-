# Testing report

## PC release 1.1 (December 2026)

Run on the client zip installed from scratch (the steps `setup.bat` runs), on Linux with a real browser.

| Suite | Result |
|---|---|
| Type check, lint | clean |
| Unit + integration (`npm test`) | 50 / 50 |
| Kiosk + admin browser flows (`node tests/e2e/run.mjs`) | 16 / 16 |
| Whole-system check (`node tests/e2e/system-check.mjs`) | 40 / 40 |
| `npm audit --omit=dev` | 0 vulnerabilities |

Not run: the `.bat` files on Windows, the tablet app on a real tablet, and a real UPI payment.

Environment used for development testing: Linux, Node.js 22, Chromium (Playwright 1.63), production
build served by `server.mjs`. Windows-specific items and real UPI apps could not be exercised in the
development environment; they have on-site acceptance tests below.

## Automated suites

| Suite | Command | Result |
|---|---|---|
| Unit (dates, money, phone, UPI URI, terms parser) | `npm test` | 14 tests passed |
| Integration (services + real SQLite, temp database) | `npm test` | 31 tests passed |
| End-to-end browser run (kiosk 1280×800 & 800×1280, admin 1440×1000) | `npm run test:e2e` (server running, demo data) | 16/16 checks passed |
| Type check / lint / production build | `npm run typecheck`, `npm run build` | clean |

## Coverage of the required test list

| # | Scenario | How verified | Status |
|---|---|---|---|
| 1 | New membership registration | E2E kiosk flow; integration | Pass |
| 2 | Enquiry without payment | E2E; integration (idempotent resubmission) | Pass |
| 3 | Returning enquiry retrieval | E2E (prefilled details, straight to payment); integration | Pass |
| 4 | Invalid returning verification | E2E (wrong reference); integration (wrong phone/ref, identical generic error) + rate limit | Pass |
| 4a | Returning customer by mobile number only | E2E (no reference, details prefilled); integration (newest open record chosen) | Pass |
| 5 | Existing enquiry conversion | Integration (kiosk continuation & staff conversion, linked records) | Pass |
| 6 | Duplicate customer detection | Integration (flag both, mark distinct; merge implemented) | Pass |
| 7 | Plan selection | E2E | Pass |
| 8 | Price changes | Integration: previous vs current price disclosed; historical snapshot unchanged after plan edit | Pass |
| 9 | Terms acceptance | E2E: checkbox not pre-ticked, reminder shown if Accept is tapped without ticking; integration: registration refused without acceptance; blocked when terms unpublished or demo-only | Pass |
| 10 | Updated terms re-acceptance | Integration: material update requires re-acceptance; stale version refused; old acceptance superseded | Pass |
| 11 | QR generation | Unit: exact `upi://pay` URI; integration: payment screen QR PNG | Pass |
| 12 | Uploaded merchant QR display | Integration (merchant mode returns image URL); upload magic-byte validation in code | Pass |
| 13 | Pending payment creation | Integration | Pass |
| 14 | Customer payment declaration | E2E + integration: status Awaiting verification, membership NOT active | Pass |
| 14a | Card / cash at the front desk | E2E (Card → pay-at-desk pop-up); integration (method recorded, no transaction ID, staff queue, activates only on verification) | Pass |
| 14b | Personal training package | Integration: 22-day validity, ₹12,000, sessions and package terms in snapshot and PDF | Pass |
| 14c | Enquiry requirement form | E2E; integration (gender and PT answer required; lead source and comments stored; no terms step) | Pass |
| 14d | Membership + PT in one registration | E2E (both selected, combined total, PT on the payment screen); integration (one payment for the sum, expiry, PDF, only PT can be added) | Pass |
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
