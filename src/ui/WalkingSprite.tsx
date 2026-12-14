import { useEffect, useState } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useReveal } from '../hooks/useReveal';
import {
  FRAME_COUNT,
  idlePoseSrc,
  walkFrameSrc,
  type SpriteDirection,
  type SpriteLook,
} from '../lib/sprites';

interface Props {
  look: SpriteLook;
  direction?: SpriteDirection;
  /** Drive the walk frame from outside, so several sprites can step in time. */
  frame?: number;
  /** Frames per second when the sprite animates itself. Ignored if `frame` is set. */
  fps?: number;
  height?: number;
  className?: string;
}

/** The same sprite art the game uses, cycled through its walk frames. */
export default function WalkingSprite({
  look,
  direction = 'south',
  frame,
  fps = 10,
  height = 96,
  className = '',
}: Props) {
  const reducedMotion = useReducedMotion();
  const { ref, visible } = useReveal<HTMLImageElement>();
  const [ownFrame, setOwnFrame] = useState(0);
  const driven = frame !== undefined;

  useEffect(() => {
    if (!visible || reducedMotion) return;
    for (let i = 0; i < FRAME_COUNT; i++) {
      const img = new Image();
      img.src = walkFrameSrc(look, direction, i);
    }
  }, [look, direction, reducedMotion, visible]);

  useEffect(() => {
    if (!visible || reducedMotion || driven) return;
    const id = setInterval(() => setOwnFrame((f) => (f + 1) % FRAME_COUNT), 1000 / fps);
    return () => clearInterval(id);
  }, [driven, fps, reducedMotion, visible]);

  const current = driven ? frame % FRAME_COUNT : ownFrame;

  return (
    <img
      ref={ref}
      loading="lazy"
      className={`walking-sprite pixelated ${className}`.trim()}
      src={!visible || reducedMotion ? idlePoseSrc(look, direction) : walkFrameSrc(look, direction, current)}
      height={height}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
