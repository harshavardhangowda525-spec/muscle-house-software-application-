package com.infinitywebapps.musclehousekiosk;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;

/**
 * Muscle House kiosk for the gym tablet.
 *
 * Two WebViews:
 *  - kiosk: the gym's own kiosk page served by the reception PC on the local network. It has NO
 *    JavaScript bridge, and may only show /kiosk on that one address.
 *  - panel: the bundled setup / "connecting" / staff-settings screens (assets/panel.html). Only this
 *    one gets the bridge, and it can never navigate anywhere else.
 *
 * Staff reach the settings by tapping the bottom-left corner 7 times quickly, then entering the PIN.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "kiosk";
    private static final long HEARTBEAT_MS = 30_000;
    private static final long RETRY_MS = 5_000;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private WebView kiosk;
    private WebView panel;
    private boolean showingKiosk = false;
    private int heartbeatFailures = 0;
    private String lastProblem = "";

    // Hidden staff gesture (bottom-left corner) and PIN attempt limiting.
    private int cornerTaps = 0;
    private long firstCornerTap = 0;
    private int wrongPins = 0;
    private long pinLockedUntil = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0A0B0C"));
        kiosk = makeKioskWebView();
        panel = makePanelWebView();
        root.addView(kiosk, new FrameLayout.LayoutParams(-1, -1));
        root.addView(panel, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        hideSystemBars();
        fitAboveKeyboard(root);

        if (address().isEmpty()) showPanel("setup");
        else connect();
    }

    /**
     * Full-screen apps are not resized by Android when the on-screen keyboard opens, so the lower form
     * fields (emergency contact) would sit behind it. Shrink both views to the area above the keyboard;
     * the kiosk page then scrolls the field being typed into view, as Chrome does.
     */
    private void fitAboveKeyboard(final FrameLayout root) {
        root.getViewTreeObserver().addOnGlobalLayoutListener(() -> {
            Rect r = new Rect();
            root.getWindowVisibleDisplayFrame(r);
            int full = root.getRootView().getHeight();
            int visible = r.bottom;
            int target = (full - visible > full / 6) ? visible : FrameLayout.LayoutParams.MATCH_PARENT;
            for (View v : new View[] { kiosk, panel }) {
                FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) v.getLayoutParams();
                if (lp.height != target) { lp.height = target; v.setLayoutParams(lp); }
            }
        });
    }

    // ---------------------------------------------------------------- kiosk view

    @SuppressLint("SetJavaScriptEnabled")
    private WebView makeKioskWebView() {
        WebView w = new WebView(this);
        w.setBackgroundColor(Color.parseColor("#0A0B0C"));
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setTextZoom(100);
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.setLongClickable(false);
        w.setOnLongClickListener(v -> true);
        w.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !isKioskPage(req.getUrl());
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) connectionLost("The tablet could not reach the gym PC (" + err.getDescription() + ").");
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
                if (!req.isForMainFrame()) return;
                int code = res.getStatusCode();
                if (code == 403) connectionLost("The gym PC refused this tablet (403). Check ALLOWED_NETWORKS in the PC's .env file.");
                else connectionLost("The gym PC answered with an error (" + code + ").");
            }
        });
        return w;
    }

    /** Only the kiosk page on the configured gym PC may be shown. */
    private boolean isKioskPage(Uri u) {
        Uri base = Uri.parse(address());
        if (u == null || base.getHost() == null) return false;
        return base.getScheme().equals(u.getScheme()) && base.getHost().equalsIgnoreCase(u.getHost())
            && base.getPort() == u.getPort() && u.getPath() != null && u.getPath().startsWith("/kiosk");
    }

    private void connect() {
        showPanel("connecting");
        checkServer(address(), (ok, message) -> {
            if (ok) openKiosk();
            else connectionLost(message);
        });
    }

    private void openKiosk() {
        heartbeatFailures = 0;
        kiosk.loadUrl(address() + "/kiosk");
        kiosk.setVisibility(View.VISIBLE);
        panel.setVisibility(View.GONE);
        showingKiosk = true;
        applyLockTask();
        ui.removeCallbacks(heartbeat);
        ui.removeCallbacks(retry);
        ui.postDelayed(heartbeat, HEARTBEAT_MS);
    }

    private void connectionLost(String why) {
        lastProblem = why;
        showingKiosk = false;
        ui.removeCallbacks(heartbeat);
        showPanel("offline");
        ui.removeCallbacks(retry);
        ui.postDelayed(retry, RETRY_MS);
    }

    /** While offline: try again every few seconds and go straight back to the kiosk when the PC answers. */
    private final Runnable retry = new Runnable() {
        @Override public void run() {
            if (showingKiosk || !"offline".equals(panelMode)) return;
            checkServer(address(), (ok, message) -> {
                if (!"offline".equals(panelMode)) return;
                if (ok) openKiosk();
                else { lastProblem = message; pushState(); ui.postDelayed(retry, RETRY_MS); }
            });
        }
    };

    /** While the kiosk shows: notice when the PC goes away (switched off, Wi-Fi drop). */
    private final Runnable heartbeat = new Runnable() {
        @Override public void run() {
            if (!showingKiosk) return;
            checkServer(address(), (ok, message) -> {
                if (!showingKiosk) return;
                if (ok) { heartbeatFailures = 0; ui.postDelayed(heartbeat, HEARTBEAT_MS); }
                else if (++heartbeatFailures >= 2) connectionLost(message);
                else ui.postDelayed(heartbeat, 10_000);
            });
        }
    };

    // ---------------------------------------------------------------- panel (setup / offline / settings)

    private String panelMode = "";

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private WebView makePanelWebView() {
        WebView w = new WebView(this);
        w.setBackgroundColor(Color.parseColor("#0A0B0C"));
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.addJavascriptInterface(new Bridge(), "Kiosk");
        w.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) { return true; }
            @Override
            public void onPageFinished(WebView view, String url) { pushState(); }
        });
        w.loadUrl("file:///android_asset/panel.html");
        return w;
    }

    private void showPanel(String mode) {
        panelMode = mode;
        showingKiosk = false;
        ui.removeCallbacks(heartbeat);
        panel.setVisibility(View.VISIBLE);
        kiosk.setVisibility(View.GONE);
        pushState();
    }

    private void pushState() {
        try {
            JSONObject st = new JSONObject();
            st.put("mode", panelMode);
            st.put("address", address());
            st.put("hasPin", !prefs.getString("pinHash", "").isEmpty());
            st.put("lock", prefs.getBoolean("lock", false));
            st.put("home", prefs.getBoolean("home", false));
            st.put("problem", lastProblem);
            st.put("version", "1.0");
            panel.evaluateJavascript("window.render && window.render(" + st + ")", null);
        } catch (Exception ignored) { }
    }

    private void callJs(String fn, JSONObject arg) {
        ui.post(() -> panel.evaluateJavascript("window." + fn + " && window." + fn + "(" + arg + ")", null));
    }

    /** Methods callable from assets/panel.html only. */
    private class Bridge {
        @JavascriptInterface
        public void test(String raw) {
            String addr = normalise(raw);
            if (addr == null) { callJs("onTest", result(false, "Enter the PC address, for example 192.168.1.50")); return; }
            checkServer(addr, (ok, message) -> callJs("onTest", result(ok, ok ? "Connected to " + addr : message)));
        }

        @JavascriptInterface
        public void finishSetup(String raw, String pin) {
            String addr = normalise(raw);
            if (addr == null || !validPin(pin)) return;
            prefs.edit().putString("address", addr).apply();
            setPin(pin);
            ui.post(MainActivity.this::connect);
        }

        @JavascriptInterface
        public boolean unlock(String pin) {
            if (!"pin".equals(panelMode)) return false;
            long now = SystemClock.elapsedRealtime();
            if (now < pinLockedUntil) return false;
            if (checkPin(pin)) { wrongPins = 0; ui.post(() -> showPanel("settings")); return true; }
            if (++wrongPins >= 5) { wrongPins = 0; pinLockedUntil = now + 60_000; }
            return false;
        }

        @JavascriptInterface
        public boolean pinLocked() { return SystemClock.elapsedRealtime() < pinLockedUntil; }

        /** From the "connecting" screen: staff can open the PIN prompt (e.g. to fix a wrong address). */
        @JavascriptInterface
        public void askPin() {
            if (!"offline".equals(panelMode) && !"connecting".equals(panelMode)) return;
            ui.post(() -> { ui.removeCallbacks(retry); showPanel("pin"); });
        }

        @JavascriptInterface
        public void saveSettings(String raw, boolean lock, boolean home, String newPin) {
            if (!"settings".equals(panelMode)) return;
            String addr = normalise(raw);
            if (addr == null) return;
            SharedPreferences.Editor e = prefs.edit().putString("address", addr).putBoolean("lock", lock).putBoolean("home", home);
            e.apply();
            if (newPin != null && !newPin.isEmpty() && validPin(newPin)) setPin(newPin);
            ui.post(() -> { setHomeScreen(home); if (!lock) stopLock(); connect(); });
        }

        @JavascriptInterface
        public void backToKiosk() {
            if (!"settings".equals(panelMode) && !"pin".equals(panelMode)) return;
            ui.post(() -> { if (address().isEmpty()) showPanel("setup"); else connect(); });
        }

        @JavascriptInterface
        public void retryNow() { ui.post(() -> { ui.removeCallbacks(retry); retry.run(); }); }

        @JavascriptInterface
        public void exitApp() {
            if (!"settings".equals(panelMode)) return;
            ui.post(() -> { stopLock(); finishAndRemoveTask(); });
        }
    }

    private static JSONObject result(boolean ok, String message) {
        JSONObject o = new JSONObject();
        try { o.put("ok", ok); o.put("message", message); } catch (Exception ignored) { }
        return o;
    }

    // ---------------------------------------------------------------- hidden staff gesture

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (ev.getActionMasked() == MotionEvent.ACTION_DOWN && showingKiosk) {
            float zone = 90 * getResources().getDisplayMetrics().density;
            View root = getWindow().getDecorView();
            boolean inCorner = ev.getX() < zone && ev.getY() > root.getHeight() - zone;
            long now = SystemClock.elapsedRealtime();
            if (!inCorner || now - firstCornerTap > 4000) { cornerTaps = 0; firstCornerTap = now; }
            if (inCorner && ++cornerTaps >= 7) {
                cornerTaps = 0;
                showPanel("pin");
            }
        }
        return super.dispatchTouchEvent(ev);
    }

    // ---------------------------------------------------------------- server check

    interface Result { void done(boolean ok, String message); }

    /** GET {address}/api/kiosk/config off the UI thread; ok when it is the Gym OS kiosk API. */
    private void checkServer(String addr, Result cb) {
        new Thread(() -> {
            boolean ok = false;
            String message;
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(addr + "/api/kiosk/config").openConnection();
                c.setConnectTimeout(4000);
                c.setReadTimeout(6000);
                c.setRequestProperty("Accept", "application/json");
                int code = c.getResponseCode();
                if (code == 403) message = "The gym PC refused this tablet. Make sure the tablet is on the gym Wi-Fi.";
                else if (code != 200) message = "The gym PC answered with an error (" + code + "). Is Gym OS running?";
                else {
                    String body = read(c.getInputStream());
                    JSONObject j = new JSONObject(body);
                    ok = j.optBoolean("ok", false);
                    message = ok ? "Connected" : "That address answered, but it is not the Gym OS system.";
                }
            } catch (java.net.SocketTimeoutException e) {
                message = "No answer from " + addr + ". Check the PC is switched on and Gym OS is running.";
            } catch (java.net.ConnectException e) {
                message = "Could not connect to " + addr + ". Check the address and that Gym OS is running on the PC.";
            } catch (java.net.UnknownHostException e) {
                message = "The tablet does not recognise that address. Use the PC's number address, e.g. 192.168.1.50.";
            } catch (org.json.JSONException e) {
                message = "That address answered, but it is not the Gym OS system.";
            } catch (Exception e) {
                message = "Could not reach the gym PC (" + e.getClass().getSimpleName() + ").";
            } finally {
                if (c != null) c.disconnect();
            }
            final boolean fOk = ok;
            final String fMsg = message;
            ui.post(() -> cb.done(fOk, fMsg));
        }).start();
    }

    private static String read(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n, total = 0;
        while ((n = in.read(buf)) > 0 && total < 512 * 1024) { out.write(buf, 0, n); total += n; }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    /** "192.168.1.50" → "http://192.168.1.50:3000"; keeps an explicit scheme/port; rejects paths and junk. */
    static String normalise(String raw) {
        if (raw == null) return null;
        String s = raw.trim().replaceAll("/+$", "");
        if (s.isEmpty() || s.length() > 120) return null;
        if (!s.matches("(?i)^https?://.*")) s = "http://" + s;
        java.net.URI u;
        try { u = new java.net.URI(s); } catch (Exception e) { return null; }
        String host = u.getHost();
        if (host == null || !host.matches("[A-Za-z0-9.-]+") || u.getUserInfo() != null || u.getQuery() != null || u.getFragment() != null) return null;
        String path = u.getPath();
        if (path != null && !path.isEmpty() && !path.equals("/") && !path.startsWith("/kiosk")) return null;
        int port = u.getPort();
        if (port == -1 && "http".equalsIgnoreCase(u.getScheme())) port = 3000;
        if (port != -1 && (port < 1 || port > 65535)) return null;
        return u.getScheme().toLowerCase(java.util.Locale.ROOT) + "://" + host.toLowerCase(java.util.Locale.ROOT) + (port == -1 ? "" : ":" + port);
    }

    private String address() { return prefs.getString("address", ""); }

    // ---------------------------------------------------------------- PIN

    private static boolean validPin(String pin) { return pin != null && pin.matches("\\d{4,8}"); }

    private void setPin(String pin) {
        byte[] salt = new byte[16];
        new SecureRandom().nextBytes(salt);
        String saltHex = hex(salt);
        prefs.edit().putString("pinSalt", saltHex).putString("pinHash", hash(saltHex, pin)).apply();
    }

    private boolean checkPin(String pin) {
        String saltHex = prefs.getString("pinSalt", "");
        String want = prefs.getString("pinHash", "");
        if (want.isEmpty() || !validPin(pin)) return false;
        return MessageDigest.isEqual(want.getBytes(StandardCharsets.UTF_8), hash(saltHex, pin).getBytes(StandardCharsets.UTF_8));
    }

    private static String hash(String saltHex, String pin) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] h = (saltHex + ":" + pin).getBytes(StandardCharsets.UTF_8);
            for (int i = 0; i < 20000; i++) { md.reset(); h = md.digest(h); }
            return hex(h);
        } catch (Exception e) { throw new RuntimeException(e); }
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    // ---------------------------------------------------------------- tablet lock-down

    /** Screen pinning: Android asks once to confirm; unpinning then needs the tablet's own PIN if set. */
    private void applyLockTask() {
        if (!prefs.getBoolean("lock", false)) return;
        try {
            ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
            if (am.getLockTaskModeState() == ActivityManager.LOCK_TASK_MODE_NONE) startLockTask();
        } catch (Exception ignored) { }
    }

    private void stopLock() {
        try {
            ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
            if (am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE) stopLockTask();
        } catch (Exception ignored) { }
    }

    private void setHomeScreen(boolean on) {
        getPackageManager().setComponentEnabledSetting(new ComponentName(this, getPackageName() + ".HomeScreen"),
            on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP);
    }

    // ---------------------------------------------------------------- lifecycle

    @Override
    protected void onResume() {
        super.onResume();
        hideSystemBars();
        if (showingKiosk) {
            applyLockTask();
            ui.removeCallbacks(heartbeat);
            ui.post(heartbeat);
        }
    }

    @Override
    protected void onPause() {
        ui.removeCallbacks(heartbeat);
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    /** Back never leaves the kiosk. In the staff screens it returns to the kiosk. */
    @Override
    public void onBackPressed() {
        if ("settings".equals(panelMode) || "pin".equals(panelMode)) {
            if (!address().isEmpty()) connect();
        }
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        if (kiosk != null) kiosk.destroy();
        if (panel != null) panel.destroy();
        super.onDestroy();
    }
}
