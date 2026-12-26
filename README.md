# Infinity Gym OS

Local gym membership kiosk and administration system by **Infinity Web & Apps**.

Runs entirely on the gym's reception computer and local network. No cloud database, no
hosting subscription, no payment gateway. Customer data lives in a local SQLite database
in a data folder you control.

| Where | What |
|---|---|
| `http://<reception-pc-ip>:3000/kiosk` | Touchscreen kiosk for the entrance tablet: join, enquire, continue an enquiry, pay by UPI QR or card/cash at the desk |
| `http://<reception-pc-ip>:3000/admin` | Password-protected staff dashboard |

## Features

- **Kiosk**: premium animated design (textured backdrop, glass cards, motion; respects reduced-motion),
  background gym scenes, membership plans plus a **personal training** package (buy either or both together), multi-step registration
  with inline validation (personal details, emergency contact with relationship), *Check your details*
  step, versioned terms acceptance (never pre-ticked; PT package terms shown first), payment by
  **UPI QR** (generated amount-specific QR or the gym's merchant QR) or **card / cash at the front
  desk**, "Pay later", an enquiry *requirement* form (membership, lead source, gender, PT interest,
  comments; no prices on the form — a *View price list* pop-up lists every plan, lowest price first)
  with an optional reference number, *Already enquired?* lookup by **mobile number** (reference
  ID optional, rate limited), inactivity warning and automatic data wipe between customers.
- **Admin**: overview analytics from real data, enquiries (search, filters, sorting, pagination,
  notes, status, archive, staff conversion), members (status, expiry, corrections, cancellation
  with reason), payment verification queue with audit trail, plan editor, terms version
  management, PDF preview/download/print/regenerate, backup & restore, settings
  (branding, payment, form fields, kiosk timers, minors, retention), staff accounts, audit log.
- **PDFs**: A4 enquiry forms and membership registrations with full accepted terms attached;
  unpaid documents are clearly marked *Pending payment — not a receipt*.
- **Data safety**: integer-paise money, price snapshots on every registration, transactions for
  multi-step operations, migrations (never destructive resets), consistent `VACUUM INTO`
  backups with checksums, validated restore with an automatic safety backup.
- **Security**: bcrypt passwords, no default password, DB-backed sessions with idle timeout,
  login lockout, server-side authorisation on every admin route, CSRF origin checks,
  LAN-only client allowlist, upload magic-byte validation, path-traversal protection,
  admin-only document access, audit logging, no personal data in logs.

## Quick start (Windows reception PC)

1. Install **Node.js 22 LTS** (or 20 LTS) from nodejs.org.
2. Copy this folder to e.g. `C:\GymOS\app`.
3. Edit `.env.example` → set `GYM_OS_DATA_DIR=C:\GymOS\gym-os-data` (outside the app folder), save as `.env`.
4. Double-click **`setup.bat`** – installs packages, creates the database, builds, and asks you to create the owner account.
5. Double-click **`start-gym-os.bat`**. The window shows the address to open on the tablet.
6. Run **`allow-firewall.bat`** as administrator, and **`install-autostart.bat`** if the client approves auto-start.
7. Sign in at `/admin`, then configure branding, plans, UPI payment and the **official terms** (registration stays locked until terms are published).
8. `setup.bat` also loads the Muscle House name, plans and prices on a first install (re-load with **`load-muscle-house-plans.bat`**).
9. Double-click **`secure-data-folder.bat`** so other Windows users cannot open the data folder.

Full instructions: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Documentation

- [Local deployment guide](docs/DEPLOYMENT.md)
- [Administrator user guide](docs/ADMIN_GUIDE.md)
- [Backup and recovery guide](docs/BACKUP_RECOVERY.md)
- [Testing report](docs/TESTING.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Client acceptance checklist](docs/ACCEPTANCE_CHECKLIST.md)

## Developer commands

```bash
npm install
npm run db:init            # apply migrations, create settings
npm run admin:create       # create an administrator (interactive)
npm run dev                # development server on 0.0.0.0:3000
npm test                   # unit + integration tests (temporary database)
npm run build && npm start # production build + LAN server (server.mjs)
npm run db:seed-demo       # demo data (use a separate GYM_OS_DATA_DIR!)
npm run plans:load-offer   # load the Muscle House plans + Standard PT (safe to re-run)
npm run test:e2e           # browser acceptance run against a running server
```

Stack: Next.js 14 · React 18 · TypeScript · Tailwind CSS · Framer Motion · SQLite · Prisma 5 · PDFKit · qrcode · Zod.
Fonts (Inter, Barlow Condensed) are bundled locally; the app makes no external network requests at runtime.
