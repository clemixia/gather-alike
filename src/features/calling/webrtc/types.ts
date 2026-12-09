export type SignalKind =
  | 'description'
  | 'candidate'
  | 'call-start'
  | 'call-end'
  | 'call-visibility'
  | 'ice-restart'
  | 'voice-ready'
  | 'screen-share';

export interface SignalMessage {
  kind: SignalKind;
  from?: string;
  callId?: string;
  replyTo?: string;
  endReason?: 'out-of-range';
  background?: boolean;
  voiceMode?: 'browser' | 'native';
  transport?: 'voice';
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
