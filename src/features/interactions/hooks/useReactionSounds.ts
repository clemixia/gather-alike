import { useCallback, useEffect, useRef } from 'react';
import { getReactionSound, scheduleReactionSound } from '../audio/reactionSounds';

const VOLUME = .42;
const MIN_PARTNER_INTERVAL_MS = 180;
const FIRST_TAP_TIMEOUT_MS = 500;

interface AudioOutput {
  context: AudioContext;
  gain: GainNode;
  resume?: Promise<void>;
}

export function useReactionSounds(enabled: boolean) {
  const outputRef = useRef<AudioOutput | null>(null);
  const lastPartnerSoundAt = useRef(-Infinity);

  const unlock = useCallback(() => {
    let output = outputRef.current;
    if (!output) {
      const Context = window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return null;
      try {
        const context = new Context();
        const gain = context.createGain();
        gain.gain.value = VOLUME;
        gain.connect(context.destination);
        output = { context, gain };
        outputRef.current = output;
      } catch {
        return null;
      }
    }

    if (output.context.state !== 'running' && !output.resume) {
      const current = output;
      current.resume = current.context.resume().catch(() => undefined).finally(() => {
        current.resume = undefined;
      });
    }
    return output;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    // A tap or key press unlocks playback for later reactions from the partner.
    const onInteract = (event: Event) => {
      if (event.isTrusted && !document.hidden) unlock();
    };
    window.addEventListener('pointerup', onInteract, true);
    window.addEventListener('keydown', onInteract, true);
    return () => {
      window.removeEventListener('pointerup', onInteract, true);
      window.removeEventListener('keydown', onInteract, true);
      const output = outputRef.current;
      outputRef.current = null;
      lastPartnerSoundAt.current = -Infinity;
      if (output) void output.context.close().catch(() => undefined);
    };
  }, [enabled, unlock]);

  return useCallback((emoji: string, local: boolean) => {
    if (!enabled || document.hidden) return;
    const sound = getReactionSound(emoji);
    if (!sound) return;
    const output = local ? unlock() : outputRef.current;
    if (!output) return;

    const now = performance.now();
    if (!local) {
      if (output.context.state !== 'running' || now - lastPartnerSoundAt.current < MIN_PARTNER_INTERVAL_MS) return;
      lastPartnerSoundAt.current = now;
    }

    if (output.context.state === 'running') {
      scheduleReactionSound(output.context, output.gain, sound);
    } else if (local && output.resume) {
      // Safari can finish unlocking after the first gesture. Drop stale audio.
      void output.resume.then(() => {
        if (outputRef.current !== output || output.context.state !== 'running' || document.hidden) return;
        if (performance.now() - now <= FIRST_TAP_TIMEOUT_MS) scheduleReactionSound(output.context, output.gain, sound);
      });
    }
  }, [enabled, unlock]);
}
