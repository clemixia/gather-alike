import { memo, useEffect, useRef, useState, type MouseEvent } from 'react';
import type MainScene from '../../game/engine/MainScene';
import type { Position } from '../../game/world/callRange';
import { FRONT_DOOR, getFenceSegments, getHouseLayout, getStreetLayout } from '../../game/world/layouts';
import { getOutsideLawnBounds } from '../../game/world/outside';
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
const lawn = getOutsideLawnBounds(layout);
const { bounds, gate, entryDepth, garden } = layout.property;
const { nearSidewalk, road, farSidewalk, crosswalk } = getStreetLayout(layout);
const fenceSegments = getFenceSegments(layout);

function MiniMap({ getScene, clock, roomId }: Props) {
  const boardRef = useRef<HTMLButtonElement>(null);
  const planRef = useRef<SVGSVGElement>(null);
  const youRef = useRef<HTMLSpanElement>(null);
  const partnersRef = useRef<HTMLSpanElement>(null);
  const latestView = useRef<Snapshot['view'] | null>(null);
  const [zoom, setZoom] = useState<Snapshot['zoom'] | null>(null);

  useEffect(() => {
    const scene = getScene();
    const board = boardRef.current;
    const plan = planRef.current;
    const you = youRef.current;
    const partners = partnersRef.current;
    if (!scene || !board || !plan || !you || !partners) return;
    let previousAspect = 0;
    let previousZoom: Snapshot['zoom'] | null = null;

    const updateMap = () => {
      const snapshot = scene.getMinimapSnapshot();
      if (!snapshot || !snapshot.view.width || !snapshot.view.height) return;

      const camera = scene.cameras.main;
      const aspect = camera.width / camera.height;
      if (aspect > 0 && aspect !== previousAspect) {
        board.style.setProperty('--minimap-aspect', String(aspect));
        previousAspect = aspect;
      }

      const view = snapshot.view;
      const previousView = latestView.current;
      // Crop the floor plan to the same world coordinates as the rendered camera.
      if (!previousView || view.x !== previousView.x || view.y !== previousView.y ||
          view.width !== previousView.width || view.height !== previousView.height) {
        plan.setAttribute('viewBox', `${view.x} ${view.y} ${view.width} ${view.height}`);
        latestView.current = view;
      }

      positionMarker(you, snapshot.you, snapshot.view);
      while (partners.childElementCount > snapshot.others.length) partners.lastElementChild?.remove();
      snapshot.others.forEach((position, index) => {
        let marker = partners.children[index] as HTMLSpanElement | undefined;
        if (!marker) {
          marker = document.createElement('span');
          marker.className = 'minimap__marker minimap__marker--partner';
          partners.append(marker);
        }
        positionMarker(marker, position, snapshot.view);
      });

      const next = snapshot.zoom;
      if (next.canZoomIn !== previousZoom?.canZoomIn || next.canZoomOut !== previousZoom?.canZoomOut ||
          next.canResetZoom !== previousZoom?.canResetZoom) {
        previousZoom = next;
        setZoom(next);
      }
    };

    scene.events.on('render', updateMap);
    return () => {
      scene.events.off('render', updateMap);
      latestView.current = null;
    };
  }, [getScene]);

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    const scene = getScene();
    if (!scene || !latestView.current) return;
    if (event.detail === 0) {
      const you = scene.getMinimapSnapshot()?.you;
      if (you) scene.lookAt(you.x, you.y);
      return;
    }
    const view = latestView.current;
    const rect = event.currentTarget.getBoundingClientRect();
    scene.lookAt(
      view.x + (event.clientX - rect.left) / rect.width * view.width,
      view.y + (event.clientY - rect.top) / rect.height * view.height,
    );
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

      <button ref={boardRef} type="button" className="minimap__board"
        aria-label="Map of the current camera area. Click a point to look there." onClick={handleClick}>
        <svg ref={planRef} className="minimap__plan" aria-hidden="true"
          viewBox={`${lawn.x} ${lawn.y} ${lawn.width} ${lawn.height}`} preserveAspectRatio="none">
          <rect {...lawn} fill="#84975e" />
          <rect {...bounds} fill="#788b59" />
          <rect {...garden} fill="#577350" />
          <rect x={FRONT_DOOR.x - FRONT_DOOR.span / 2} y={FRONT_DOOR.y} width={FRONT_DOOR.span}
            height={gate.y - FRONT_DOOR.y + entryDepth} fill="#c99f82" />
          <rect {...nearSidewalk} x={lawn.x} width={lawn.width} fill="#d5c8ba" />
          <rect {...road} x={lawn.x} width={lawn.width} fill="#575b5f" />
          <rect {...farSidewalk} x={lawn.x} width={lawn.width} fill="#d5c8ba" />
          <rect {...crosswalk} fill="#efe2cc" />
          <rect x={layout.left} y={0} width={layout.width} height={layout.height} fill="#c5ad8a" />
          {layout.rooms.map((room) => (
            <rect key={room.id} {...room.bounds} fill={room.id === roomId ? 'var(--sky)' : '#eedec6'} />
          ))}
          {layout.walls.map(({ x, y, w, h }) => (
            <rect key={`${x}-${y}`} x={x - w / 2} y={y - h / 2} width={w} height={h} fill="#8b7355" />
          ))}
          {fenceSegments.map(({ x, y, w, h }) => (
            <rect key={`${x}-${y}`} x={x - w / 2} y={y - h / 2} width={w} height={h} fill="#77746c" />
          ))}
        </svg>
        <span ref={partnersRef} aria-hidden="true" />
        <span ref={youRef} className="minimap__marker minimap__marker--you" aria-hidden="true" hidden />
      </button>

      <ul className="minimap__legend" aria-label="Map legend">
        <li><span className="minimap__symbol minimap__symbol--you" aria-hidden="true" />You</li>
        <li><span className="minimap__symbol minimap__symbol--partner" aria-hidden="true" />Partner</li>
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

function positionMarker(marker: HTMLElement, position: Position, view: Snapshot['view']) {
  const x = (position.x - view.x) / view.width;
  const y = (position.y - view.y) / view.height;
  const hidden = x < 0 || x > 1 || y < 0 || y > 1;
  if (marker.hidden !== hidden) marker.hidden = hidden;
  if (hidden) return;
  const left = `${Math.round(x * 100_000) / 1_000}%`;
  const top = `${Math.round(y * 100_000) / 1_000}%`;
  if (marker.style.left !== left) marker.style.left = left;
  if (marker.style.top !== top) marker.style.top = top;
}
