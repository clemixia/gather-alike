import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Icon from '../../ui/Icon';

const MUSIC_URL = `${import.meta.env.BASE_URL}assets/audio/morning-rain.mp3`;
const VOLUME_KEY = 'our-tiny-home:study-music-volume';
const DEFAULT_VOLUME = 25;

function readVolume() {
  try {
    const saved = Number.parseInt(localStorage.getItem(VOLUME_KEY) ?? '', 10);
    if (saved >= 0 && saved <= 100) return saved;
  } catch {
    // Use the default when storage is unavailable.
  }
  return DEFAULT_VOLUME;
}

interface StudyMusicProps {
  callActive: boolean;
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
}

export default function StudyMusic({ callActive, sidebarCollapsed, onExpandSidebar }: StudyMusicProps) {
  const panelId = useId();
  const audioRef = useRef<HTMLAudioElement>(null);
  const outputRef = useRef<{ context: AudioContext; gain: GainNode } | null>(null);
  const requestRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [volume, setVolume] = useState(readVolume);
  const [error, setError] = useState<string | null>(null);
  const expanded = open && !sidebarCollapsed;

  const pause = useCallback((audio = audioRef.current) => {
    requestRef.current++;
    audio?.pause();
  }, []);

  const play = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    const request = ++requestRef.current;
    const context = outputRef.current?.context;
    try {
      if (audio.error) audio.load();
      await Promise.all([
        context && context.state !== 'running' ? context.resume() : undefined,
        audio.play(),
      ]);
    } catch (cause) {
      if (request !== requestRef.current) return;
      audio.pause();
      setEnabled(false);
      setError(cause instanceof DOMException && cause.name === 'NotAllowedError'
        ? 'Press Play to resume music.'
        : 'Couldn’t play Morning rain. Press Play to try again.');
    }
  }, []);

  useEffect(() => {
    if (callActive) {
      pause();
    } else if (enabled && audioRef.current?.paused) {
      void play();
    }
  }, [callActive, enabled, pause, play]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      pause(audio);
      const output = outputRef.current;
      outputRef.current = null;
      if (output) void output.context.close().catch(() => undefined);
    };
  }, [pause]);

  function togglePlayback() {
    setError(null);
    if (enabled) {
      pause();
      setEnabled(false);
      return;
    }
    const audio = audioRef.current;
    if (callActive || !audio) return;

    if (!outputRef.current && window.AudioContext) {
      // Use a gain node so the slider also controls output on iOS.
      let context: AudioContext | undefined;
      try {
        context = new AudioContext();
        const gain = context.createGain();
        gain.gain.value = volume / 100;
        context.createMediaElementSource(audio).connect(gain).connect(context.destination);
        outputRef.current = { context, gain };
      } catch {
        if (context) void context.close().catch(() => undefined);
        setError('Couldn’t start the music player.');
        return;
      }
    } else if (!outputRef.current) {
      audio.volume = volume / 100;
    }
    setEnabled(true);
    void play();
  }

  function changeVolume(value: number) {
    setVolume(value);
    const output = outputRef.current;
    if (output) output.gain.gain.value = value / 100;
    else if (audioRef.current) audioRef.current.volume = value / 100;
    try {
      localStorage.setItem(VOLUME_KEY, String(value));
    } catch {
      // Volume still applies for this visit.
    }
  }

  const playbackLabel = enabled
    ? (callActive ? 'Keep music paused after call' : 'Pause study lo-fi')
    : 'Play study lo-fi';

  return (
    <>
      <button
        className="hud-sidebar__action"
        type="button"
        title="Study lo-fi"
        aria-label="Study lo-fi"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => {
          if (sidebarCollapsed) onExpandSidebar();
          setOpen(!expanded);
        }}
      >
        <Icon name="music" size={17} />
        <span className="hud-sidebar__label">Study lo-fi</span>
      </button>
      <section id={panelId} className="hud-study-music" aria-label="Study lo-fi player" hidden={!expanded}>
        <div className="hud-study-music__track">
          <button
            className="hud-btn hud-study-music__play"
            type="button"
            title={playbackLabel}
            aria-label={playbackLabel}
            disabled={callActive && !enabled}
            onClick={togglePlayback}
          >
            <Icon name={enabled ? 'pause' : 'play'} size={17} />
          </button>
          <div>
            <p className="hud-study-music__title">Morning rain</p>
            <a className="hud-study-music__credit" href="https://opengameart.org/content/lofi-compilation"
              target="_blank" rel="noreferrer">TAD · CC0</a>
          </div>
        </div>
        <label className="hud-study-music__volume">
          Music volume
          <span aria-hidden="true">{volume}%</span>
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            aria-valuetext={`${volume}%`}
            onChange={(event) => changeVolume(event.currentTarget.valueAsNumber)}
            onKeyDown={(event) => event.stopPropagation()}
          />
        </label>
        <p className="hud-study-music__status" role="status" hidden={!error && !callActive}>
          {error ?? (enabled ? 'Paused for call' : 'Available after call')}
        </p>
      </section>
      <audio
        ref={audioRef}
        src={MUSIC_URL}
        preload="none"
        loop
        onError={() => {
          pause();
          setEnabled(false);
          setError('Couldn’t load Morning rain. Press Play to try again.');
        }}
      />
    </>
  );
}
