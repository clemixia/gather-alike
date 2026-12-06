import { memo, useEffect, useRef, useState, type MouseEvent } from 'react';
import type MainScene from '../../game/engine/MainScene';
import type { Position } from '../../game/world/callRange';
import { TIME_OF_DAY_LABELS, type TimeOfDay } from '../../game/world/timeOfDay';
import Icon from '../../ui/Icon';
import '../../styles/minimap.css';

type Snapshot = NonNullable<ReturnType<MainScene['getMinimapSnapshot']>>;

interface Props {
  getScene: () => MainScene | null;
  clock?: { label: string; value: string; phase: TimeOfDay };
}

const MAX_PREVIEW_EDGE = 320;

function MiniMap({ getScene, clock }: Props) {
  const boardRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const youRef = useRef<HTMLSpanElement>(null);
  const partnersRef = useRef<HTMLSpanElement>(null);
  const latestView = useRef<Snapshot['view'] | null>(null);
  const [zoom, setZoom] = useState<Snapshot['zoom'] | null>(null);

  useEffect(() => {
    const scene = getScene();
    const board = boardRef.current;
    const canvas = canvasRef.current;
    const you = youRef.current;
    const partners = partnersRef.current;
    const context = canvas?.getContext('2d');
    if (!scene || !board || !canvas || !context || !you || !partners) return;
    const source = scene.game.canvas;
    let sourceWidth = 0;
    let sourceHeight = 0;
    let previousZoom: Snapshot['zoom'] | null = null;

    const updateMap = () => {
      const snapshot = scene.getMinimapSnapshot();
      if (!snapshot || !source.width || !source.height || !snapshot.view.width || !snapshot.view.height) return;

      if (sourceWidth !== source.width || sourceHeight !== source.height) {
        sourceWidth = source.width;
        sourceHeight = source.height;
        const scale = Math.min(1, MAX_PREVIEW_EDGE / Math.max(sourceWidth, sourceHeight));
        canvas.width = Math.max(1, Math.round(sourceWidth * scale));
        canvas.height = Math.max(1, Math.round(sourceHeight * scale));
        context.globalCompositeOperation = 'copy';
        board.style.setProperty('--minimap-aspect', String(sourceWidth / sourceHeight));
      }

      // Copy the finished game frame at thumbnail resolution.
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      latestView.current = snapshot.view;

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

    scene.game.events.on('postrender', updateMap);
    return () => {
      scene.game.events.off('postrender', updateMap);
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
        aria-label="Current game view. Click a point to look there." onClick={handleClick}>
        <canvas ref={canvasRef} className="minimap__canvas" aria-hidden="true" />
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
