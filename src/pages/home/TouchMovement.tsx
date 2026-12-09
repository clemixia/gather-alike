import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import type { MovementDirection } from '../../game/types';
import Icon from '../../ui/Icon';
import '../../styles/touch-movement.css';

const DIRECTIONS = ['up', 'left', 'right', 'down'] as const;
const ACCESSIBLE_STEP_MS = 150;
const DOUBLE_TAP_MS = 320;

interface Steering {
  direction: MovementDirection | null;
  running: boolean;
}

interface SteeringPress {
  pointerId: number;
  startedAt: number;
  tapDirection: MovementDirection | null;
  running: boolean;
}

const STOPPED: Steering = { direction: null, running: false };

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
  onDirectionChange: (direction: MovementDirection | null, running: boolean) => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const pressRef = useRef<SteeringPress | null>(null);
  const lastTap = useRef<{ direction: MovementDirection; endedAt: number } | null>(null);
  const steeringRef = useRef(STOPPED);
  const stepTimer = useRef<number | undefined>(undefined);
  const [steering, setSteering] = useState(STOPPED);

  const steer = useCallback((direction: MovementDirection | null, running = false) => {
    if (steeringRef.current.direction === direction && steeringRef.current.running === running) return;
    const next = { direction, running };
    steeringRef.current = next;
    setSteering(next);
    onDirectionChange(direction, running);
  }, [onDirectionChange]);

  const stop = useCallback(() => {
    const press = pressRef.current;
    const pad = padRef.current;
    pressRef.current = null;
    lastTap.current = null;
    window.clearTimeout(stepTimer.current);
    steer(null);
    if (press && pad?.hasPointerCapture(press.pointerId)) pad.releasePointerCapture(press.pointerId);
  }, [steer]);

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
      pressRef.current = null;
      lastTap.current = null;
      steeringRef.current = STOPPED;
      onDirectionChange(null, false);
    };
  }, [onDirectionChange, stop]);

  function startPointer(event: PointerEvent<HTMLDivElement>) {
    if (pressRef.current || event.button !== 0) return;
    event.preventDefault();
    // A press on the pad returns control to the game after using a slider.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.clearTimeout(stepTimer.current);
    const direction = directionAtPointer(event);
    const previous = lastTap.current;
    const running = previous !== null && previous.direction === direction &&
      event.timeStamp - previous.endedAt <= DOUBLE_TAP_MS;
    lastTap.current = null;
    pressRef.current = {
      pointerId: event.pointerId, startedAt: event.timeStamp, tapDirection: direction, running,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    steer(direction, running);
  }

  function movePointer(event: PointerEvent<HTMLDivElement>) {
    const press = pressRef.current;
    if (!press || press.pointerId !== event.pointerId) return;
    const direction = directionAtPointer(event);
    if (direction !== press.tapDirection) press.tapDirection = null;
    steer(direction, press.running);
  }

  function releasePointer(event: PointerEvent<HTMLDivElement>) {
    const press = pressRef.current;
    if (!press || press.pointerId !== event.pointerId) return;
    stop();
    if (!press.running && press.tapDirection && directionAtPointer(event) === press.tapDirection &&
        event.timeStamp - press.startedAt <= DOUBLE_TAP_MS) {
      lastTap.current = { direction: press.tapDirection, endedAt: event.timeStamp };
    }
  }

  function cancelPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerId === pressRef.current?.pointerId) stop();
  }

  function takeStep(next: MovementDirection) {
    if (pressRef.current) return;
    window.clearTimeout(stepTimer.current);
    lastTap.current = null;
    steer(next);
    stepTimer.current = window.setTimeout(stop, ACCESSIBLE_STEP_MS);
  }

  return (
    <div
      ref={padRef}
      className="touch-movement"
      role="group"
      aria-label="Move character"
      aria-description="Tap a direction twice and hold the second tap to run. Slide to steer and lift your finger to stop."
      data-running={steering.running}
      onPointerDown={startPointer}
      onPointerMove={movePointer}
      onPointerUp={releasePointer}
      onPointerCancel={cancelPointer}
      onLostPointerCapture={cancelPointer}
      onContextMenu={(event) => event.preventDefault()}
    >
      {DIRECTIONS.map((key) => (
        <button
          className={`touch-movement__key touch-movement__key--${key}`}
          key={key}
          type="button"
          aria-label={`Move ${key}`}
          data-active={steering.direction === key}
          onClick={(event) => { if (event.detail === 0) takeStep(key); }}
        >
          <Icon name="arrowRight" size={24} />
        </button>
      ))}
      <span className="touch-movement__rest" aria-hidden="true" />
    </div>
  );
}
