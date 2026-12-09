package com.clemixia.ourtinyhome;

import android.content.Context;
import android.os.Handler;
import android.os.SystemClock;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import org.json.JSONObject;
import org.webrtc.AudioSource;
import org.webrtc.AudioTrack;
import org.webrtc.DataChannel;
import org.webrtc.IceCandidate;
import org.webrtc.MediaConstraints;
import org.webrtc.MediaStream;
import org.webrtc.PeerConnection;
import org.webrtc.PeerConnectionFactory;
import org.webrtc.RtpSender;
import org.webrtc.SdpObserver;
import org.webrtc.SessionDescription;
import org.webrtc.audio.JavaAudioDeviceModule;

final class NativeVoiceCall implements PeerConnection.Observer, DataChannel.Observer {
    private static PeerConnectionFactory factory;

    private final CallRequest call;
    private final Handler main;
    private final CallSignaling signaling;
    private final PeerConnection peer;
    private final AudioSource audioSource;
    private final AudioTrack audio;
    private final RtpSender sender;
    private final Consumer<JSONObject> publish;
    private final BooleanSupplier showLevels;
    private final Runnable retry = this::retry;
    private final Runnable levels = this::sampleLevels;
    private final List<IceCandidate> pendingCandidates = new ArrayList<>();
    private final ArrayDeque<JSONObject> pendingDescriptions = new ArrayDeque<>();

    private PeerConnection.PeerConnectionState state = PeerConnection.PeerConnectionState.NEW;
    private long disconnectedAt = SystemClock.elapsedRealtime();
    private DataChannel control;
    private String negotiationId;
    private boolean negotiating;
    private boolean hasConnected;
    private boolean closed;
    private boolean micEnabled;
    private boolean audioFocus = true;
    private boolean speaking;
    private boolean partnerSpeaking;
    private String notice;

    NativeVoiceCall(Context context, CallRequest call, Handler main, Consumer<JSONObject> publish,
                    BooleanSupplier showLevels) {
        this.call = call;
        this.main = main;
        this.publish = publish;
        this.showLevels = showLevels;
        signaling = new CallSignaling(call, main, this::recover, this::receive);
        PeerConnectionFactory engine = engine(context);
        PeerConnection.RTCConfiguration config = new PeerConnection.RTCConfiguration(call.iceServers);
        config.sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN;
        config.continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY;
        peer = engine.createPeerConnection(config, this);
        if (peer == null) throw new IllegalStateException("Could not create the voice connection");
        audioSource = engine.createAudioSource(new MediaConstraints());
        audio = engine.createAudioTrack("native-mic", audioSource);
        audio.setEnabled(false);
        sender = peer.addTrack(audio, Collections.singletonList(call.id));
        sender.setTrack(null, false);
        peer.setAudioRecording(false);
        if (!call.polite) attachControl(peer.createDataChannel("call", new DataChannel.Init()));
    }

    private static synchronized PeerConnectionFactory engine(Context context) {
        if (factory == null) {
            Context app = context.getApplicationContext();
            PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(app).createInitializationOptions());
            JavaAudioDeviceModule device = JavaAudioDeviceModule.builder(app).createAudioDeviceModule();
            factory = PeerConnectionFactory.builder().setAudioDeviceModule(device).createPeerConnectionFactory();
            device.release();
        }
        return factory;
    }

    void start(boolean allowed) {
        setMicrophone(call.mic, allowed);
        signaling.connect();
        main.postDelayed(retry, 6_000);
        main.postDelayed(levels, 250);
    }

    void setMicrophone(boolean requested, boolean allowed) {
        if (closed) return;
        micEnabled = requested && allowed;
        notice = requested && !allowed ? "Allow microphone access in Android settings to speak." : null;
        applyAudioState();
        if (!micEnabled) speaking = false;
        publish.accept(snapshot());
    }

    void setAudioFocus(boolean focused) {
        if (closed) return;
        audioFocus = focused;
        applyAudioState();
    }

    private void applyAudioState() {
        boolean record = micEnabled && audioFocus;
        if (record) sender.setTrack(audio, false);
        audio.setEnabled(record);
        peer.setAudioRecording(record);
        if (!record) sender.setTrack(null, false);
        peer.setAudioPlayout(audioFocus);
    }

    void updateToken(String token) {
        signaling.updateToken(token);
    }

    JSONObject snapshot() {
        return CallJson.object("id", call.id, "state", state.name().toLowerCase(Locale.ROOT),
            "micEnabled", micEnabled, "localSpeaking", speaking, "partnerSpeaking", partnerSpeaking, "notice", notice);
    }

    void hangup(String reason) {
        if (closed) return;
        boolean outOfRange = "out-of-range".equals(reason);
        if (control != null && control.state() == DataChannel.State.OPEN) {
            byte[] message = (outOfRange ? "out-of-range" : "hangup").getBytes(StandardCharsets.UTF_8);
            control.send(new DataChannel.Buffer(ByteBuffer.wrap(message), false));
        }
        signaling.broadcast(CallJson.object("kind", "call-end", "endReason", outOfRange ? reason : null));
        close();
    }

    void close() {
        if (closed) return;
        closed = true;
        main.removeCallbacks(retry);
        main.removeCallbacks(levels);
        signaling.close();
        peer.setAudioRecording(false);
        audio.setEnabled(false);
        if (control != null) {
            control.unregisterObserver();
            control.close();
            control.dispose();
            control = null;
        }
        peer.close();
        peer.dispose();
        audio.dispose();
        audioSource.dispose();
    }

    private void retry() {
        if (closed) return;
        if (state != PeerConnection.PeerConnectionState.CONNECTED
            && SystemClock.elapsedRealtime() - disconnectedAt >= 65_000) {
            finish(null);
            return;
        }
        recover();
        main.postDelayed(retry, 6_000);
    }

    private void recover() {
        if (closed || state == PeerConnection.PeerConnectionState.CONNECTED) return;
        signaling.broadcast(CallJson.object("kind", "voice-ready", "transport", "voice"));
        if (negotiating) return;
        if (peer.signalingState() == PeerConnection.SignalingState.HAVE_LOCAL_OFFER) sendDescription();
        else if (call.polite && hasConnected) signaling.broadcast(CallJson.object("kind", "ice-restart", "transport", "voice"));
        else if (!call.polite && peer.signalingState() == PeerConnection.SignalingState.STABLE) offer(peer.getRemoteDescription() != null);
    }

    private void receive(JSONObject message) {
        String kind = message.optString("kind");
        if ("call-end".equals(kind)) {
            finish("out-of-range".equals(message.optString("endReason")) ? "out-of-range" : "manual");
            return;
        }
        if (!"voice".equals(message.optString("transport"))) return;

        switch (kind) {
            case "description":
                if (negotiating) {
                    if (pendingDescriptions.size() < 32) pendingDescriptions.add(message);
                } else description(message);
                break;
            case "candidate":
                JSONObject value = message.optJSONObject("candidate");
                if (value == null || value.optString("candidate").isEmpty() || value.isNull("sdpMLineIndex")) return;
                IceCandidate candidate = new IceCandidate(value.optString("sdpMid", null),
                    value.optInt("sdpMLineIndex"), value.optString("candidate"));
                if (negotiating || peer.getRemoteDescription() == null
                    || peer.signalingState() == PeerConnection.SignalingState.HAVE_LOCAL_OFFER) {
                    if (pendingCandidates.size() < 128) pendingCandidates.add(candidate);
                } else peer.addIceCandidate(candidate);
                break;
            case "voice-ready":
                if (negotiating) return;
                if (peer.signalingState() == PeerConnection.SignalingState.HAVE_LOCAL_OFFER) sendDescription();
                else if (!call.polite && peer.getRemoteDescription() == null) offer(false);
                break;
            case "ice-restart":
                if (!call.polite) offer(true);
                break;
            default:
                break;
        }
    }

    private void description(JSONObject message) {
        JSONObject description = message.optJSONObject("description");
        String id = message.optString("negotiationId");
        if (description == null || id.isEmpty() || description.optString("sdp").isEmpty()) return;
        String kind = description.optString("type");
        if (!"offer".equals(kind) && !"answer".equals(kind)) return;
        boolean offer = "offer".equals(kind);
        SessionDescription local = peer.getLocalDescription();
        if (offer && id.equals(negotiationId) && local != null && local.type == SessionDescription.Type.ANSWER) {
            sendDescription();
            return;
        }
        if (offer ? peer.signalingState() != PeerConnection.SignalingState.STABLE :
            peer.signalingState() != PeerConnection.SignalingState.HAVE_LOCAL_OFFER || !id.equals(negotiationId)) return;

        negotiating = true;
        SessionDescription remote = new SessionDescription(offer ? SessionDescription.Type.OFFER : SessionDescription.Type.ANSWER,
            description.optString("sdp"));
        peer.setRemoteDescription(observer(null, () -> {
            flushCandidates();
            if (offer) peer.createAnswer(observer(answer -> setLocal(answer, id), null), new MediaConstraints());
            else negotiationFinished();
        }), remote);
    }

    private void offer(boolean restart) {
        if (negotiating || peer.signalingState() != PeerConnection.SignalingState.STABLE) return;
        negotiating = true;
        MediaConstraints constraints = new MediaConstraints();
        if (restart) constraints.mandatory.add(new MediaConstraints.KeyValuePair("IceRestart", "true"));
        peer.createOffer(observer(offer -> setLocal(offer, UUID.randomUUID().toString()), null), constraints);
    }

    private void setLocal(SessionDescription description, String id) {
        peer.setLocalDescription(observer(null, () -> {
            negotiationId = id;
            sendDescription();
            negotiationFinished();
        }), description);
    }

    private SdpObserver observer(Consumer<SessionDescription> created, Runnable set) {
        return new SdpObserver() {
            @Override public void onCreateSuccess(SessionDescription description) {
                onMain(() -> { if (created != null) created.accept(description); });
            }
            @Override public void onSetSuccess() { onMain(() -> { if (set != null) set.run(); }); }
            @Override public void onCreateFailure(String error) { onMain(NativeVoiceCall.this::negotiationFinished); }
            @Override public void onSetFailure(String error) { onMain(NativeVoiceCall.this::negotiationFinished); }
        };
    }

    private void sendDescription() {
        SessionDescription local = peer.getLocalDescription();
        if (local == null || negotiationId == null) return;
        signaling.broadcast(CallJson.object("kind", "description", "transport", "voice", "negotiationId", negotiationId,
            "description", CallJson.object("type", local.type.canonicalForm(), "sdp", local.description)));
    }

    private void negotiationFinished() {
        if (peer.getRemoteDescription() != null && peer.signalingState() == PeerConnection.SignalingState.STABLE) flushCandidates();
        negotiating = false;
        while (!pendingDescriptions.isEmpty() && !negotiating) description(pendingDescriptions.remove());
    }

    private void flushCandidates() {
        for (IceCandidate candidate : pendingCandidates) peer.addIceCandidate(candidate);
        pendingCandidates.clear();
    }

    private void finish(String ended) {
        state = PeerConnection.PeerConnectionState.CLOSED;
        close();
        JSONObject snapshot = snapshot();
        publish.accept(ended == null ? snapshot : CallJson.object("id", call.id, "state", "closed", "ended", ended));
    }

    private void sampleLevels() {
        if (closed) return;
        if (showLevels.getAsBoolean() && state == PeerConnection.PeerConnectionState.CONNECTED) {
            peer.getStats(report -> {
                boolean local = false;
                boolean remote = false;
                for (var stat : report.getStatsMap().values()) {
                    Object level = stat.getMembers().get("audioLevel");
                    if (!(level instanceof Number) || ((Number) level).doubleValue() <= 0.025) continue;
                    local |= "media-source".equals(stat.getType());
                    remote |= "inbound-rtp".equals(stat.getType());
                }
                boolean localActive = local;
                boolean remoteActive = remote;
                onMain(() -> {
                    boolean active = micEnabled && audioFocus && localActive;
                    if (speaking != active || partnerSpeaking != remoteActive) {
                        speaking = active;
                        partnerSpeaking = remoteActive;
                        publish.accept(snapshot());
                    }
                });
            });
        }
        main.postDelayed(levels, 250);
    }

    private void attachControl(DataChannel channel) {
        if (channel == null) return;
        control = channel;
        channel.registerObserver(this);
    }

    private void onMain(Runnable task) {
        main.post(() -> { if (!closed) task.run(); });
    }

    @Override public void onConnectionChange(PeerConnection.PeerConnectionState next) {
        onMain(() -> {
            if (state == PeerConnection.PeerConnectionState.CONNECTED && next != state) disconnectedAt = SystemClock.elapsedRealtime();
            state = next;
            if (next == PeerConnection.PeerConnectionState.CONNECTED) hasConnected = true;
            publish.accept(snapshot());
        });
    }

    @Override public void onIceCandidate(IceCandidate candidate) {
        onMain(() -> signaling.broadcast(CallJson.object("kind", "candidate", "transport", "voice",
            "candidate", CallJson.object("candidate", candidate.sdp, "sdpMid", candidate.sdpMid,
                "sdpMLineIndex", candidate.sdpMLineIndex))));
    }

    @Override public void onDataChannel(DataChannel channel) {
        onMain(() -> {
            if ("call".equals(channel.label()) && control == null) attachControl(channel);
            else channel.dispose();
        });
    }

    @Override public void onMessage(DataChannel.Buffer buffer) {
        if (buffer.binary || buffer.data.remaining() > 32) return;
        byte[] body = new byte[buffer.data.remaining()];
        buffer.data.get(body);
        String value = new String(body, StandardCharsets.UTF_8);
        if ("hangup".equals(value) || "out-of-range".equals(value)) {
            onMain(() -> finish("out-of-range".equals(value) ? value : "manual"));
        }
    }

    @Override public void onSignalingChange(PeerConnection.SignalingState state) {}
    @Override public void onIceConnectionChange(PeerConnection.IceConnectionState state) {}
    @Override public void onIceConnectionReceivingChange(boolean receiving) {}
    @Override public void onIceGatheringChange(PeerConnection.IceGatheringState state) {}
    @Override public void onIceCandidatesRemoved(IceCandidate[] candidates) {}
    @Override public void onAddStream(MediaStream stream) {}
    @Override public void onRemoveStream(MediaStream stream) {}
    @Override public void onRenegotiationNeeded() {}
    @Override public void onBufferedAmountChange(long amount) {}
    @Override public void onStateChange() {}
}
