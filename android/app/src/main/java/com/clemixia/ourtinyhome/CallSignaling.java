package com.clemixia.ourtinyhome;

import android.os.Handler;
import android.os.SystemClock;
import java.util.function.Consumer;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import org.json.JSONArray;
import org.json.JSONObject;

final class CallSignaling {
    private static final OkHttpClient CLIENT = new OkHttpClient();

    private final CallRequest call;
    private final Handler main;
    private final Runnable onJoin;
    private final Consumer<JSONObject> onSignal;
    private final Runnable reconnect = this::connect;
    private final Runnable heartbeat = this::heartbeat;
    private WebSocket socket;
    private String token;
    private String joinRef;
    private long reference;
    private long lastPacket;
    private boolean joined;
    private boolean closed;

    CallSignaling(CallRequest call, Handler main, Runnable onJoin, Consumer<JSONObject> onSignal) {
        this.call = call;
        this.main = main;
        this.onJoin = onJoin;
        this.onSignal = onSignal;
        token = call.accessToken;
    }

    void connect() {
        if (closed || socket != null) return;
        lastPacket = SystemClock.elapsedRealtime();
        socket = CLIENT.newWebSocket(new Request.Builder().url(call.signalingUrl).build(), new WebSocketListener() {
            @Override public void onOpen(WebSocket webSocket, Response response) {
                main.post(() -> {
                    if (socket != webSocket) return;
                    joinRef = String.valueOf(reference + 1);
                    send(call.topic, "phx_join", CallJson.object("access_token", token, "config", CallJson.object(
                        "broadcast", CallJson.object("ack", false, "self", false),
                        "presence", CallJson.object("enabled", false), "postgres_changes", new JSONArray(), "private", false)));
                });
            }

            @Override public void onMessage(WebSocket webSocket, String text) {
                main.post(() -> {
                    if (socket == webSocket) receive(CallJson.read(text));
                });
            }

            @Override public void onClosed(WebSocket webSocket, int code, String reason) {
                main.post(() -> reconnect(webSocket));
            }

            @Override public void onClosing(WebSocket webSocket, int code, String reason) {
                webSocket.close(1000, null);
                main.post(() -> reconnect(webSocket));
            }

            @Override public void onFailure(WebSocket webSocket, Throwable throwable, Response response) {
                main.post(() -> reconnect(webSocket));
            }
        });
        main.postDelayed(heartbeat, 20_000);
    }

    void updateToken(String value) {
        if (value.isEmpty()) return;
        token = value;
        if (joined) send(call.topic, "access_token", CallJson.object("access_token", value));
    }

    void broadcast(JSONObject message) {
        if (!joined) return;
        JSONObject wire = CallJson.object("from", call.userId, "callId", call.id, "replyTo", call.remoteId);
        message.keys().forEachRemaining(key -> {
            try { wire.put(key, message.opt(key)); }
            catch (org.json.JSONException exception) { throw new IllegalArgumentException(exception); }
        });
        send(call.topic, "broadcast", CallJson.object("type", "broadcast", "event", "signal", "payload", wire));
    }

    void close() {
        closed = true;
        joined = false;
        main.removeCallbacks(reconnect);
        main.removeCallbacks(heartbeat);
        if (socket != null) socket.close(1000, null);
        socket = null;
    }

    private void heartbeat() {
        if (socket == null) return;
        long silence = SystemClock.elapsedRealtime() - lastPacket;
        if ((!joined && silence >= 20_000) || silence >= 45_000) {
            reconnect(socket);
        } else {
            send("phoenix", "heartbeat", new JSONObject());
            main.postDelayed(heartbeat, 20_000);
        }
    }

    private void receive(JSONObject frame) {
        if (frame == null) return;
        lastPacket = SystemClock.elapsedRealtime();
        if (!call.topic.equals(frame.optString("topic"))) return;
        JSONObject payload = frame.optJSONObject("payload");
        if (payload == null) return;
        switch (frame.optString("event")) {
            case "phx_reply":
                if (frame.optString("ref").equals(joinRef)) {
                    joined = "ok".equals(payload.optString("status"));
                    if (joined) onJoin.run();
                    else reconnect(socket);
                }
                break;
            case "phx_error":
            case "phx_close":
                reconnect(socket);
                break;
            case "broadcast":
                JSONObject signal = payload.optJSONObject("payload");
                if ("signal".equals(payload.optString("event")) && signal != null
                    && call.partnerId.equals(signal.optString("from"))
                    && call.remoteId.equals(signal.optString("callId"))
                    && call.id.equals(signal.optString("replyTo"))) onSignal.accept(signal);
                break;
            default:
                break;
        }
    }

    private void send(String topic, String event, JSONObject payload) {
        WebSocket connection = socket;
        if (connection == null) return;
        String frame = CallJson.object("topic", topic, "event", event, "payload", payload,
            "ref", String.valueOf(++reference), "join_ref", joinRef).toString();
        if (!connection.send(frame)) reconnect(connection);
    }

    private void reconnect(WebSocket failed) {
        if (closed || failed == null || failed != socket) return;
        socket = null;
        joined = false;
        failed.cancel();
        main.removeCallbacks(heartbeat);
        main.removeCallbacks(reconnect);
        main.postDelayed(reconnect, 3_000);
    }
}
