# Known limitations

- **WhatsApp reference** is not sent automatically (that needs the paid WhatsApp Business API and internet).
  Customers can optionally scan a QR that opens a WhatsApp chat with the gym with their reference typed in.
- **Card payments** are taken at reception. The kiosk never collects card numbers (not permitted without a
  certified payment gateway).
- **Payment confirmation is manual.** UPI QR codes do not notify the system. Staff must check the
  merchant app or bank statement before verifying. There is no automatic reconciliation (out of scope).
- **Generated QR compatibility** depends on each UPI app. Test with the apps your customers use (see the
  on-site test). Some apps cap amounts or ignore the note field for personal (non-merchant) UPI IDs.
- **Single server.** One reception PC hosts the database. If it is off, asleep or disconnected, the tablet
  cannot be used. Running two copies against the same data folder is not supported.
- **Backups on the same PC do not protect against hardware loss.** Configure an external folder and keep
  off-site copies.
- **Browser kiosk lock-down is limited.** The web app cannot stop someone leaving the browser; use Android
  screen pinning or iPad Guided Access and a secure stand.
- **HTTP by default.** HTTPS on the LAN needs a locally trusted certificate (see DEPLOYMENT.md §8).
- **Terms content** is supplied by the gym. The software provides versioning and acceptance records,
  not legal wording. Placeholder/demo text is blocked from production registrations.
- **PDF fonts** use the standard Helvetica family for reliable offline rendering; amounts are printed as
  "INR 4,000.00" because that font has no ₹ glyph. Non-Latin names may not render correctly in PDFs.
- **Rate-limit counters** (login and lookup attempts) are held in memory; they reset when the server restarts
  (records themselves are always in the database).
- **Admin sign-out after restore**: restoring a backup signs everyone out.
- **Reference numbering** restarts at 0001 each calendar year (e.g. GYM-MEM-2027-0001).
- **Date-picker format** follows the tablet's language settings.
- **Not included (initial scope):** payment gateway, automatic reconciliation, biometric/attendance,
  access-control hardware, workout/trainer/diet features, WhatsApp marketing, cloud sync, multi-branch,
  native apps, direct CRM integration.
