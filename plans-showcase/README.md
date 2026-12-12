# Muscle House · Membership Plans (display app)

A standalone, display-only app for the gym's tablet. It shows **only the membership plans**
(New Year Fitness Offer) with subtle animation, runs full-screen, keeps the screen on, and works
with **no internet** (everything is bundled inside the app).

| Path | What |
|---|---|
| `release/MuscleHousePlans-v1.1.apk` | Ready-to-install Android app |
| `www/index.html` | The plans page (edit `PLANS`, `FEATURES`, `TICKER` at the bottom) |
| `android/` | Android wrapper (WebView, full-screen, keep-screen-on, Back disabled) |

## Install on the Android tablet
1. Copy `MuscleHousePlans-v1.1.apk` to the tablet (download link, WhatsApp, USB or Google Drive) and tap it.
2. If Android asks, allow **Install unknown apps** for the app you opened it from (Chrome, Files, WhatsApp).
3. Open **Muscle House Plans**. It fills the screen and stays on.
4. Optional, to keep it on screen: Settings → Security → **App pinning** (or Pin windows), then pin the app.
   Turn on charging and set screen timeout as long as possible.

## Update prices
Edit the `PLANS` list in `www/index.html`, then rebuild:
```
cd android
gradle assembleRelease   # needs JDK 17+ and the Android SDK (local.properties: sdk.dir=...)
```
The APK is written to `android/app/build/outputs/apk/release/app-release.apk`.
Increase `versionCode` in `android/app/build.gradle` for each new version.

Note: v1.1 (new strike-out prices) installs over v1.0 without uninstalling. It is signed with a development key. A later version signed with a different key
must be installed after uninstalling the old one.

## iPad / any browser
Open the hosted page and use **Add to Home Screen**; it also works offline after the first visit.
