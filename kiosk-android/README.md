# Muscle House Kiosk: tablet app

A full-screen Android app for the gym's reception tablet. It shows the Gym OS
kiosk (join, renew, enquiry) from the gym PC over the gym Wi-Fi. Nothing is
stored on the tablet apart from the PC address and the staff PIN.

- File: `release/MuscleHouseKiosk-v1.0.apk` (about 75 KB)
- Printable guide for the client: `release/MuscleHouseKiosk-Setup-Guide.pdf` (3 pages)
- Works on Android 7.0 or newer. A 10-inch tablet is best; phones also work.
- The gym PC must be on and running Gym OS. The tablet and PC must be on the **same Wi-Fi**.

## 1. Install

1. Copy the APK to the tablet (WhatsApp to yourself, Google Drive, USB cable or a pen drive).
2. Tap the file. If Android asks, allow "Install unknown apps" for the app you opened it from (Files, Chrome or WhatsApp).
3. Tap **Install**. If Play Protect warns, tap **More details → Install anyway**. This warning is normal for apps that are not on the Play Store.

## 2. First launch

1. On the gym PC, look at the Gym OS window. It shows a line like `On the tablet open: http://192.168.1.50:3000/kiosk`. That is the address. (Or run `ipconfig` and use the IPv4 address. See `docs/DEPLOYMENT.md`, section 3.)
2. On the tablet, open **Muscle House Kiosk** and type it into **Reception PC address**. You can leave out `http://`, `:3000` and `/kiosk`.
3. Tap **Test connection**. Wait for "Connected to …".
4. Choose a **staff PIN** (4 to 8 digits) and type it twice. Keep it with the owner.
5. Tap **Start the kiosk**.

Tip: give the gym PC a fixed IP address in the Wi-Fi router so the address never changes.

## 3. Staff settings (hidden)

Members can't leave the app. To open settings:

- Tap the **bottom-left corner 7 times quickly** (within 4 seconds), then enter the staff PIN.
- After 5 wrong PINs, the PIN screen locks for 60 seconds.

In settings you can:

- change the **Reception PC address** and test it
- turn on **Lock the tablet to this app** (screen pinning: the Home and Back buttons stop working)
- turn on **Open the kiosk when the tablet starts**, which makes the kiosk the tablet's home screen. Android then asks which home app to use: pick Muscle House Kiosk and tap **Always**.
- change the PIN (leave it blank to keep the current one), then tap **Save and return to the kiosk**
- **Close the app**, for maintenance

To undo the home screen setting, turn the option off in staff settings, or go to Android **Settings → Apps → Default apps → Home app**.

## 4. Lock the tablet properly (recommended)

1. On Android, go to **Settings → Security → App pinning** (also called "Pin windows" or "Screen pinning"). Turn it on.
2. Turn on **Ask for PIN before unpinning**.
3. In the kiosk's staff settings, turn on **Lock the tablet to this app**.
4. Turn on **Open the kiosk when the tablet starts**, so the kiosk comes back by itself after a power cut.
5. Keep the tablet on its charger. The screen stays on while the app is open.

## 5. Screens you might see

| Screen | Meaning | What to do |
|---|---|---|
| **Connecting…** | The app is reaching the PC. | Wait a few seconds. |
| **Connecting to the gym system** (with a red reason) | The PC is off, Gym OS is closed, or the tablet is on a different Wi-Fi. The app retries every few seconds and goes back to the kiosk by itself. | Check the PC and the Wi-Fi, or tap **Try now**. If the PC address changed, tap **Staff settings**, enter the PIN and update it. |
| "That address answered, but it is not the Gym OS system." | Something answered, but it isn't Gym OS. | Recheck the address on the PC window. |
| "The gym PC refused this tablet…" | The PC only accepts devices on the gym network. | Put the tablet on the gym Wi-Fi. |

## 6. Building the APK (developers)

Needs JDK 17, Gradle 8.9+ and Android SDK 35. Create `local.properties` with `sdk.dir=...` first.

```bash
gradle --no-daemon assembleRelease lintRelease
```

The release build is signed with the debug key so it can be side-loaded. Before any Play Store release, switch to a proper upload key (never commit keystores).
