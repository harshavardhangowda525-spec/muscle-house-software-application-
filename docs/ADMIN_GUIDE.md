# Administrator user guide

Open `http://<reception-pc-ip>:3000/admin` and sign in. Sessions end after 30 minutes without
activity. Five wrong passwords lock an account for 15 minutes.

**Roles**

| | Owner | Staff |
|---|---|---|
| Enquiries, members, payments, documents, notes | ✓ | ✓ |
| Plans, terms, settings, backups, staff accounts, audit log | ✓ | — |

## Daily routine

1. **Pending payments → Awaiting verification.** For each customer who tapped *I have paid*:
   open your UPI merchant app or bank statement, find the payment (amount, time, UTR if the customer
   entered one). Tick *I have checked … the full amount was received* → **Verify & activate membership**.
   - If no payment arrived, **Reject payment** with a reason; the registration returns to *Pending payment*.
   - Customers who chose **Card** or **Cash** on the kiosk appear in *Awaiting verification* marked
     *Card at desk* / *Cash at desk*. Take the payment (card machine or cash), then verify —
     *Received by* is already set to their choice. The kiosk never asks for card details.
   - Customers who pay at the desk without using the kiosk payment screen: open the *Pending payment*
     tab, choose the record, set *Received by* accordingly and verify.
   - Never activate a membership just because the customer says they paid.
2. **Enquiries** → filter by *Follow-up required*; call customers, add notes, update the status.
3. **Overview** → check *expire within 7 days* and possible duplicates.

## Enquiries

- Statuses: New enquiry → Interested → Follow-up required → Ready to join → Converted / Closed.
  *Converted* is set automatically when a linked registration's payment is verified.
- Kiosk enquiries have **no terms step**: the customer accepts the gym terms when they join.
- **Convert to registration** (staff-assisted): only possible when the customer has accepted the
  *current* terms (e.g. an earlier member). Otherwise ask them to use *Already Enquired* on the kiosk with
  their mobile number — they confirm their details, accept the terms and go straight to payment.
- Customers only need their **mobile number** on *Already enquired?*; the reference ID is optional. If
  several customers share a number, the most recent open enquiry or unpaid registration is used — staff
  can always convert the right enquiry from here.
- Each kiosk enquiry records the customer's **requirement**: plan of interest, personal training yes/no,
  how they heard about the gym (lead source) and comments. The list shows *PT* and *Source* columns.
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

Create, edit, deactivate (*Active* off) and reorder (▲▼) plans. Fields: name, description, duration
and unit, original price, discounted/final price, registration fee, tax %, benefits, facilities,
services, featured, ribbon text (e.g. *+ Free gym bag*). The *Customer pays* line shows the exact payable
amount. Inactive plans disappear from the kiosk but remain on historical records.
- **Type**: *Gym membership* or *Personal training*. Personal training packages show in their own
  section on the kiosk with *PT sessions included* and **Package terms** (shown before the gym terms and
  printed on the membership PDF).
- On the kiosk a customer can take a gym membership **and** a personal training package together: it is
  one registration with one combined payment (e.g. *3 Months + Standard PT*). The PDF lists both, and the
  membership runs until the later of the two end dates. PT can also be bought on its own.
- **Muscle House plans**: `load-muscle-house-plans.bat` creates or updates the 1/3/6/12-month plans and the
  Standard PT package (₹12,000 · 12 sessions · 22 days). Safe to run again; existing records are not changed.

## Terms & conditions (owner)

1. **New terms version** → enter version label (e.g. `1.0`), effective date, title and paste the official text.
   Formatting: `# Heading`, `## Sub-heading`, `1.1 clause`, `- bullet`, blank line between paragraphs.
2. Check the preview → **Save draft** → **Publish this version**.
3. Published versions are locked. For changes, create a new version. Leave *Material change* ticked for any
   substantive change — returning customers must accept the new version before registering.
4. Only text the gym has approved should be published. The software does not provide legal wording.

## Settings (owner)

- **Branding**: name, logo (PNG/JPEG ≤ 5 MB), colours, welcome text, offer title and tagline (kiosk banner),
  contact, address, reference prefix, PDF footer.
- **Enquiries**: the *How did you hear about us?* options (one per line).
- **UPI payments**: amount-specific QR from your UPI ID (recommended) or your existing merchant QR image.
  Use *Generate ₹1 test QR* during installation. Never enter UPI PINs or passwords anywhere.
- **Registration form fields**: show/require email, gender, date of birth, address, emergency contact
  (name, mobile, relationship), start date.
- **Kiosk behaviour**: inactivity reset, warning length, auto-return after finishing, and the kiosk form fields. The join form always shows the purchase date (today, read-only).
- **Minors**: off by default. If enabled, under-age customers must provide guardian name, number and consent.
- **Backups**: automatic daily backup, hour, how many to keep, external copy folder.
- **Data retention**: anonymise old enquiry-only customers (preview first; requires typing ANONYMISE).
- **Staff accounts**, **Change my password**.

## Audit log (owner)

Shows sign-ins, failed sign-ins, verifications, rejections, cancellations, plan/terms/settings changes,
backups and restores, with who and when.
