import { useLayoutEffect, useRef } from 'react';
import type MainScene from '../../game/engine/MainScene';
import Icon from '../../ui/Icon';

interface FurnitureActionsProps {
  getScene: () => MainScene | null;
  onRotate: () => void;
  onDelete: () => void;
}

const GAP = 8;

export default function FurnitureActions({ getScene, onRotate, onDelete }: FurnitureActionsProps) {
  const actionsRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const scene = getScene();
    const actions = actionsRef.current;
    if (!scene || !actions) return;

    const positionActions = () => {
      const bounds = scene.getSelectedFurnitureScreenBounds();
      const shouldHide = !bounds;
      if (actions.hidden !== shouldHide) actions.hidden = shouldHide;
      if (!bounds) return;

      const width = actions.offsetWidth;
      const height = actions.offsetHeight;
      const maxX = window.innerWidth - width - GAP;
      const maxY = window.innerHeight - height - GAP;
      const right = bounds.right + GAP;
      const left = right <= maxX ? right : bounds.left - width - GAP;
      const x = Math.max(GAP, Math.min(left, maxX));
      const y = Math.max(GAP, Math.min(bounds.top, maxY));
      const transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      if (actions.style.transform !== transform) actions.style.transform = transform;
    };

    positionActions();
    scene.events.on('render', positionActions);
    return () => { scene.events.off('render', positionActions); };
  }, [getScene]);

  return (
    <div ref={actionsRef} className="furniture-actions" role="group" aria-label="Selected furniture actions" hidden>
      <button className="hud-btn" type="button" title="Rotate furniture" aria-label="Rotate furniture" onClick={onRotate}>
        <Icon name="rotate" size={17} />
      </button>
      <button className="hud-btn is-danger" type="button" title="Delete furniture" aria-label="Delete furniture" onClick={onDelete}>
        <Icon name="trash" size={17} />
      </button>
    </div>
  );
}
