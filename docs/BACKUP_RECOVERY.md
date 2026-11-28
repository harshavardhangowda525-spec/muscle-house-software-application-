# Backup and recovery guide

All gym data is on one computer. **If that computer's disk fails, is stolen or is damaged, any backup
stored only on the same computer is lost with it.** Keep copies on a separate device.

## What a backup contains

A single ZIP (`gym-os-backup-YYYYMMDD-HHMMSS-<type>.zip`) in `<data folder>\backups\` with:

- `database/gym.sqlite` — a consistent snapshot taken with SQLite `VACUUM INTO` (safe while the kiosk
  and admin are in use; the live file is never copied mid-write),
- `uploads/` — logo and payment QR images,
- `documents/` — all generated PDFs,
- `config/` — session secret and a copy of `.env`,
- `manifest.json` — SHA-256 checksum of every file and the database migration list.

Backups contain personal data. Store them securely (encrypted USB drive or protected network folder).

## Making backups

| Method | How |
|---|---|
| Automatic | Settings → Backups → *Create an automatic backup every day* (default on, after 22:00, keeps the last 30). Runs while Gym OS is running. |
| Manual (dashboard) | Backup & restore → **Create backup** |
| Manual (desktop) | Double-click `backup-gym-os.bat` (works with the server running or stopped) |
| Scheduled via Windows | Task Scheduler → run `backup-gym-os.bat nopause` daily |
| Off-site copy | Settings → Backups → *External copy folder* (e.g. `E:\GymBackups` or `\\NAS\gym-backups`): every backup is copied there automatically. Also download one weekly from the dashboard. |

If the external folder is unavailable (USB unplugged), the backup still completes locally and the audit
log records *EXTERNAL COPY FAILED*.

## Checking a backup

Backup & restore → **Validate**: verifies every checksum, runs SQLite `PRAGMA integrity_check` on the
database inside, and confirms it is a Gym OS database.

## Restoring

1. Backup & restore → (optionally *Upload & validate* a ZIP from a USB drive) → **Restore** on the backup.
2. Type `RESTORE` to confirm.
3. Gym OS automatically:
   - validates the backup,
   - creates a **safety backup** of the current data (`…-safety.zip`),
   - replaces the database, documents and uploads,
   - applies any newer database migrations.
4. You are signed out (sessions belong to the restored data). Sign in again.

To undo a restore, restore the safety backup it created.

## Recovering on a new computer

1. Install Node.js and copy the application folder; create `.env` (set `GYM_OS_DATA_DIR`).
2. Run `setup.bat` (creates an empty database and asks for an owner account — create a temporary one).
3. Start Gym OS, sign in, open Backup & restore → *Upload & validate* the latest backup ZIP → **Restore**.
4. Sign in with the accounts from the backup. Remove the temporary account if it is not in the backup.
5. Update the tablet bookmark if the new PC has a different IP address.

## Manual recovery (dashboard unavailable)

1. Stop Gym OS.
2. Unzip the backup.
3. Copy `database\gym.sqlite` to `<data folder>\database\gym.sqlite` (delete any `gym.sqlite-wal` / `-shm` files first),
   and copy `uploads\` and `documents\` into the data folder.
4. Run `setup.bat` (applies migrations) and start Gym OS.

## Recommended routine

- Daily: automatic backup with external copy.
- Weekly: download one backup to a second device; validate it.
- Monthly: test a restore on a spare computer or demo installation.
- Enable BitLocker (device encryption) on the reception PC and use a Windows account with a password.
