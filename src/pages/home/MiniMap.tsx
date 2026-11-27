import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { FRONT_DOOR, getHouseLayout, getRoomAtPosition } from '../../game/world/layouts';
import type MainScene from '../../game/engine/MainScene';
import '../../styles/minimap.css';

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
  const yard = layout.yard.bounds;
  const mapHeight = layout.height + yard.height;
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

  function worldFromEvent(event: MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: layout.left + ((event.clientX - rect.left) / rect.width) * layout.width,
      y: ((event.clientY - rect.top) / rect.height) * mapHeight,
    };
  }

  function handleClick(event: MouseEvent<SVGSVGElement>) {
    event.preventDefault();
    event.stopPropagation();
    const world = worldFromEvent(event);
    getScene()?.lookAt(world.x, world.y);
  }

  const roomId = shot ? getRoomAtPosition(layout, shot.you.x, shot.you.y)?.id : null;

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
        viewBox={`${layout.left} 0 ${layout.width} ${mapHeight}`}
        role="img"
        aria-label="House and yard map. Click to look there."
        onClick={handleClick}
      >
        <rect x={yard.x} y={yard.y} width={yard.width} height={yard.height} fill="#84975e" />
        <rect
          x={FRONT_DOOR.x - FRONT_DOOR.span / 2}
          y={yard.y}
          width={FRONT_DOOR.span}
          height={yard.height}
          fill="#d5ad91"
        />
        {layout.rooms.map((room) => (
          <rect
            key={room.id}
            x={room.bounds.x}
            y={room.bounds.y}
            width={room.bounds.width}
            height={room.bounds.height}
            fill={room.id === roomId ? '#ffd7de' : '#f5e6d3'}
          />
        ))}

        {layout.walls.map((wall, i) => (
          <rect
            key={`w${i}`}
            x={wall.x - wall.w / 2}
            y={wall.y - wall.h / 2}
            width={wall.w}
            height={wall.h}
            fill="#8b7355"
          />
        ))}

        {shot && (
          <rect
            x={shot.view.x}
            y={shot.view.y}
            width={shot.view.width}
            height={shot.view.height}
            fill="rgba(242, 95, 127, 0.12)"
            stroke="#f25f7f"
            strokeWidth={1.4}
            vectorEffect="non-scaling-stroke"
            rx={5}
          />
        )}

        {shot?.others.map((other, i) => (
          <circle
            key={`p${i}`}
            cx={other.x}
            cy={other.y}
            r={19}
            fill="#2e7d5b"
            stroke="#fff"
            strokeWidth={1.4}
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {shot && (
          <circle
            className="minimap__you"
            cx={shot.you.x}
            cy={shot.you.y}
            r={22}
            fill="#f25f7f"
            stroke="#fff"
            strokeWidth={1.6}
            vectorEffect="non-scaling-stroke"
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
