# Administrator user guide

Open `http://<reception-pc-ip>:3000/admin` and sign in. Sessions end after 30 minutes without
activity. Five wrong passwords lock an account for 15 minutes.

**Roles**

| | Owner | Staff |
|---|---|---|
| Enquiries, members, payments, documents, notes | ✓ | ✓ |
| Plans, terms, settings, backups, staff accounts, audit log | ✓ | — |

## What customers do at the kiosk (V2)

- **Enquiry** (no terms): choose a plan (optional PT), then *Tell us about your requirement* — name, contact
  number, membership, how they heard about us, gender, personal training yes/no, comments. The enquiry date is
  filled in automatically. A reference number is optional; if a WhatsApp number is set in Settings, they can
  scan a QR to save it in a WhatsApp chat with the gym.
- **Join the gym**: plan (+ optional Standard PT add-on) → personal details → check details → terms (Accept) →
  payment: **UPI** (QR in a pop-up, then *I have paid*), or **Card / Cash at reception**.
- **Already enquired?**: mobile number **or** reference. They see what they enquired about and continue joining
  with their name, number and gender filled in.
- The kiosk shows *Still there?* after 60 seconds without a touch and resets 20 seconds later.

## Daily routine

1. **Pending payments → Awaiting verification.** For each customer who tapped *I have paid*:
   open your UPI merchant app or bank statement, find the payment (amount, time, UTR if the customer
   entered one). Tick *I have checked … the full amount was received* → **Verify & activate membership**.
   - If no payment arrived, **Reject payment** with a reason; the registration returns to *Pending payment*.
   - Customers who chose **Card** or **Cash** on the kiosk appear in *Awaiting verification* marked
     “Card at reception” / “Cash at reception”, with *Received by* already set. Take the payment, give the
     receipt, then verify.
   - Customers who tapped *I'll pay later* are in the *Pending payment* tab.
   - Never activate a membership just because the customer says they paid.
2. **Enquiries** → filter by *Follow-up required*; call customers, add notes, update the status.
3. **Overview** → check *expire within 7 days* and possible duplicates.

## Enquiries

- Statuses: New enquiry → Interested → Follow-up required → Ready to join → Converted / Closed.
  *Converted* is set automatically when a linked registration's payment is verified.
- **Convert to registration** (staff-assisted): only possible when the customer has accepted the
  *current* terms. Otherwise ask them to use *Already Enquired* on the kiosk with their mobile number and
  enquiry reference — they confirm their details, accept updated terms and go straight to payment.
- **Archive** hides an enquiry from the main list without deleting it (*Show archived* to see them).
- Mobile numbers are partly masked in lists; full details are shown on the record.

## Members

- Membership statuses: Pending payment, Awaiting verification, Active, Expired (set automatically after
  the expiry date), Cancelled.
- **Expiry rule**: the membership ends the day before the same date after the plan duration
  (1 Dec + 3 months → 28 Feb). If that date doesn't exist (31 Jan + 1 month), it ends on the last day of
  that month. If a payment is verified after the chosen start date has passed, the membership starts on
  the verification day so the member gets the full period.
- **Correct start date** recalculates the expiry. **Edit details** corrects customer information.
- **Cancel membership** requires a reason (kept in the audit log). Records are never deleted.
- Each registration keeps a **snapshot** of the plan and price — editing a plan later never changes it.

## Possible duplicates

When a new customer uses a mobile number that already exists, both records are flagged (families often
share a number). Open the customer from *Members → Possible duplicates*:
- **They are different people** clears the flag.
- **Same person — merge** moves all enquiries, registrations, documents and notes to the chosen record
  and archives the other one.

## Documents (PDF)

Every record has **Preview / Download / Print / Regenerate**. PDFs are regenerated automatically after
verification, rejection, cancellation and corrections. File names use references only
(`GYM-MEM-2026-0001.pdf`) — upload them to your CRM manually. Unpaid registrations are marked
*PENDING PAYMENT — NOT A RECEIPT*.

## Membership plans (owner)

Create, edit, deactivate (*Active* off) and reorder (▲▼) plans. **Type** is either *Gym membership* or
*Personal training (add-on)* — PT packages appear on the kiosk as an optional add-on below the membership
cards and are added to the payable amount. Fields: name, description, duration
and unit, original price, discounted/final price, registration fee, tax %, benefits, facilities,
services, featured. The *Customer pays* line shows the exact payable amount. Inactive plans disappear
from the kiosk but remain on historical records.

## Terms & conditions (owner)

1. **New terms version** → enter version label (e.g. `1.0`), effective date, title and paste the official text.
   Formatting: `# Heading`, `## Sub-heading`, `1.1 clause`, `- bullet`, blank line between paragraphs.
2. Check the preview → **Save draft** → **Publish this version**.
3. Published versions are locked. For changes, create a new version. Leave *Material change* ticked for any
   substantive change — returning customers must accept the new version before registering.
4. Only text the gym has approved should be published. The software does not provide legal wording.

## Settings (owner)

- **Branding**: name, logo (PNG/JPEG ≤ 5 MB), colours, welcome text, contact, address, reference prefix, PDF footer,
  **offer title** (e.g. New Year Fitness Offer), **scrolling offer banner** (items separated by •) and the
  **WhatsApp number** used for the optional reference QR.
- **UPI payments**: amount-specific QR from your UPI ID (recommended) or your existing merchant QR image.
  Use *Generate ₹1 test QR* during installation. Never enter UPI PINs or passwords anywhere.
- **Registration form fields**: show/require email, date of birth, address, emergency contact, start date.
- **Kiosk behaviour**: inactivity reset, warning length, auto-return after finishing, whether enquiries require terms.
- **Minors**: off by default. If enabled, under-age customers must provide guardian name, number and consent.
- **Backups**: automatic daily backup, hour, how many to keep, external copy folder.
- **Data retention**: anonymise old enquiry-only customers (preview first; requires typing ANONYMISE).
- **Staff accounts**, **Change my password**.

## Audit log (owner)

Shows sign-ins, failed sign-ins, verifications, rejections, cancellations, plan/terms/settings changes,
backups and restores, with who and when.
