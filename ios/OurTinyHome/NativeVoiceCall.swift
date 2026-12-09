import AVFoundation
import Foundation
import UIKit
@preconcurrency import WebRTC

@MainActor
final class NativeVoiceCall: NSObject, RTCPeerConnectionDelegate, RTCDataChannelDelegate {
    private static let factory: RTCPeerConnectionFactory = {
        RTCInitializeSSL()
        return RTCPeerConnectionFactory()
    }()

    let id: String
    private let settings: CallStart
    private let signaling: CallSignaling
    private let peer: RTCPeerConnection
    private let microphone: RTCAudioTrack
    private var microphoneSender: RTCRtpSender?
    private var control: RTCDataChannel?
    private var wantsMic = false
    private var permissionPending = false
    private var notice: String?
    private var closed = false
    private var connectionState: RTCPeerConnectionState = .new
    private var ended: String?
    private var negotiationId: String?
    private var pendingCandidates: [RTCIceCandidate] = []
    private var negotiation: Task<Void, Never>?
    private var retry: Task<Void, Never>?
    private var levels: Task<Void, Never>?
    private var localSpeaking = false
    private var partnerSpeaking = false
    private var didConnect = false
    private var disconnectedAt = Date()
    private let publish: ([String: Any]) -> Void

    init?(_ settings: CallStart, publish: @escaping ([String: Any]) -> Void) {
        guard let signaling = CallSignaling(settings) else { return nil }
        let configuration = RTCConfiguration()
        configuration.sdpSemantics = .unifiedPlan
        configuration.continualGatheringPolicy = .gatherContinually
        configuration.iceServers = settings.iceServers.map { server in
            RTCIceServer(urlStrings: server.urls, username: server.username, credential: server.credential)
        }
        let constraints = RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil)
        guard let peer = Self.factory.peerConnection(with: configuration, constraints: constraints, delegate: nil) else {
            return nil
        }
        let microphone = Self.factory.audioTrack(with: Self.factory.audioSource(with: constraints), trackId: "native-mic")
        microphone.isEnabled = false
        self.id = settings.id
        self.settings = settings
        self.signaling = signaling
        self.peer = peer
        self.microphone = microphone
        self.publish = publish
        super.init()

        microphoneSender = peer.add(microphone, streamIds: [settings.id])
        microphoneSender?.track = nil
        if !settings.polite {
            // Keep a transport even if both participants keep their microphone off.
            control = peer.dataChannel(forLabel: "call", configuration: RTCDataChannelConfiguration())
            control?.delegate = self
        }
        peer.delegate = self
        signaling.onJoin = { [weak self] in self?.retryConnection() }
        signaling.onSignal = { [weak self] signal in self?.receive(signal) }
    }

    func start() {
        let audio = RTCAudioSession.sharedInstance()
        audio.lockForConfiguration()
        do {
            try AVAudioSession.sharedInstance().setCategory(.playAndRecord, mode: .voiceChat,
                                                           options: [.defaultToSpeaker, .allowBluetooth])
        } catch {
            notice = "Couldn’t configure the audio route."
        }
        audio.unlockForConfiguration()
        setMicrophone(settings.mic)
        signaling.connect()
        retry = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 6_000_000_000)
                if !Task.isCancelled { self?.retryConnection() }
            }
        }
        levels = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 250_000_000)
                if !Task.isCancelled { self?.sampleAudioLevels() }
            }
        }
        sendState()
    }

    func setMicrophone(_ enabled: Bool) {
        guard !closed else { return }
        wantsMic = enabled
        if !enabled {
            microphone.isEnabled = false
            microphoneSender?.track = nil
            localSpeaking = false
            notice = nil
            sendState()
            return
        }
        let audio = AVAudioSession.sharedInstance()
        switch audio.recordPermission {
        case .granted:
            enableMicrophone()
        case .denied:
            notice = "Allow microphone access in Settings to speak."
            sendState()
        case .undetermined:
            guard !permissionPending else { return }
            permissionPending = true
            audio.requestRecordPermission { [weak self] granted in
                Task { @MainActor in
                    guard let self, !self.closed else { return }
                    self.permissionPending = false
                    guard self.wantsMic else { return }
                    if granted {
                        self.enableMicrophone()
                    } else {
                        self.notice = "Allow microphone access in Settings to speak."
                        self.sendState()
                    }
                }
            }
        @unknown default:
            break
        }
    }

    func updateToken(_ accessToken: String) { signaling.updateToken(accessToken) }

    func sendState() {
        var event: [String: Any] = ["id": id, "state": stateName(connectionState),
                                    "micEnabled": microphone.isEnabled,
                                    "localSpeaking": localSpeaking, "partnerSpeaking": partnerSpeaking]
        event["notice"] = notice
        event["ended"] = ended
        publish(event)
    }

    func hangup(reason: String?) {
        guard !closed else { return }
        let command = reason == "out-of-range" ? "out-of-range" : "hangup"
        if control?.readyState == .open {
            _ = control?.sendData(RTCDataBuffer(data: Data(command.utf8), isBinary: false))
        }
        var message: [String: Any] = ["kind": "call-end"]
        if reason == "out-of-range" { message["endReason"] = reason }
        signaling.broadcast(message)
        close()
    }

    func close() {
        guard !closed else { return }
        closed = true
        retry?.cancel()
        levels?.cancel()
        negotiation?.cancel()
        signaling.close()
        microphone.isEnabled = false
        microphoneSender?.track = nil
        control?.delegate = nil
        control = nil
        peer.delegate = nil
        peer.close()
    }

    private func enableMicrophone() {
        microphoneSender?.track = microphone
        microphone.isEnabled = microphoneSender != nil
        notice = nil
        sendState()
    }

    private func retryConnection() {
        guard !closed, connectionState != .connected else { return }
        if Date().timeIntervalSince(disconnectedAt) >= 65 {
            connectionState = .closed
            close()
            sendState()
            return
        }
        signaling.broadcast(["kind": "voice-ready", "transport": "voice"])
        if peer.signalingState == .haveLocalOffer {
            sendDescription()
        } else if settings.polite && didConnect {
            signaling.broadcast(["kind": "ice-restart", "transport": "voice"])
        } else if !settings.polite && peer.signalingState == .stable {
            enqueueOffer(restart: peer.remoteDescription != nil)
        }
    }

    private func receive(_ message: [String: Any]) {
        guard !closed else { return }
        if message["kind"] as? String == "call-end" {
            partnerEnded(outOfRange: message["endReason"] as? String == "out-of-range")
            return
        }
        guard message["transport"] as? String == "voice" else { return }
        switch message["kind"] as? String {
        case "description":
            guard let description = message["description"] as? [String: String],
                  let sdp = description["sdp"], let type = description["type"],
                  let id = message["negotiationId"] as? String else { return }
            enqueue { call in await call.receiveDescription(sdp, offer: type == "offer", id: id) }
        case "candidate":
            guard let value = message["candidate"] as? [String: Any],
                  let sdp = value["candidate"] as? String, !sdp.isEmpty,
                  let index = value["sdpMLineIndex"] as? Int32 else { return }
            let candidate = RTCIceCandidate(sdp: sdp, sdpMLineIndex: index, sdpMid: value["sdpMid"] as? String)
            enqueue { call in
                if call.peer.remoteDescription == nil || call.peer.signalingState == .haveLocalOffer {
                    if call.pendingCandidates.count < 128 { call.pendingCandidates.append(candidate) }
                } else {
                    call.peer.add(candidate, completionHandler: { _ in })
                }
            }
        case "ice-restart":
            if !settings.polite { enqueueOffer(restart: true) }
        case "voice-ready":
            if peer.signalingState == .haveLocalOffer { sendDescription() }
            else if !settings.polite && peer.remoteDescription == nil { enqueueOffer(restart: false) }
        default:
            break
        }
    }

    private func partnerEnded(outOfRange: Bool) {
        guard !closed else { return }
        ended = outOfRange ? "out-of-range" : "manual"
        connectionState = .closed
        close()
        sendState()
    }

    private func enqueue(_ operation: @escaping (NativeVoiceCall) async -> Void) {
        let previous = negotiation
        negotiation = Task { [weak self] in
            await previous?.value
            guard let self, !self.closed else { return }
            await operation(self)
        }
    }

    private func enqueueOffer(restart: Bool) {
        enqueue { call in
            guard call.peer.signalingState == .stable else { return }
            let constraints = RTCMediaConstraints(
                mandatoryConstraints: restart ? ["IceRestart": "true"] : nil, optionalConstraints: nil)
            let offer: RTCSessionDescription? = await withCheckedContinuation { callback in
                call.peer.offer(for: constraints) { sdp, _ in callback.resume(returning: sdp) }
            }
            guard !call.closed, let offer, await call.setDescription(offer, local: true) else { return }
            call.negotiationId = UUID().uuidString
            call.sendDescription()
        }
    }

    private func receiveDescription(_ sdp: String, offer: Bool, id: String) async {
        if offer && id == negotiationId && peer.localDescription?.type == .answer {
            sendDescription()
            return
        }
        guard offer ? peer.signalingState == .stable :
                (peer.signalingState == .haveLocalOffer && id == negotiationId) else { return }
        let remote = RTCSessionDescription(type: offer ? .offer : .answer, sdp: sdp)
        guard await setDescription(remote, local: false), !closed else { return }
        for candidate in pendingCandidates { peer.add(candidate, completionHandler: { _ in }) }
        pendingCandidates.removeAll()
        if offer {
            let constraints = RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil)
            let answer: RTCSessionDescription? = await withCheckedContinuation { callback in
                peer.answer(for: constraints) { sdp, _ in callback.resume(returning: sdp) }
            }
            guard !closed, let answer, await setDescription(answer, local: true) else { return }
            negotiationId = id
            sendDescription()
        }
    }

    private func setDescription(_ description: RTCSessionDescription, local: Bool) async -> Bool {
        await withCheckedContinuation { callback in
            let finished: (Error?) -> Void = { callback.resume(returning: $0 == nil) }
            if local {
                peer.setLocalDescription(description, completionHandler: finished)
            } else {
                peer.setRemoteDescription(description, completionHandler: finished)
            }
        }
    }

    private func sendDescription() {
        guard let description = peer.localDescription, let negotiationId else { return }
        signaling.broadcast(["kind": "description", "transport": "voice", "negotiationId": negotiationId,
                             "description": ["type": description.type == .offer ? "offer" : "answer", "sdp": description.sdp]])
    }

    private func sampleAudioLevels() {
        guard !closed, connectionState == .connected, UIApplication.shared.applicationState == .active else { return }
        peer.statistics { [weak self] report in
            var local = false
            var remote = false
            for stat in report.statistics.values {
                let level = (stat.values["audioLevel"] as? NSNumber)?.doubleValue ?? 0
                if stat.type == "media-source" && level > 0.025 { local = true }
                if stat.type == "inbound-rtp" && level > 0.025 { remote = true }
            }
            let localActive = local
            let remoteActive = remote
            Task { @MainActor in
                guard let self, !self.closed else { return }
                let speaking = self.microphone.isEnabled && localActive
                if self.localSpeaking != speaking || self.partnerSpeaking != remoteActive {
                    self.localSpeaking = speaking
                    self.partnerSpeaking = remoteActive
                    self.sendState()
                }
            }
        }
    }

    private func stateName(_ state: RTCPeerConnectionState) -> String {
        switch state {
        case .new: return "new"
        case .connecting: return "connecting"
        case .connected: return "connected"
        case .disconnected: return "disconnected"
        case .failed: return "failed"
        case .closed: return "closed"
        @unknown default: return "failed"
        }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCPeerConnectionState) {
        Task { @MainActor [weak self] in
            guard let self, !self.closed else { return }
            if self.connectionState == .connected && newState != .connected { self.disconnectedAt = Date() }
            self.connectionState = newState
            if newState == .connected { self.didConnect = true }
            self.sendState()
        }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didGenerate candidate: RTCIceCandidate) {
        Task { @MainActor [weak self] in
            guard let self, !self.closed else { return }
            var payload: [String: Any] = ["candidate": candidate.sdp, "sdpMLineIndex": candidate.sdpMLineIndex]
            payload["sdpMid"] = candidate.sdpMid
            self.signaling.broadcast(["kind": "candidate", "transport": "voice", "candidate": payload])
        }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange state: RTCSignalingState) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didAdd stream: RTCMediaStream) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didRemove stream: RTCMediaStream) {}
    nonisolated func peerConnectionShouldNegotiate(_ peerConnection: RTCPeerConnection) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange state: RTCIceConnectionState) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange state: RTCIceGatheringState) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didRemove candidates: [RTCIceCandidate]) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didOpen dataChannel: RTCDataChannel) {
        Task { @MainActor [weak self] in
            guard let self, !self.closed, dataChannel.label == "call" else { return }
            self.control = dataChannel
            dataChannel.delegate = self
        }
    }

    nonisolated func dataChannelDidChangeState(_ dataChannel: RTCDataChannel) {}

    nonisolated func dataChannel(_ dataChannel: RTCDataChannel, didReceiveMessageWith buffer: RTCDataBuffer) {
        guard let message = String(data: buffer.data, encoding: .utf8),
              message == "hangup" || message == "out-of-range" else { return }
        Task { @MainActor [weak self] in self?.partnerEnded(outOfRange: message == "out-of-range") }
    }
}
