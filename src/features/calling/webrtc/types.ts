export type SignalKind = 'description' | 'candidate' | 'call-start' | 'call-end' | 'screen-share';

export interface SignalMessage {
  kind: SignalKind;
  from?: string;
  callId?: string;
  replyTo?: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  screenShareId?: string | null;
}

export type CallState =
  | 'idle'
  | 'starting'
  | 'connecting'
  | 'connected'
  | 'ended'
  | 'error';
