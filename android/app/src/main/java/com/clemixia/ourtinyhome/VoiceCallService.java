package com.clemixia.ourtinyhome;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Binder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import java.util.function.Consumer;
import org.json.JSONException;
import org.json.JSONObject;

public final class VoiceCallService extends Service {
    static final String START = "com.clemixia.ourtinyhome.START_VOICE";
    static final String END = "com.clemixia.ourtinyhome.END_VOICE";
    static final String CALL_ID = "call-id";
    private static final String CHANNEL = "ongoing-calls";
    private static final int NOTIFICATION = 72;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final LocalBinder binder = new LocalBinder();
    private CallRequest request;
    private NativeVoiceCall voice;
    private AudioManager audioManager;
    private AudioFocusRequest focus;
    private PowerManager.WakeLock wakeLock;
    private Integer savedAudioMode;
    private JSONObject snapshot;
    private JSONObject pendingRequest;
    private Consumer<JSONObject> observer;
    private boolean viewVisible;
    private String notificationState;
    private boolean foregroundMicrophone;

    final class LocalBinder extends Binder {
        void observe(Consumer<JSONObject> listener) { observer = listener; }
        void setViewVisible(boolean visible) { viewVisible = visible; }
        JSONObject snapshot() { return snapshot; }
        boolean isCalling() { return request != null; }
        void prepare(JSONObject data) { pendingRequest = data; }

        void mic(String id, boolean enabled) {
            if (!matches(id)) return;
            boolean allowed = microphoneAllowed();
            if (enabled && allowed && !foregroundMicrophone) {
                try {
                    promote(true);
                } catch (RuntimeException denied) {
                    allowed = false;
                }
            }
            voice.setMicrophone(enabled, allowed);
        }

        void token(String id, String token) {
            if (matches(id)) voice.updateToken(token);
        }

        void end(String id, String reason) {
            cancelPending(id);
            if (matches(id)) endCall(reason, true);
        }

        void stop(String id) {
            cancelPending(id);
            if (matches(id)) releaseCall();
        }
    }

    @Override public void onCreate() {
        super.onCreate();
        NotificationManager notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "Ongoing calls", NotificationManager.IMPORTANCE_LOW));
    }

    @Override public IBinder onBind(Intent intent) { return binder; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;
        if (START.equals(intent.getAction())) {
            String id = intent.getStringExtra(CALL_ID);
            if (pendingRequest != null && pendingRequest.optString("id").equals(id)) {
                JSONObject data = pendingRequest;
                pendingRequest = null;
                startCall(data);
            } else if (request == null) stopSelf(startId);
        } else if (END.equals(intent.getAction()) && matches(intent.getStringExtra(CALL_ID))) {
            endCall("manual", true);
        } else if (request == null) {
            stopSelf(startId);
        }
        return START_NOT_STICKY;
    }

    private boolean matches(String id) { return request != null && request.id.equals(id) && voice != null; }

    private void cancelPending(String id) {
        if (pendingRequest != null && pendingRequest.optString("id").equals(id)) pendingRequest = null;
    }

    private void startCall(JSONObject data) {
        String id = data.optString("id");
        try {
            CallRequest config = new CallRequest(data);
            if (matches(config.id)) return;
            if (voice != null) {
                voice.hangup("manual");
                releaseMedia();
            }
            request = config;
            boolean allowed = microphoneAllowed();
            boolean useMic = config.mic && allowed;
            try {
                promote(useMic);
            } catch (SecurityException restricted) {
                if (!useMic) throw restricted;
                allowed = false;
                promote(false);
            }
            holdCpuForCall();
            boolean hasFocus = configureAudio();
            voice = new NativeVoiceCall(this, config, main, this::publish, () -> viewVisible);
            voice.setAudioFocus(hasFocus);
            voice.start(allowed);
        } catch (JSONException | RuntimeException failure) {
            if (request != null && !request.id.equals(id)) {
                publishToView(CallJson.object("id", id, "state", "closed"));
            } else {
                publish(CallJson.object("id", id, "state", "closed"));
                if (request != null) releaseCall();
                else stopSelf();
            }
        }
    }

    private boolean microphoneAllowed() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void promote(boolean microphone) {
        Notification notification = notification("connecting");
        if (Build.VERSION.SDK_INT >= 29) {
            int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
            if (microphone && Build.VERSION.SDK_INT >= 30) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            startForeground(NOTIFICATION, notification, type);
        } else {
            startForeground(NOTIFICATION, notification);
        }
        foregroundMicrophone = microphone;
    }

    @SuppressLint("WakelockTimeout")
    private void holdCpuForCall() {
        PowerManager power = getSystemService(PowerManager.class);
        wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "OurTinyHome:voice");
        wakeLock.setReferenceCounted(false);
        // The lock is held only for the lifetime of this foreground call.
        wakeLock.acquire();
    }

    private boolean configureAudio() {
        audioManager = getSystemService(AudioManager.class);
        savedAudioMode = audioManager.getMode();
        audioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setOnAudioFocusChangeListener(change -> {
                if (voice != null) voice.setAudioFocus(change == AudioManager.AUDIOFOCUS_GAIN);
            }, main).build();
        return audioManager.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    private Notification notification(String state) {
        Intent home = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open = PendingIntent.getActivity(this, 0, home, PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(this, VoiceCallService.class).setAction(END)
            .putExtra(CALL_ID, request == null ? "" : request.id);
        PendingIntent end = PendingIntent.getService(this, 1, stop,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String message = "connected".equals(state) ? "Voice call in progress" : "Connecting voice call…";
        Notification.Builder builder = new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_call)
            .setContentTitle("Our Tiny Home")
            .setContentText(message)
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_CALL)
            .addAction(new Notification.Action.Builder(null, "End call", end).build());
        if (Build.VERSION.SDK_INT >= 31) builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return builder.build();
    }

    private void publish(JSONObject event) {
        if (request != null && !request.id.equals(event.optString("id"))) return;
        snapshot = event;
        String status = event.optString("state");
        if ("closed".equals(status) && request != null) {
            releaseCall();
        } else if (!status.equals(notificationState) && request != null && canShowNotifications()) {
            notificationState = status;
            getSystemService(NotificationManager.class).notify(NOTIFICATION, notification(status));
        }
        publishToView(event);
    }

    private boolean canShowNotifications() {
        return Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    private void publishToView(JSONObject event) {
        if (observer != null) observer.accept(event);
    }

    private void endCall(String reason, boolean announce) {
        if (request == null) return;
        String id = request.id;
        if (voice != null) {
            if (announce) voice.hangup(reason);
            else voice.close();
        }
        publish(CallJson.object("id", id, "state", "closed", "ended",
            "out-of-range".equals(reason) ? reason : "manual"));
    }

    private void releaseCall() {
        releaseMedia();
        request = null;
        notificationState = null;
        foregroundMicrophone = false;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void releaseMedia() {
        if (voice != null) voice.close();
        voice = null;
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
        if (audioManager != null) {
            if (focus != null) audioManager.abandonAudioFocusRequest(focus);
            if (savedAudioMode != null && audioManager.getMode() == AudioManager.MODE_IN_COMMUNICATION) {
                audioManager.setMode(savedAudioMode);
            }
        }
        focus = null;
        audioManager = null;
        savedAudioMode = null;
    }

    @Override public void onDestroy() {
        releaseMedia();
        super.onDestroy();
    }
}
