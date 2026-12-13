import { getReactionEmojiFrame, REACTION_EMOJIS, type ReactionEmoji } from '../../../game/assets/reactionEmoji';

import reactionSoundUrl from './reaction-sounds.mp3';

export type SoundCue = readonly [offsetSeconds: number, durationSeconds: number];

// Cue boundaries in reaction-sounds.mp3. Gaps keep adjacent clips from bleeding into one another.
const SOUNDS = {
  '😀': [0.12, 0.742],
  '😂': [0.982, 1.051],
  '🥺': [2.153, 0.621],
  '😭': [2.894, 1.152],
  '😍': [4.166, 0.809],
  '🥰': [5.095, 1.123],
  '❤️': [6.338, 0.985],
  '💕': [7.443, 0.501],
  '💖': [8.064, 0.735],
  '💗': [8.919, 0.665],
  '💝': [9.705, 0.791],
  '😘': [10.616, 0.539],
  '👋': [11.275, 0.543],
  '👍': [11.938, 0.461],
  '👏': [12.519, 0.54],
  '🙌': [13.179, 0.882],
  '🫂': [14.181, 1.052],
  '🫶': [15.354, 0.608],
  '✨': [16.081, 0.81],
  '🌸': [17.011, 0.668],
  '🎉': [17.799, 0.585],
  '🔥': [18.503, 1.176],
  '🌙': [19.8, 1.16],
  '⭐': [21.08, 0.549],
} satisfies Record<ReactionEmoji, SoundCue>;

export const ROOM_CALL_CONNECTED_SOUND: SoundCue = [21.748, 0.575];

export function getReactionSound(emoji: string): SoundCue | undefined {
  const reaction = REACTION_EMOJIS[getReactionEmojiFrame(emoji)];
  return reaction && SOUNDS[reaction.emoji];
}

export async function loadReactionSoundBank(signal: AbortSignal): Promise<AudioBuffer | null> {
  const response = await fetch(reactionSoundUrl, { signal });
  if (!response.ok) return null;
  const bytes = await response.arrayBuffer();
  if (signal.aborted) return null;
  // Decode before the first tap without opening an audio output or playing sound.
  return new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes);
}

export function scheduleReactionSound(
  context: BaseAudioContext, output: AudioNode, bank: AudioBuffer, sound: SoundCue,
) {
  const [offset, duration] = sound;
  const source = context.createBufferSource();
  source.buffer = bank;
  source.connect(output);
  source.onended = () => source.disconnect();
  source.start(context.currentTime + .005, offset, duration);
}
