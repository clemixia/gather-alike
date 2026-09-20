import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { FRAME_COUNT, type SpriteDirection } from '../lib/sprites';
import WalkingSprite from './WalkingSprite';

/** Walk pace in px/s. Slower than the game's 200 so a small room still reads. */
const SPEED = 88;
/** Px of travel per walk frame — works out to ~12fps, same as the game. */
const STRIDE = 7.5;
/** How far behind the leader the second character marches. */
const GAP = 44;

/** The square route, as fractions of the room, traced by the characters' feet. */
const ROUTE = { left: 0.24, right: 0.74, top: 0.46, bottom: 0.8 };

interface Leg {
  from: [number, number];
  to: [number, number];
  dir: SpriteDirection;
  length: number;
}

interface Spot {
  x: number;
  y: number;
  dir: SpriteDirection;
}

/** Four corners, walked clockwise. */
function buildRoute(width: number, height: number): Leg[] {
  const left = width * ROUTE.left;
  const right = width * ROUTE.right;
  const top = height * ROUTE.top;
  const bottom = height * ROUTE.bottom;

  const corners: [number, number][] = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
  const dirs: SpriteDirection[] = ['east', 'south', 'west', 'north'];

  return corners.map((from, i) => {
    const to = corners[(i + 1) % corners.length]!;
    return {
      from,
      to,
      dir: dirs[i]!,
      length: Math.hypot(to[0] - from[0], to[1] - from[1]),
    };
  });
}

function spotAt(legs: Leg[], perimeter: number, distance: number): Spot {
  let along = perimeter > 0 ? ((distance % perimeter) + perimeter) % perimeter : 0;

  for (const leg of legs) {
    if (along <= leg.length) {
      const t = leg.length > 0 ? along / leg.length : 0;
      return {
        x: leg.from[0] + (leg.to[0] - leg.from[0]) * t,
        y: leg.from[1] + (leg.to[1] - leg.from[1]) * t,
        dir: leg.dir,
      };
    }
    along -= leg.length;
  }

  const last = legs[legs.length - 1]!;
  return { x: last.to[0], y: last.to[1], dir: last.dir };
}

function place(el: HTMLElement | null, spot: Spot): void {
  if (!el) return;
  el.style.transform = `translate3d(${spot.x}px, ${spot.y}px, 0)`;
  // Whoever is lower in the room stands in front, same as the game's Y-sorting.
  el.style.zIndex = String(10 + Math.round(spot.y));
}

interface Pose {
  frame: number;
  lead: SpriteDirection;
  trail: SpriteDirection;
}

/**
 * Two characters marching a square lap around the room, in step with each
 * other because both the position and the walk frame come from one distance.
 */
export default function MarchingCouple() {
  const reducedMotion = useReducedMotion();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const leadRef = useRef<HTMLSpanElement | null>(null);
  const trailRef = useRef<HTMLSpanElement | null>(null);
  const sizeRef = useRef({ width: 0, height: 0 });
  const [pose, setPose] = useState<Pose>({ frame: 0, lead: 'east', trail: 'east' });

  // Track the room size without restarting the walk.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;

    const measure = () => {
      sizeRef.current = { width: box.clientWidth, height: box.clientHeight };
    };
    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion) return;

    let raf = 0;
    let last = performance.now();
    let travelled = 0;

    const tick = (now: number) => {
      const dt = Math.min(now - last, 120) / 1000;
      last = now;
      travelled += SPEED * dt;

      const { width, height } = sizeRef.current;
      if (width > 0 && height > 0) {
        const legs = buildRoute(width, height);
        const perimeter = legs.reduce((sum, leg) => sum + leg.length, 0);
        const lead = spotAt(legs, perimeter, travelled);
        const trail = spotAt(legs, perimeter, travelled - GAP);

        place(leadRef.current, lead);
        place(trailRef.current, trail);

        const frame = Math.floor(travelled / STRIDE) % FRAME_COUNT;
        setPose((prev) =>
          prev.frame === frame && prev.lead === lead.dir && prev.trail === trail.dir
            ? prev
            : { frame, lead: lead.dir, trail: trail.dir }
        );
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);

  // Standing still, they simply face each other.
  if (reducedMotion) {
    return (
      <div className="march" ref={boxRef} aria-hidden="true">
        <span className="march__actor march__actor--rest-left">
          <span className="march__anchor">
            <span className="march__name">You</span>
            <WalkingSprite look="girl" direction="east" height={70} />
          </span>
        </span>
        <span className="march__actor march__actor--rest-right">
          <span className="march__anchor">
            <span className="march__name">Them</span>
            <WalkingSprite look="boy" direction="west" height={70} />
          </span>
        </span>
      </div>
    );
  }

  return (
    <div className="march" ref={boxRef} aria-hidden="true">
      <span className="march__actor" ref={trailRef}>
        <span className="march__anchor">
          <span className="march__name">Them</span>
          <WalkingSprite look="boy" direction={pose.trail} frame={pose.frame} height={70} />
        </span>
      </span>

      <span className="march__actor" ref={leadRef}>
        <span className="march__anchor">
          <span className="march__name">You</span>
          <WalkingSprite look="girl" direction={pose.lead} frame={pose.frame} height={70} />
        </span>
      </span>
    </div>
  );
}
