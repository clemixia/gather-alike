import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { FRONT_DOOR, getFenceSegments, getHouseLayout, getRoomAtPosition, getStreetLayout, getWalkableBounds } from '../../game/world/layouts';
import type MainScene from '../../game/engine/MainScene';
import { TIME_OF_DAY_LABELS, type TimeOfDay } from '../../game/world/timeOfDay';
import Icon from '../../ui/Icon';
import '../../styles/minimap.css';

type Snapshot = NonNullable<ReturnType<MainScene['getMinimapSnapshot']>>;

interface Props {
  getScene: () => MainScene | null;
  clock?: { label: string; value: string; phase: TimeOfDay };
}

export default function MiniMap({ getScene, clock }: Props) {
  const layout = getHouseLayout(null);
  const map = getWalkableBounds(layout);
  const { bounds, gate, entryDepth, garden } = layout.property;
  const { nearSidewalk, road, farSidewalk, crosswalk } = getStreetLayout(layout);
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
      x: map.x + ((event.clientX - rect.left) / rect.width) * map.width,
      y: map.y + ((event.clientY - rect.top) / rect.height) * map.height,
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
    <aside className="minimap hud-card" aria-label="House map">
      <div className="minimap__head">
        <Icon name="map" size={15} />
        <h2 className="minimap__title">Map</h2>
        {clock && (
          <time className="minimap__clock" dateTime={clock.value}
            title={`${TIME_OF_DAY_LABELS[clock.phase]} · Device time`}>
            {clock.label}
          </time>
        )}
      </div>

      <svg
        className="minimap__board"
        viewBox={`${map.x} ${map.y} ${map.width} ${map.height}`}
        role="img"
        aria-label="House, yard, and street map. Click to look there."
        onClick={handleClick}
      >
        <rect {...bounds} fill="#788b59" />
        <rect {...garden} fill="#577350" />
        <rect
          x={FRONT_DOOR.x - FRONT_DOOR.span / 2}
          y={FRONT_DOOR.y}
          width={FRONT_DOOR.span}
          height={gate.y - FRONT_DOOR.y + entryDepth}
          fill="#c99f82"
        />
        <rect {...nearSidewalk} fill="#d5c8ba" />
        <rect {...road} fill="#575b5f" />
        <rect {...farSidewalk} fill="#d5c8ba" />
        <rect {...crosswalk} fill="#efe2cc" />
        {layout.rooms.map((room) => (
          <rect
            key={room.id}
            x={room.bounds.x}
            y={room.bounds.y}
            width={room.bounds.width}
            height={room.bounds.height}
            fill={room.id === roomId ? '#ecb3ab' : '#eedec6'}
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

        {getFenceSegments(layout).map((segment, i) => (
          <rect
            key={`fence-${i}`}
            x={segment.x - segment.w / 2}
            y={segment.y - segment.h / 2}
            width={segment.w}
            height={segment.h}
            fill="#77746c"
          />
        ))}

        {shot && (
          <rect
            x={shot.view.x}
            y={shot.view.y}
            width={shot.view.width}
            height={shot.view.height}
            className="minimap__viewport"
            strokeWidth={1.3}
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
            rx={5}
          />
        )}

        {shot?.others.map((other, i) => (
          <rect
            key={`p${i}`}
            className="minimap__partner"
            x={other.x - 15}
            y={other.y - 15}
            width={30}
            height={30}
            rx={2}
            transform={`rotate(45 ${other.x} ${other.y})`}
            strokeWidth={1.3}
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {shot && (
          <circle
            className="minimap__you"
            cx={shot.you.x}
            cy={shot.you.y}
            r={23}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      <ul className="minimap__legend" aria-label="Map legend">
        <li><span className="minimap__symbol minimap__symbol--you" aria-hidden="true" />You</li>
        <li><span className="minimap__symbol minimap__symbol--partner" aria-hidden="true" />Partner</li>
        <li><span className="minimap__symbol minimap__symbol--view" aria-hidden="true" />View</li>
      </ul>

      <div className="minimap__zoom" role="group" aria-label="World zoom">
        <button type="button" aria-label="Zoom out" title="Zoom out" disabled={!shot?.zoom.canZoomOut}
          onClick={() => getScene()?.zoomCamera('out')}>
          <span aria-hidden="true">−</span>
        </button>
        <button type="button" aria-label="Reset zoom" title="Reset zoom" disabled={!shot?.zoom.canResetZoom}
          onClick={() => getScene()?.zoomCamera('reset')}>
          <Icon name="fullscreen" size={16} />
        </button>
        <button type="button" aria-label="Zoom in" title="Zoom in" disabled={!shot?.zoom.canZoomIn}
          onClick={() => getScene()?.zoomCamera('in')}>
          <Icon name="plus" size={16} />
        </button>
      </div>
    </aside>
  );
}

function sameShot(a: Snapshot | null, b: Snapshot | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.zoom.canZoomIn === b.zoom.canZoomIn &&
    a.zoom.canZoomOut === b.zoom.canZoomOut &&
    a.zoom.canResetZoom === b.zoom.canResetZoom &&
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
