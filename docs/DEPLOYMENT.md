# Local deployment guide

This guide installs Infinity Gym OS on the gym's **reception computer** (the server) and
connects the **entrance tablet** over the gym's private Wi-Fi.

```
 Entrance tablet ──Wi-Fi──► Router ◄──LAN/Wi-Fi── Reception PC (Gym OS server + SQLite database)
   /kiosk                                          /admin (also usable from this PC)
```

> The reception PC must be **switched on, awake and running Gym OS** whenever the tablet is in use.
> The tablet's `localhost` is the tablet itself — it must use the reception PC's network address.

## 1. Requirements

| Item | Requirement |
|---|---|
| Reception PC | Windows 10/11, 8 GB RAM recommended, 5 GB free disk, wired or Wi-Fi on the gym network |
| Software | Node.js 22 LTS (or 20 LTS) — https://nodejs.org (internet needed only for installation and updates) |
| Tablet | Android 9+ (Chrome) or iPad (Safari), landscape mount recommended |
| Network | Private router; tablet and PC on the same network/subnet |

## 2. Install

1. Create `C:\GymOS\` and copy the application folder to `C:\GymOS\app`.
2. In `C:\GymOS\app`, copy `.env.example` to `.env` and edit:
   ```
   GYM_OS_DATA_DIR=C:\GymOS\gym-os-data
   HOST=0.0.0.0
   PORT=3000
   ```
   Keeping the data folder **outside** the app folder means updates never touch customer data.
3. Double-click **`setup.bat`**. It:
   - checks Node.js,
   - installs packages (`npm ci`),
   - creates the data folder structure and a session secret,
   - applies database migrations (`prisma migrate deploy` — never a destructive reset),
   - builds the production app,
   - asks you to create the **owner** account (there is no default password).
   Any failure is reported with `[ERROR]` and the script stops.
4. Double-click **`start-gym-os.bat`**. The window prints lines such as
   `On the tablet open: http://192.168.1.50:3000/kiosk`. If the server crashes, the script restarts it after 10 seconds.

Data folder layout:

```
C:\GymOS\gym-os-data\
  database\gym.sqlite        ← all records (SQLite, WAL mode)
  documents\enquiries\       ← GYM-ENQ-2026-0001.pdf …
  documents\memberships\     ← GYM-MEM-2026-0001.pdf …
  uploads\branding\          ← logo
  uploads\payment-qr\        ← merchant QR image
  backups\                   ← backup ZIPs
  logs\                      ← operational logs (no customer data)
  config\session.secret      ← signing key (do not share)
```

Restrict the folder: double-click **`secure-data-folder.bat`** (as the Windows user that runs Gym OS, not as
administrator). Only that Windows account, Administrators and Windows itself can then open it. The database file
is not encrypted, so also use a Windows password and turn on BitLocker / Device encryption.

## 3. Find the reception PC's IP address

`Win + R` → `cmd` → `ipconfig`. Use the **IPv4 Address** of the active adapter (e.g. `192.168.1.50`).

## 4. Give the PC a stable address

The tablet bookmark breaks if the PC's IP changes. Either:

- **DHCP reservation (recommended)**: in the router admin page, find *DHCP reservation / Address
  reservation / Static lease*, select the reception PC (match its MAC address from `ipconfig /all` →
  *Physical Address*) and reserve its current IP; or
- **Static IP on Windows**: Settings → Network → adapter → IP assignment → Manual, choosing an
  address outside the router's DHCP pool.

## 5. Firewall

Right-click **`allow-firewall.bat`** → *Run as administrator*. It allows inbound TCP on the configured port
for **Private** networks and the **local subnet only**. Then make sure Windows lists the gym Wi-Fi as a
**Private** network (Settings → Network → Properties → Network profile: Private).

Never create router *port forwarding* for Gym OS, and never use public tunnels (ngrok etc.).
As an extra safeguard the server itself refuses connections from non-private addresses
(`ALLOWED_NETWORKS` in `.env`).

## 6. Start automatically (with the client's approval)

- **`install-autostart.bat`** creates a Windows scheduled task that starts Gym OS minimised when the
  Windows user signs in. Configure that user to sign in automatically (e.g. `netplwiz`) and set
  *Power & sleep → Sleep: Never* (and disable hibernation on lid close for laptops).
- To start **before anyone signs in**, open Task Scheduler → the *Infinity Gym OS* task → Properties →
  *Run whether user is logged on or not* and trigger *At startup*. The account must have access to the
  app and data folders.
- `remove-autostart.bat` removes the task.

The server does not depend on a development terminal; `start-gym-os.bat` runs the production build.

## 7. Tablet setup

1. Connect the tablet to the gym's **private** Wi-Fi (not a guest network isolated from LAN devices).
2. Open `http://<PC-IP>:3000/kiosk` in Chrome (Android) or Safari (iPad). You should see the welcome screen.
3. Add to home screen for full-screen use: Chrome menu → *Add to Home screen*; Safari share → *Add to Home Screen*.
4. Disable auto-rotate if the stand is landscape; set screen timeout to the maximum or keep the tablet charging with *Stay awake* (Android developer options).
5. Lock the tablet to the kiosk app:
   - **Android – screen pinning**: Settings → Security → *App pinning* (or *Pin windows*) → On, *Ask for PIN before unpinning*. Open the kiosk, open Recents, tap the app icon → *Pin*.
   - **iPad – Guided Access**: Settings → Accessibility → Guided Access → On, set a passcode. Open the kiosk and triple-click the top/home button → Start.
   - For multiple devices, a managed kiosk/MDM solution can lock the device more strictly.

> A web application cannot by itself fully lock down a tablet's operating system. Use screen pinning /
> Guided Access, a secure stand, and keep the admin dashboard off the entrance tablet.

## 8. HTTPS on the local network (recommended where practical)

By default the app uses HTTP on the private network. To enable HTTPS:

1. Create a certificate for the PC's IP/hostname, e.g. with [mkcert](https://github.com/FiloSottile/mkcert):
   `mkcert -install` then `mkcert 192.168.1.50 gym-reception.local` (creates `.pem` and `-key.pem`).
2. Put both files in `C:\GymOS\certs\` and set in `.env`:
   ```
   HTTPS_CERT_FILE=C:\GymOS\certs\192.168.1.50+1.pem
   HTTPS_KEY_FILE=C:\GymOS\certs\192.168.1.50+1-key.pem
   ```
3. Install mkcert's root CA on the tablet (Android: Settings → Security → Install certificate; iPad:
   AirDrop/email the `rootCA.pem`, install profile, then enable it under *Certificate Trust Settings*).
4. Restart Gym OS and use `https://192.168.1.50:3000/kiosk`. Admin cookies are then marked `Secure`.

Without a trusted certificate, browsers show warnings — do not train staff to click through them.

## 9. Configure the gym (in /admin)

1. **Settings** → gym name, logo, colours, address, contact, reference prefix, PDF footer.
2. **Settings → UPI payments** → either the verified UPI ID + payee name (then *Generate ₹1 test QR* and
   scan with GPay, PhonePe, Paytm and BHIM — each must show the right payee and ₹1.00), or upload the
   existing merchant QR.
3. **Settings → Registration form fields** → enable only fields the gym genuinely needs.
4. **Membership plans** → create the real plans and prices. For Muscle House, run
   **`load-muscle-house-plans.bat`** (Gym OS can be running) to load the Muscle House plans
   and the Standard PT package, then check them in *Membership plans*.
5. **Terms & conditions** → paste the official wording, preview, **Publish**. Until then the kiosk shows
   *"Official gym terms and conditions pending configuration."* and registration is locked.
6. **Settings → Backups** → set an external backup folder (USB drive / NAS).
7. **Settings → Staff accounts** → create individual staff logins.

## 10. Demo installation vs production

- Demo: use a separate data folder, e.g. `GYM_OS_DATA_DIR=C:\GymOS\gym-os-data-demo`, then
  `npm run db:seed-demo`. It prints a one-time demo owner password and loads clearly labelled sample data.
  The seeder refuses to run on a database that already has real customer records.
- Before handover: point `.env` at the production data folder (fresh, empty), or run
  **`init-production.bat`** with the server stopped (it backs up, then erases all records; add
  `--keep-config` to keep settings, plans, non-demo terms and accounts).

## 11. Updating the application

1. Run `backup-gym-os.bat`.
2. Stop Gym OS (close its window).
3. Replace the files in `C:\GymOS\app` (keep `.env`).
4. Run `setup.bat` (applies new migrations, rebuilds). Data in `GYM_OS_DATA_DIR` is untouched.
5. Start Gym OS.

## 12. Troubleshooting

| Symptom | Fix |
|---|---|
| Tablet: "site can't be reached" | PC on and Gym OS window open? Same Wi-Fi? Correct IP? Firewall rule added and network set to Private? |
| `port 3000 is already in use` | Gym OS is already running (check the taskbar / Task Scheduler) or change `PORT`. |
| "Access denied: only available on the gym's local network" | The client IP is outside `ALLOWED_NETWORKS`; add your LAN range if it is unusual. |
| Kiosk says registration is not available | Publish the official terms in Admin → Terms. |
| QR shows "not set up" | Configure the UPI ID/payee name or upload the merchant QR in Settings. |
| Forgotten owner password | Another owner can reset it in Settings; otherwise run `create-admin.bat` to create a new owner. |
