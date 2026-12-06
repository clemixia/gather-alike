import { memo, useEffect, useRef, useState, type MouseEvent } from 'react';
import { FRONT_DOOR, getFenceSegments, getHouseLayout, getStreetLayout, getWalkableBounds } from '../../game/world/layouts';
import type MainScene from '../../game/engine/MainScene';
import { TIME_OF_DAY_LABELS, type TimeOfDay } from '../../game/world/timeOfDay';
import Icon from '../../ui/Icon';
import '../../styles/minimap.css';

type Snapshot = NonNullable<ReturnType<MainScene['getMinimapSnapshot']>>;

interface Props {
  getScene: () => MainScene | null;
  clock?: { label: string; value: string; phase: TimeOfDay };
  roomId?: string;
}

const layout = getHouseLayout(null);
const map = getWalkableBounds(layout);
const { bounds, gate, entryDepth, garden } = layout.property;
const { nearSidewalk, road, farSidewalk, crosswalk } = getStreetLayout(layout);
const fenceSegments = getFenceSegments(layout);

function MiniMap({ getScene, clock, roomId }: Props) {
  const viewRef = useRef<SVGRectElement>(null);
  const youRef = useRef<SVGCircleElement>(null);
  const partnersRef = useRef<SVGGElement>(null);
  const [zoom, setZoom] = useState<Snapshot['zoom'] | null>(null);

  useEffect(() => {
    const scene = getScene();
    const view = viewRef.current;
    const you = youRef.current;
    const partners = partnersRef.current;
    if (!scene || !view || !you || !partners) return;
    let previousZoom: Snapshot['zoom'] | null = null;

    const updateMap = () => {
      const snapshot = scene.getMinimapSnapshot();
      if (!snapshot) return;

      // The camera's worldView is current after render. Only the moving SVG
      // markers need frame updates; the map and its controls stay in React.
      setSvgAttributes(view, snapshot.view);
      setSvgAttributes(you, { cx: snapshot.you.x, cy: snapshot.you.y });
      while (partners.childElementCount > snapshot.others.length) partners.lastElementChild?.remove();
      snapshot.others.forEach((position, index) => {
        let marker = partners.children[index];
        if (!marker) {
          marker = document.createElementNS(partners.namespaceURI, 'rect');
          setSvgAttributes(marker, {
            class: 'minimap__partner', x: -15, y: -15, width: 30, height: 30,
            rx: 2, 'stroke-width': 1.3, 'vector-effect': 'non-scaling-stroke',
          });
          partners.append(marker);
        }
        setSvgAttributes(marker, { transform: `translate(${position.x} ${position.y}) rotate(45)` });
      });
      const next = snapshot.zoom;
      if (next.canZoomIn !== previousZoom?.canZoomIn || next.canZoomOut !== previousZoom?.canZoomOut ||
          next.canResetZoom !== previousZoom?.canResetZoom) {
        previousZoom = next;
        setZoom(next);
      }
    };

    updateMap();
    scene.events.on('render', updateMap);
    return () => { scene.events.off('render', updateMap); };
  }, [getScene]);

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

        {fenceSegments.map((segment, i) => (
          <rect
            key={`fence-${i}`}
            x={segment.x - segment.w / 2}
            y={segment.y - segment.h / 2}
            width={segment.w}
            height={segment.h}
            fill="#77746c"
          />
        ))}

        <rect
          ref={viewRef}
          className="minimap__viewport"
          strokeWidth={1.3}
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
          rx={5}
        />
        <g ref={partnersRef} />
        <circle
          ref={youRef}
          className="minimap__you"
          r={23}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      <ul className="minimap__legend" aria-label="Map legend">
        <li><span className="minimap__symbol minimap__symbol--you" aria-hidden="true" />You</li>
        <li><span className="minimap__symbol minimap__symbol--partner" aria-hidden="true" />Partner</li>
        <li><span className="minimap__symbol minimap__symbol--view" aria-hidden="true" />View</li>
      </ul>

      <div className="minimap__zoom" role="group" aria-label="World zoom">
        <button type="button" aria-label="Zoom out" title="Zoom out" disabled={!zoom?.canZoomOut}
          onClick={() => getScene()?.zoomCamera('out')}>
          <span aria-hidden="true">−</span>
        </button>
        <button type="button" aria-label="Reset zoom" title="Reset zoom" disabled={!zoom?.canResetZoom}
          onClick={() => getScene()?.zoomCamera('reset')}>
          <Icon name="fullscreen" size={16} />
        </button>
        <button type="button" aria-label="Zoom in" title="Zoom in" disabled={!zoom?.canZoomIn}
          onClick={() => getScene()?.zoomCamera('in')}>
          <Icon name="plus" size={16} />
        </button>
      </div>
    </aside>
  );
}

export default memo(MiniMap);

function setSvgAttributes(element: Element, attributes: Record<string, string | number>) {
  for (const [name, value] of Object.entries(attributes)) {
    const next = String(value);
    if (element.getAttribute(name) !== next) element.setAttribute(name, next);
  }
}
