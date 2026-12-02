export type SignalKind =
  | 'description'
  | 'candidate'
  | 'call-start'
  | 'call-end'
  | 'ice-restart'
  | 'screen-share';

export interface SignalMessage {
  kind: SignalKind;
  from?: string;
  callId?: string;
  replyTo?: string;
  negotiationId?: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  mainStreamId?: string;
  screenShareId?: string | null;
}

export type CallState =
  | 'idle'
  | 'starting'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';
