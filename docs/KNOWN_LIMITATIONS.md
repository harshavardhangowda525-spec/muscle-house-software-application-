# Known limitations

- **Payment confirmation is manual.** UPI QR codes do not notify the system. Staff must check the
  merchant app or bank statement before verifying. There is no automatic reconciliation (out of scope).
- **Card payments are taken at the front desk.** Online card payments need a payment gateway (out of
  scope), and the kiosk must never collect card numbers. Customers choosing *Card* or *Cash* are sent to
  reception; RuPay credit cards linked to a UPI app can also pay through the UPI QR.
- **Mobile-only lookup.** *Already enquired?* accepts just a mobile number (the client's choice), so anyone
  who knows a customer's number can see that customer's first name and continue their enquiry. Only the
  details needed to continue are shown, and attempts are rate limited.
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
