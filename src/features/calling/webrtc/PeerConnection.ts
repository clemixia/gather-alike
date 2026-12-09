import type { SignalMessage } from './types';

function iceFragment(sdp: string | undefined) {
  return sdp?.match(/^a=ice-ufrag:(\S+)/m)?.[1];
}

function candidateFragment(candidate: RTCIceCandidateInit) {
  return candidate.usernameFragment || candidate.candidate?.match(/\bufrag (\S+)/)?.[1];
}

function localCandidateFragment(candidate: RTCIceCandidate, sdp: string | undefined) {
  const [session, ...media] = (sdp ?? '').split(/\r?\nm=/);
  const section = candidate.sdpMLineIndex == null
    ? media.find((block) => block.split(/\r?\n/).includes(`a=mid:${candidate.sdpMid}`))
    : media[candidate.sdpMLineIndex];
  return candidateFragment(candidate) ?? iceFragment(section) ?? iceFragment(session);
}

interface PeerConnectionOptions {
  polite: boolean;
  iceServers: RTCIceServer[];
  audioOnly?: boolean;
  onSignal: (message: SignalMessage) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
  onRemoteHangup?: (reason?: SignalMessage['endReason']) => void;
}

export class PeerConnection {
  readonly pc: RTCPeerConnection;

  private signalQueue = Promise.resolve();
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private remoteFragments = new Set<string>();
  private retiredFragments = new Set<string>();
  private ignoreOffer = false;
  private restartPending = false;
  private localOffer?: SignalMessage;
  private answeredOffer?: string;
  private localAnswer?: SignalMessage;
  private controlChannel?: RTCDataChannel;
  private options: PeerConnectionOptions;

  constructor(options: PeerConnectionOptions) {
    this.options = options;
    const { polite, iceServers, onSignal, onRemoteStream, onConnectionStateChange } = options;
    const pc = new RTCPeerConnection({ iceServers });
    this.pc = pc;

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) onSignal({
        kind: 'candidate',
        candidate: {
          candidate: candidate.candidate,
          sdpMid: candidate.sdpMid,
          sdpMLineIndex: candidate.sdpMLineIndex,
          usernameFragment: localCandidateFragment(candidate, pc.localDescription?.sdp),
        },
      });
    };

    pc.onnegotiationneeded = () => {
      // Let one peer make the initial offer, even if both already have tracks.
      if (polite && !pc.remoteDescription) return;
      this.enqueue(() => this.offer());
    };

    pc.ontrack = ({ track, streams: [stream] }) => {
      if (stream) onRemoteStream(stream);
      else if (options.audioOnly) onRemoteStream(new MediaStream([track]));
    };

    const reportConnection = () => {
      const iceState = pc.iceConnectionState;
      if (iceState === 'failed' || iceState === 'disconnected' || iceState === 'closed') {
        onConnectionStateChange(iceState);
      } else {
        // Older WebKit versions may only report ICE state.
        onConnectionStateChange(pc.connectionState ??
          (iceState === 'completed' ? 'connected' : iceState === 'checking' ? 'connecting' : iceState));
      }
    };
    pc.onconnectionstatechange = reportConnection;
    pc.oniceconnectionstatechange = reportConnection;

    const monitorCallChannel = (channel: RTCDataChannel) => {
      channel.addEventListener('open', () => onConnectionStateChange('connected'), { once: true });
      if (!options.onRemoteHangup) return;
      this.controlChannel = channel;
      channel.addEventListener('message', ({ data }) => {
        if (data === 'hangup') options.onRemoteHangup?.();
        if (data === 'out-of-range') options.onRemoteHangup?.('out-of-range');
      });
    };
    pc.addEventListener('datachannel', ({ channel }) => {
      if (channel.label === 'call') monitorCallChannel(channel);
    });

    if (!polite) {
      // The data channel keeps a transport open even if neither person has media.
      monitorCallChannel(pc.createDataChannel('call'));
      pc.addTransceiver('audio', { direction: 'recvonly' });
      if (!options.audioOnly) pc.addTransceiver('video', { direction: 'recvonly' });
    }
  }

  addTrack(track: MediaStreamTrack, stream: MediaStream) {
    return this.pc.addTrack(track, stream);
  }

  removeTrack(sender: RTCRtpSender) {
    if (this.pc.signalingState !== 'closed') this.pc.removeTrack(sender);
  }

  sendHangup(reason?: SignalMessage['endReason']) {
    try {
      if (this.controlChannel?.readyState === 'open') this.controlChannel.send(reason ?? 'hangup');
    } catch {
      // The same hangup is sent through the signaling channel.
    }
  }

  restartIce() {
    this.restartPending = true;
    this.enqueue(async () => {
      if (this.pc.remoteDescription && this.restartPending) await this.offer();
    });
  }

  resendOffer() {
    if (this.pc.signalingState === 'have-local-offer' && this.localOffer) {
      this.options.onSignal({ ...this.localOffer, description: this.pc.localDescription?.toJSON() });
    }
  }

  handleSignal(message: SignalMessage) {
    this.enqueue(async () => {
      if (message.kind === 'description' && message.description) {
        await this.handleDescription(message.description, message.negotiationId);
      } else if (message.kind === 'candidate' && message.candidate) {
        await this.handleCandidate(message.candidate);
      }
    });
  }

  private enqueue(operation: () => Promise<void>) {
    this.signalQueue = this.signalQueue.then(async () => {
      if (this.pc.signalingState !== 'closed') await operation();
    }).catch((error: unknown) => {
      if (this.pc.signalingState !== 'closed') console.error('[Call] Signaling failed', error);
    });
  }

  private async offer() {
    if (this.pc.signalingState !== 'stable') return;
    const iceRestart = this.restartPending;
    await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart }));
    this.restartPending = false;
    this.localOffer = {
      kind: 'description',
      negotiationId: crypto.randomUUID(),
      description: this.pc.localDescription?.toJSON(),
    };
    this.resendOffer();
  }

  private async handleCandidate(candidate: RTCIceCandidateInit) {
    const fragment = candidateFragment(candidate);
    if (fragment && this.retiredFragments.has(fragment)) return;
    // Trickle ICE can arrive before the SDP for the same ICE restart.
    if (!this.pc.remoteDescription || (fragment && !this.remoteFragments.has(fragment))) {
      this.pendingCandidates.push(candidate);
      return;
    }
    try {
      await this.pc.addIceCandidate(candidate);
    } catch (error) {
      if (!this.ignoreOffer && this.pc.signalingState !== 'closed') {
        console.warn('[Call] Could not apply ICE candidate', error);
      }
    }
  }

  private async handleDescription(description: RTCSessionDescriptionInit, negotiationId?: string) {
    const { pc } = this;
    const offer = description.type === 'offer';
    const offerKey = negotiationId ?? description.sdp;
    if (offer && offerKey === this.answeredOffer && this.localAnswer) {
      this.options.onSignal(this.localAnswer);
      return;
    }
    const collision = offer && pc.signalingState !== 'stable';
    this.ignoreOffer = !this.options.polite && collision;
    if (this.ignoreOffer || (!offer && (pc.signalingState !== 'have-local-offer' ||
      (negotiationId && negotiationId !== this.localOffer?.negotiationId)))) return;

    if (collision && pc.signalingState === 'have-local-offer') {
      await pc.setLocalDescription({ type: 'rollback' });
    }
    await pc.setRemoteDescription(description);
    const incomingFragments = new Set(Array.from(
      description.sdp?.matchAll(/^a=ice-ufrag:(\S+)/gm) ?? [], (match) => match[1],
    ));
    for (const fragment of this.remoteFragments) {
      if (!incomingFragments.has(fragment)) this.retiredFragments.add(fragment);
    }
    for (const fragment of incomingFragments) this.retiredFragments.delete(fragment);
    this.remoteFragments = incomingFragments;
    for (const candidate of this.pendingCandidates.splice(0)) {
      await this.handleCandidate(candidate);
    }

    if (offer) {
      await pc.setLocalDescription(await pc.createAnswer());
      this.answeredOffer = offerKey;
      this.localAnswer = { kind: 'description', negotiationId, description: pc.localDescription?.toJSON() };
      this.options.onSignal(this.localAnswer);
    }
    if (this.restartPending) await this.offer();
  }

  close() {
    this.pc.close();
  }
}
