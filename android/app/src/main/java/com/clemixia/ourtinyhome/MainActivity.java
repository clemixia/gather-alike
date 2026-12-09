package com.clemixia.ourtinyhome;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String BRIDGE = "tinyHomeAndroid";
    private static final String CALL_EVENT = "tiny-home-native-call";
    private static final String LOGIN_EVENT = "tiny-home-native-login";
    private static final String VERSION_EVENT = "tiny-home-android-version";
    private static final int PERMISSIONS = 1;

    private final Uri home = Uri.parse(BuildConfig.HOME_URL);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<PermissionAction> permissions = new ArrayDeque<>();
    private final ArrayDeque<Runnable> whenVisible = new ArrayDeque<>();
    private FrameLayout content;
    private WebView webView;
    private VoiceCallService.LocalBinder voice;
    private JavaScriptReplyProxy page;
    private PermissionAction activePermission;
    private String startingCall;
    private boolean resumed;
    private boolean bound;
    private boolean loginPending;
    private boolean loginLeftApp;
    private boolean rendererLost;

    private final ServiceConnection connection = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName name, IBinder service) {
            voice = (VoiceCallService.LocalBinder) service;
            voice.observe(MainActivity.this::onCallEvent);
            voice.setViewVisible(resumed);
            syncCall();
        }

        @Override public void onServiceDisconnected(ComponentName name) { voice = null; }
    };

    private static final class PermissionAction {
        final String[] permissions;
        final Runnable complete;

        PermissionAction(List<String> permissions, Runnable complete) {
            this.permissions = permissions.toArray(new String[0]);
            this.complete = complete;
        }
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        content = new FrameLayout(this);
        content.setBackgroundColor(0xfffff8f9);
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
            Insets edges = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets keyboard = insets.getInsets(WindowInsetsCompat.Type.ime());
            view.setPadding(edges.left, edges.top, edges.right, Math.max(edges.bottom, keyboard.bottom));
            return insets;
        });
        setContentView(content);
        bound = bindService(new Intent(this, VoiceCallService.class), connection, Context.BIND_AUTO_CREATE);
        openHome();
    }

    @SuppressWarnings("SetJavaScriptEnabled")
    private void openHome() {
        page = null;
        rendererLost = false;
        content.removeAllViews();
        webView = new WebView(this);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(false);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri url = request.getUrl();
                if (trusted(url)) return false;
                if (request.hasGesture() && ("https".equals(url.getScheme()) || "mailto".equals(url.getScheme()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url)); }
                    catch (ActivityNotFoundException ignored) {}
                }
                return true;
            }

            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                page = null;
                endForNavigation();
            }

            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (webView != view) return true;
                page = null;
                content.removeView(view);
                view.destroy();
                webView = null;
                rendererLost = true;
                if (resumed) handleRendererLoss();
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!trusted(request.getOrigin())) {
                    request.deny();
                    return;
                }
                List<String> required = new ArrayList<>();
                for (String resource : request.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) required.add(Manifest.permission.RECORD_AUDIO);
                    else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) required.add(Manifest.permission.CAMERA);
                    else {
                        request.deny();
                        return;
                    }
                }
                WebView requestingView = webView;
                requestPermissionsWhenVisible(required, () -> {
                    String url = webView == null ? null : webView.getUrl();
                    if (webView != requestingView || url == null || !trusted(Uri.parse(url))
                        || required.stream().anyMatch(permission -> !granted(permission))) request.deny();
                    else request.grant(request.getResources());
                });
            }
        });
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            String origin = home.getScheme() + "://" + home.getAuthority();
            WebViewCompat.addWebMessageListener(webView, BRIDGE, Collections.singleton(origin),
                (view, message, source, mainFrame, reply) -> {
                    if (view != webView || !mainFrame || !trusted(source)) return;
                    JSONObject data = CallJson.read(message.getData());
                    if (data == null) return;
                    page = reply;
                    receive(data);
                });
        }
        content.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        webView.loadUrl(home.toString());
    }

    private boolean trusted(Uri url) {
        return url != null && "https".equals(url.getScheme()) && home.getHost().equalsIgnoreCase(url.getHost())
            && (url.getPort() == -1 ? 443 : url.getPort()) == (home.getPort() == -1 ? 443 : home.getPort());
    }

    private void receive(JSONObject message) {
        String id = message.optString("id");
        switch (message.optString("action")) {
            case "androidVersion":
                send(VERSION_EVENT, CallJson.object("versionCode", BuildConfig.VERSION_CODE));
                break;
            case "start":
                startVoice(message);
                break;
            case "sync":
                syncCall();
                break;
            case "mic":
                if (voice == null) return;
                if (message.optBoolean("enabled")) {
                    requestPermissionsWhenVisible(Collections.singletonList(Manifest.permission.RECORD_AUDIO), () -> {
                        if (voice != null) voice.mic(id, true);
                    });
                } else voice.mic(id, false);
                break;
            case "token":
                if (voice != null) voice.token(id, message.optString("accessToken"));
                break;
            case "hangup":
                cancelStart(id);
                if (voice != null) voice.end(id, message.optString("endReason"));
                break;
            case "stop":
                cancelStart(id);
                if (voice != null) voice.stop(id);
                break;
            case "login":
                openLogin(message.optString("url"));
                break;
            default:
                break;
        }
    }

    private void startVoice(JSONObject data) {
        String id = data.optString("id");
        if (!resumed || voice == null || id.isEmpty()) {
            send(CALL_EVENT, CallJson.object("id", id, "state", "closed"));
            return;
        }
        startingCall = id;
        List<String> required = new ArrayList<>();
        if (data.optBoolean("mic")) required.add(Manifest.permission.RECORD_AUDIO);
        if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS)
            && !getPreferences(MODE_PRIVATE).getBoolean("asked-for-call-notifications", false)) {
            required.add(Manifest.permission.POST_NOTIFICATIONS);
            getPreferences(MODE_PRIVATE).edit().putBoolean("asked-for-call-notifications", true).apply();
        }

        requestPermissionsWhenVisible(required, () -> {
            if (!id.equals(startingCall) || voice == null) return;
            startingCall = null;
            voice.prepare(data);
            Intent start = new Intent(this, VoiceCallService.class).setAction(VoiceCallService.START)
                .putExtra(VoiceCallService.CALL_ID, id);
            try {
                ContextCompat.startForegroundService(this, start);
            } catch (RuntimeException restricted) {
                voice.stop(id);
                send(CALL_EVENT, CallJson.object("id", id, "state", "closed"));
            }
        });
    }

    private void cancelStart(String id) {
        if (id.equals(startingCall)) startingCall = null;
    }

    private void endForNavigation() {
        startingCall = null;
        if (voice == null) return;
        JSONObject state = voice.snapshot();
        if (state != null) voice.end(state.optString("id"), "manual");
    }

    private void syncCall() {
        if (voice != null && voice.snapshot() != null) onCallEvent(voice.snapshot());
    }

    private void onCallEvent(JSONObject event) {
        if (rendererLost && "closed".equals(event.optString("state"))) {
            if (resumed) openHome();
        } else send(CALL_EVENT, event);
    }

    private void send(String event, JSONObject detail) {
        if (page != null) page.postMessage(CallJson.object("event", event, "detail", detail).toString());
    }

    private void requestPermissionsWhenVisible(List<String> required, Runnable complete) {
        permissions.add(new PermissionAction(required, complete));
        nextPermission();
    }

    private void nextPermission() {
        if (!resumed || activePermission != null || permissions.isEmpty()) return;
        PermissionAction action = permissions.remove();
        String[] missing = java.util.Arrays.stream(action.permissions).filter(permission -> !granted(permission)).toArray(String[]::new);
        if (missing.length == 0) {
            action.complete.run();
            nextPermission();
        } else {
            activePermission = action;
            requestPermissions(missing, PERMISSIONS);
        }
    }

    private boolean granted(String permission) { return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED; }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] grants) {
        super.onRequestPermissionsResult(code, names, grants);
        if (code != PERMISSIONS || activePermission == null) return;
        whenVisible.add(activePermission.complete);
        activePermission = null;
        completeVisibleActions();
    }

    private void completeVisibleActions() {
        if (!resumed) return;
        while (!whenVisible.isEmpty()) whenVisible.remove().run();
        nextPermission();
    }

    private void openLogin(String value) {
        Uri url = Uri.parse(value);
        if (!"https".equals(url.getScheme()) || url.getHost() == null ||
            !"/auth/v1/authorize".equals(url.getPath()) || !"google".equals(url.getQueryParameter("provider")) ||
            !"ourtinyhome://auth/callback".equals(url.getQueryParameter("redirect_to"))) {
            send(LOGIN_EVENT, CallJson.object("error", "Google sign-in is unavailable."));
            return;
        }
        if (loginPending) return;
        loginPending = true;
        loginLeftApp = false;
        try {
            new CustomTabsIntent.Builder().build().launchUrl(this, url);
        } catch (ActivityNotFoundException ignored) {
            finishLogin(null);
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri callback = intent.getData();
        if (loginPending && Intent.ACTION_VIEW.equals(intent.getAction()) && callback != null &&
            "ourtinyhome".equals(callback.getScheme()) && "auth".equals(callback.getHost()) &&
            "/callback".equals(callback.getPath())) finishLogin(callback.getQueryParameter("code"));
    }

    private void finishLogin(String code) {
        loginPending = false;
        loginLeftApp = false;
        send(LOGIN_EVENT, code == null ? CallJson.object("error", "Google sign-in did not finish.")
            : CallJson.object("code", code));
    }

    private void handleRendererLoss() {
        if (voice == null || !voice.isCalling()) {
            openHome();
            return;
        }
        if (content.getChildCount() > 0) return;
        TextView recovery = new TextView(this);
        recovery.setText("Your voice call is still active.");
        recovery.setGravity(android.view.Gravity.CENTER);
        content.addView(recovery, new FrameLayout.LayoutParams(-1, -1));
        new AlertDialog.Builder(this).setTitle("Call in progress")
            .setMessage("The home view stopped while your call was open.")
            .setPositiveButton("End call and reopen home", (dialog, button) -> {
                endForNavigation();
                if (rendererLost) openHome();
            }).show();
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (voice != null) voice.setViewVisible(true);
        if (rendererLost) handleRendererLoss();
        else syncCall();
        completeVisibleActions();
        if (loginPending && loginLeftApp) {
            main.postDelayed(() -> {
                if (resumed && loginPending && loginLeftApp) finishLogin(null);
            }, 700);
        }
    }

    @Override protected void onPause() {
        resumed = false;
        if (loginPending) loginLeftApp = true;
        if (voice != null) voice.setViewVisible(false);
        super.onPause();
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (voice != null) {
            if (isFinishing()) endForNavigation();
            voice.observe(null);
            voice.setViewVisible(false);
        }
        if (bound) unbindService(connection);
        page = null;
        if (webView != null) {
            content.removeView(webView);
            webView.destroy();
        }
        main.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
