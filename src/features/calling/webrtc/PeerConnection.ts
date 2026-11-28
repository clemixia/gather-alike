import type { SignalMessage } from './types';

// STUN only for now. TURN servers can be added later.
const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: ['stun:stun.l.google.com:19302'],
  },
];

interface PeerConnectionOptions {
  polite: boolean;
  onSignal: (message: SignalMessage) => void;
  onRemoteStream?: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
}

export class PeerConnection {
  readonly pc: RTCPeerConnection;

  private polite: boolean;
  private makingOffer = false;
  private ignoreOffer = false;
  private signalQueue = Promise.resolve();
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private options: PeerConnectionOptions;

  constructor(options: PeerConnectionOptions) {
    this.options = options;
    this.polite = options.polite;

    this.pc = new RTCPeerConnection({
      iceServers: DEFAULT_ICE_SERVERS,
    });

    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.options.onSignal({
          kind: 'candidate',
          candidate: event.candidate.toJSON(),
        });
      }
    };

    this.pc.onnegotiationneeded = async () => {
      try {
        this.makingOffer = true;
        await this.pc.setLocalDescription();

        this.options.onSignal({
          kind: 'description',
          description: this.pc.localDescription?.toJSON(),
        });
      } catch (error) {
        console.error('[PeerConnection] negotiationneeded error:', error);
      } finally {
        this.makingOffer = false;
      }
    };

    this.pc.ontrack = (event) => {
      const stream = event.streams[0];
      if (stream) {
        this.options.onRemoteStream?.(stream);
      }
    };

    this.pc.onconnectionstatechange = () => {
      this.options.onConnectionStateChange?.(this.pc.connectionState);
    };
  }

  addTrack(track: MediaStreamTrack, stream: MediaStream) {
    return this.pc.addTrack(track, stream);
  }

  removeTrack(sender: RTCRtpSender) {
    if (this.pc.signalingState !== 'closed') this.pc.removeTrack(sender);
  }

  handleSignal(message: SignalMessage) {
    // Keep ICE and SDP in arrival order, even while a description is applying.
    this.signalQueue = this.signalQueue.then(() => this.applySignal(message));
    return this.signalQueue;
  }

  private async applySignal(message: SignalMessage) {
    if (this.pc.signalingState === 'closed') return;

    try {
      if (message.kind === 'description' && message.description) {
        await this.handleDescription(message.description);
      }

      if (message.kind === 'candidate' && message.candidate && !this.ignoreOffer) {
        if (this.pc.remoteDescription) {
          await this.pc.addIceCandidate(message.candidate);
        } else {
          this.pendingCandidates.push(message.candidate);
        }
      }
    } catch (error) {
      if (!this.ignoreOffer) {
        console.error('[PeerConnection] handleSignal error:', error);
      }
    }
  }

  private async handleDescription(description: RTCSessionDescriptionInit) {
    const offerCollision =
      description.type === 'offer' &&
      (this.makingOffer || this.pc.signalingState !== 'stable');

    this.ignoreOffer = !this.polite && offerCollision;

    if (this.ignoreOffer) {
      return;
    }

    // Applying the remote offer implicitly rolls back a colliding local offer.
    await this.pc.setRemoteDescription(description);
    for (const candidate of this.pendingCandidates.splice(0)) {
      await this.pc.addIceCandidate(candidate).catch(() => {});
    }

    if (description.type === 'offer') {
      await this.pc.setLocalDescription();

      this.options.onSignal({
        kind: 'description',
        description: this.pc.localDescription?.toJSON(),
      });
    }
  }

  close() {
    this.pc.close();
  }
}
