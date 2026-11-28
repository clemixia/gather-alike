import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import type { MovementDirection } from '../../game/types';
import Icon from '../../ui/Icon';
import '../../styles/touch-movement.css';

const DIRECTIONS = ['up', 'left', 'right', 'down'] as const;
const ACCESSIBLE_STEP_MS = 150;

function directionAtPointer(event: PointerEvent<HTMLDivElement>): MovementDirection | null {
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  const x = event.clientX - (left + width / 2);
  const y = event.clientY - (top + height / 2);
  const horizontal = Math.abs(x);
  const vertical = Math.abs(y);

  if (horizontal > width / 2 || vertical > height / 2 ||
      (horizontal < width / 6 && vertical < height / 6)) return null;

  if (horizontal > vertical) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'up' : 'down';
}

export default function TouchMovement({ onDirectionChange }: {
  onDirectionChange: (direction: MovementDirection | null) => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<number | null>(null);
  const directionRef = useRef<MovementDirection | null>(null);
  const stepTimer = useRef<number | undefined>(undefined);
  const [direction, setDirection] = useState<MovementDirection | null>(null);

  const changeDirection = useCallback((next: MovementDirection | null) => {
    if (directionRef.current === next) return;
    directionRef.current = next;
    setDirection(next);
    onDirectionChange(next);
  }, [onDirectionChange]);

  const stop = useCallback(() => {
    const pointerId = pointerRef.current;
    const pad = padRef.current;
    pointerRef.current = null;
    window.clearTimeout(stepTimer.current);
    changeDirection(null);
    if (pointerId !== null && pad?.hasPointerCapture(pointerId)) pad.releasePointerCapture(pointerId);
  }, [changeDirection]);

  useEffect(() => {
    const stopWhenHidden = () => { if (document.hidden) stop(); };
    window.addEventListener('blur', stop);
    window.addEventListener('resize', stop);
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', stopWhenHidden);
    return () => {
      window.removeEventListener('blur', stop);
      window.removeEventListener('resize', stop);
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', stopWhenHidden);
      window.clearTimeout(stepTimer.current);
      pointerRef.current = null;
      directionRef.current = null;
      onDirectionChange(null);
    };
  }, [onDirectionChange, stop]);

  function startPointer(event: PointerEvent<HTMLDivElement>) {
    if (pointerRef.current !== null || event.button !== 0) return;
    event.preventDefault();
    window.clearTimeout(stepTimer.current);
    pointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    changeDirection(directionAtPointer(event));
  }

  function finishPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerId === pointerRef.current) stop();
  }

  function takeStep(next: MovementDirection) {
    if (pointerRef.current !== null) return;
    window.clearTimeout(stepTimer.current);
    changeDirection(next);
    stepTimer.current = window.setTimeout(stop, ACCESSIBLE_STEP_MS);
  }

  return (
    <div
      ref={padRef}
      className="touch-movement"
      role="group"
      aria-label="Move character"
      onPointerDown={startPointer}
      onPointerMove={(event) => {
        if (event.pointerId === pointerRef.current) changeDirection(directionAtPointer(event));
      }}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onLostPointerCapture={finishPointer}
      onContextMenu={(event) => event.preventDefault()}
    >
      {DIRECTIONS.map((key) => (
        <button
          className={`touch-movement__key touch-movement__key--${key}`}
          key={key}
          type="button"
          aria-label={`Move ${key}`}
          data-active={direction === key}
          onClick={(event) => { if (event.detail === 0) takeStep(key); }}
        >
          <Icon name="arrowRight" size={24} />
        </button>
      ))}
      <span className="touch-movement__rest" aria-hidden="true" />
    </div>
  );
}
