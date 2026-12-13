import { getReactionEmojiFrame, REACTION_EMOJIS, WAVE_EMOJI, type ReactionEmoji } from '../../../game/assets/reactionEmoji';

type Tone = readonly [at: number, length: number, fromHz: number, toHz: number, level: number, shape?: OscillatorType];
type Noise = readonly [at: number, length: number, fromHz: number, toHz: number, level: number, attack: number];

interface ReactionSound {
  tones?: readonly Tone[];
  noise?: readonly Noise[];
}

// Original short cues. Times are in seconds, frequencies are in Hz.
const SOUNDS: Record<ReactionEmoji, ReactionSound> = {
  // Faces
  '😀': { tones: [[0, .12, 520, 670, .28, 'triangle'], [.105, .21, 790, 880, .28]] },
  '😂': { tones: [
    [0, .092, 485, 640, .25, 'triangle'], [.086, .085, 510, 680, .24, 'triangle'],
    [.17, .1, 570, 740, .27, 'triangle'], [.26, .13, 620, 470, .22],
  ] },
  '🥺': { tones: [[0, .23, 420, 510, .24], [.16, .26, 498, 400, .19], [.24, .19, 820, 715, .08]] },
  '😭': { tones: [[0, .29, 690, 330, .25, 'triangle'], [.22, .31, 530, 225, .18]] },
  '😍': { tones: [[0, .14, 660, 820, .22], [.1, .27, 1050, 1350, .19], [.16, .27, 1520, 1640, .1]] },
  '🥰': { tones: [[0, .31, 392, 408, .21], [.08, .31, 494, 506, .19], [.15, .34, 587, 600, .18]] },

  // Hearts
  '❤️': { tones: [[0, .14, 184, 96, .36, 'triangle'], [.15, .19, 150, 80, .28, 'triangle']] },
  '💕': { tones: [[0, .14, 380, 590, .25], [.14, .17, 484, 720, .23], [.19, .14, 966, 1120, .09]] },
  '💖': { tones: [[0, .28, 740, 780, .16], [.06, .32, 987, 1030, .18], [.13, .34, 1480, 1530, .16]] },
  '💗': { tones: [[0, .32, 240, 530, .28, 'triangle'], [.16, .25, 398, 620, .13]] },
  '💝': { tones: [[0, .11, 610, 500, .23, 'triangle'], [.09, .2, 740, 735, .22], [.16, .28, 980, 974, .16]] },
  '😘': {
    tones: [[.09, .15, 480, 195, .31, 'triangle']],
    noise: [[0, .12, 2900, 1500, .27, .04], [.09, .055, 1800, 800, .34, .005]],
  },

  // Gestures
  [WAVE_EMOJI]: { noise: [[0, .24, 460, 2300, .38, .102], [.205, .26, 2000, 660, .33, .105]] },
  '👍': { tones: [[0, .12, 392, 440, .28, 'triangle'], [.095, .22, 622, 625, .22], [.1, .2, 880, 880, .11]] },
  '👏': { noise: [[0, .075, 2300, 1100, .55, .002], [.11, .078, 2200, 1100, .48, .003], [.22, .12, 2450, 970, .46, .003]] },
  '🙌': { tones: [[0, .16, 364, 660, .23, 'triangle'], [.12, .21, 620, 960, .22], [.25, .24, 930, 1175, .21]] },
  '🫂': {
    tones: [[0, .22, 188, 98, .25, 'triangle'], [.11, .35, 285, 243, .17], [.14, .35, 372, 321, .15]],
    noise: [[.015, .15, 700, 400, .12, .022]],
  },
  '🫶': { tones: [[0, .18, 325, 492, .19], [.07, .22, 450, 660, .21], [.19, .3, 770, 990, .18]] },

  // Extras
  '✨': { tones: [[0, .18, 1800, 2050, .14], [.063, .2, 2360, 2600, .14], [.15, .25, 2960, 2700, .09]] },
  '🌸': {
    tones: [[.03, .27, 594, 554, .17], [.15, .3, 830, 785, .14], [.18, .29, 1170, 1060, .075]],
    noise: [[0, .24, 1250, 2300, .19, .091]],
  },
  '🎉': {
    tones: [[0, .088, 180, 95, .34, 'triangle'], [.13, .17, 640, 1040, .16, 'triangle']],
    noise: [[0, .13, 2300, 1000, .63, .002], [.1, .065, 3400, 1900, .3, .004], [.19, .15, 4800, 2450, .25, .012]],
  },
  '🔥': { noise: [
    [0, .52, 800, 435, .2, .045], [.05, .033, 2800, 1800, .29, .002],
    [.105, .042, 2400, 1200, .27, .003], [.218, .06, 3200, 1600, .34, .004],
    [.307, .046, 2000, 960, .25, .003], [.389, .072, 2400, 1150, .22, .002],
  ] },
  '🌙': { tones: [[0, .46, 495, 403, .19], [.155, .41, 324, 257, .16], [.229, .37, 807, 675, .077]] },
  '⭐': { tones: [[0, .13, 940, 1050, .19, 'triangle'], [.1, .26, 1320, 1470, .23], [.15, .28, 2110, 1960, .1]] },
};

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

export function getReactionSound(emoji: string) {
  const reaction = REACTION_EMOJIS[getReactionEmojiFrame(emoji)];
  return reaction ? SOUNDS[reaction.emoji] : undefined;
}

function getNoiseBuffer(context: BaseAudioContext) {
  const cached = noiseBuffers.get(context);
  if (cached) return cached;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * .65), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  noiseBuffers.set(context, buffer);
  return buffer;
}

function connectEnvelope(
  context: BaseAudioContext, node: AudioNode, output: AudioNode, at: number, length: number, level: number, attack: number,
) {
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(.0001, at);
  envelope.gain.linearRampToValueAtTime(level, at + attack);
  envelope.gain.exponentialRampToValueAtTime(.0001, at + length);
  node.connect(envelope).connect(output);
  return envelope;
}

export function scheduleReactionSound(context: BaseAudioContext, output: AudioNode, sound: ReactionSound) {
  const start = context.currentTime + .005;
  for (const [offset, length, fromHz, toHz, level, shape = 'sine'] of sound.tones ?? []) {
    const at = start + offset;
    const oscillator = context.createOscillator();
    oscillator.type = shape;
    oscillator.frequency.setValueAtTime(fromHz, at);
    oscillator.frequency.exponentialRampToValueAtTime(toHz, at + length);
    const envelope = connectEnvelope(context, oscillator, output, at, length, level, .009);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(at);
    oscillator.stop(at + length);
  }

  for (const [offset, length, fromHz, toHz, level, attack] of sound.noise ?? []) {
    const at = start + offset;
    const source = context.createBufferSource();
    const buffer = getNoiseBuffer(context);
    source.buffer = buffer;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = .6;
    band.frequency.setValueAtTime(fromHz, at);
    band.frequency.exponentialRampToValueAtTime(toHz, at + length);
    source.connect(band);
    const envelope = connectEnvelope(context, band, output, at, length, level, attack);
    source.onended = () => {
      source.disconnect();
      band.disconnect();
      envelope.disconnect();
    };
    source.start(at, Math.random() * (buffer.duration - length), length);
  }
}
