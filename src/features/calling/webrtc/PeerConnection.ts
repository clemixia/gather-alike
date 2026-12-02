import type { SignalMessage } from './types';

interface PeerConnectionOptions {
  polite: boolean;
  iceServers: RTCIceServer[];
  onSignal: (message: SignalMessage) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
}

export class PeerConnection {
  readonly pc: RTCPeerConnection;

  private signalQueue = Promise.resolve();
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private ignoreOffer = false;
  private restartPending = false;
  private localOffer?: SignalMessage;
  private answeredOffer?: string;
  private localAnswer?: SignalMessage;
  private options: PeerConnectionOptions;

  constructor(options: PeerConnectionOptions) {
    this.options = options;
    const { polite, iceServers, onSignal, onRemoteStream, onConnectionStateChange } = options;
    const pc = new RTCPeerConnection({ iceServers });
    this.pc = pc;

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) onSignal({ kind: 'candidate', candidate: candidate.toJSON() });
    };

    pc.onnegotiationneeded = () => {
      // Let one peer make the initial offer, even if both already have tracks.
      if (polite && !pc.remoteDescription) return;
      this.enqueue(() => this.offer());
    };

    pc.ontrack = ({ streams: [stream] }) => {
      if (stream) onRemoteStream(stream);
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

    if (!polite) {
      // The data channel keeps a transport open even if neither person has media.
      pc.createDataChannel('call');
      pc.addTransceiver('audio', { direction: 'recvonly' });
      pc.addTransceiver('video', { direction: 'recvonly' });
    }
  }

  addTrack(track: MediaStreamTrack, stream: MediaStream) {
    return this.pc.addTrack(track, stream);
  }

  removeTrack(sender: RTCRtpSender) {
    if (this.pc.signalingState !== 'closed') this.pc.removeTrack(sender);
  }

  restartIce() {
    this.restartPending = true;
    this.enqueue(async () => {
      if (this.pc.remoteDescription && this.restartPending) await this.offer();
    });
  }

  resendOffer() {
    if (this.pc.signalingState === 'have-local-offer' && this.localOffer) {
      this.options.onSignal(this.localOffer);
    }
  }

  handleSignal(message: SignalMessage) {
    this.enqueue(async () => {
      if (message.kind === 'description' && message.description) {
        await this.handleDescription(message.description, message.negotiationId);
      } else if (message.kind === 'candidate' && message.candidate) {
        if (this.pc.remoteDescription) {
          await this.addCandidate(message.candidate);
        } else {
          this.pendingCandidates.push(message.candidate);
        }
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

  private async addCandidate(candidate: RTCIceCandidateInit) {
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
    for (const candidate of this.pendingCandidates.splice(0)) {
      await this.addCandidate(candidate);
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
