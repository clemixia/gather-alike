import { getReactionEmojiFrame, REACTION_EMOJIS, type ReactionEmoji } from '../../../game/assets/reactionEmoji';

import reactionSoundUrl from './reaction-sounds.mp3';

type ReactionSound = readonly [offsetSeconds: number, durationSeconds: number];

// Cue boundaries in reaction-sounds.mp3. Gaps keep adjacent clips from bleeding into one another.
const SOUNDS = {
  '😀': [0.12, 0.805],
  '😂': [1.045, 1.26],
  '🥺': [2.425, 0.635],
  '😭': [3.18, 1.29],
  '😍': [4.59, 0.93],
  '🥰': [5.64, 1.08],
  '❤️': [6.84, 0.545],
  '💕': [7.505, 0.981],
  '💖': [8.606, 0.85],
  '💗': [9.576, 1.011],
  '💝': [10.707, 0.735],
  '😘': [11.562, 0.275],
  '👋': [11.957, 0.547],
  '👍': [12.624, 0.625],
  '👏': [13.369, 0.598],
  '🙌': [14.087, 0.99],
  '🫂': [15.197, 1.03],
  '🫶': [16.347, 1.05],
  '✨': [17.517, 0.75],
  '🌸': [18.387, 0.98],
  '🎉': [19.487, 0.803],
  '🔥': [20.41, 1.15],
  '🌙': [21.68, 1.13],
  '⭐': [22.93, 0.77],
} satisfies Record<ReactionEmoji, ReactionSound>;

export function getReactionSound(emoji: string): ReactionSound | undefined {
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
  context: BaseAudioContext, output: AudioNode, bank: AudioBuffer, sound: ReactionSound,
) {
  const [offset, duration] = sound;
  const source = context.createBufferSource();
  source.buffer = bank;
  source.connect(output);
  source.onended = () => source.disconnect();
  source.start(context.currentTime + .005, offset, duration);
}
