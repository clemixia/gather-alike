import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { getHouseLayout } from '../../game/world/layouts';
import type MainScene from '../../game/engine/MainScene';
import '../../styles/minimap.css';

const MAP_W = 200;
const MAP_H = 150;

interface Marker {
  x: number;
  y: number;
}

interface Snapshot {
  you: Marker;
  others: Marker[];
  view: { x: number; y: number; width: number; height: number };
}

interface Props {
  getScene: () => MainScene | null;
}

export default function MiniMap({ getScene }: Props) {
  const layout = getHouseLayout(null);
  const [shot, setShot] = useState<Snapshot | null>(null);
  const getSceneRef = useRef(getScene);

  useEffect(() => {
    getSceneRef.current = getScene;
  }, [getScene]);

  useEffect(() => {
    let raf = 0;
    let last = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 80) return;
      last = now;

      const next = getSceneRef.current()?.getMinimapSnapshot() ?? null;
      setShot((prev) => (sameShot(prev, next) ? prev : next));
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const sx = MAP_W / layout.width;
  const sy = MAP_H / layout.height;

  function worldFromEvent(event: MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * layout.width,
      y: ((event.clientY - rect.top) / rect.height) * layout.height,
    };
  }

  function handleClick(event: MouseEvent<SVGSVGElement>) {
    event.preventDefault();
    event.stopPropagation();
    const world = worldFromEvent(event);
    getScene()?.lookAt(world.x, world.y);
  }

  const roomId = shot
    ? layout.rooms.find(
        (room) =>
          shot.you.x >= room.bounds.x &&
          shot.you.x <= room.bounds.x + room.bounds.width &&
          shot.you.y >= room.bounds.y &&
          shot.you.y <= room.bounds.y + room.bounds.height
      )?.id
    : null;

  return (
    <aside className="minimap" aria-label="House map">
      <div className="minimap__head">
        <span className="minimap__title">Map</span>
        <span className="minimap__legend">
          <span className="minimap__key">
            <span className="minimap__dot minimap__dot--you" />
            You
          </span>
          <span className="minimap__key">
            <span className="minimap__dot minimap__dot--them" />
            Them
          </span>
        </span>
      </div>

      <svg
        className="minimap__board"
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        role="img"
        aria-label="Floor plan. Click a room to look there."
        onClick={handleClick}
      >
        {layout.rooms.map((room) => (
          <rect
            key={room.id}
            x={room.bounds.x * sx}
            y={room.bounds.y * sy}
            width={room.bounds.width * sx}
            height={room.bounds.height * sy}
            fill={room.id === roomId ? '#ffd7de' : '#f5e6d3'}
          />
        ))}

        {layout.walls.map((wall, i) => (
          <rect
            key={`w${i}`}
            x={(wall.x - wall.w / 2) * sx}
            y={(wall.y - wall.h / 2) * sy}
            width={wall.w * sx}
            height={wall.h * sy}
            fill="#8b7355"
          />
        ))}

        {shot && (
          <rect
            x={shot.view.x * sx}
            y={shot.view.y * sy}
            width={shot.view.width * sx}
            height={shot.view.height * sy}
            fill="rgba(242, 95, 127, 0.12)"
            stroke="#f25f7f"
            strokeWidth={1.4}
            rx={1}
          />
        )}

        {shot?.others.map((other, i) => (
          <circle
            key={`p${i}`}
            cx={other.x * sx}
            cy={other.y * sy}
            r={4}
            fill="#2e7d5b"
            stroke="#fff"
            strokeWidth={1.4}
          />
        ))}

        {shot && (
          <circle
            className="minimap__you"
            cx={shot.you.x * sx}
            cy={shot.you.y * sy}
            r={4.5}
            fill="#f25f7f"
            stroke="#fff"
            strokeWidth={1.6}
          />
        )}
      </svg>
    </aside>
  );
}

function sameShot(a: Snapshot | null, b: Snapshot | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    near(a.you.x, b.you.x) &&
    near(a.you.y, b.you.y) &&
    near(a.view.x, b.view.x) &&
    near(a.view.y, b.view.y) &&
    near(a.view.width, b.view.width) &&
    near(a.view.height, b.view.height) &&
    a.others.length === b.others.length &&
    a.others.every((p, i) => near(p.x, b.others[i]!.x) && near(p.y, b.others[i]!.y))
  );
}

function near(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.6;
}
