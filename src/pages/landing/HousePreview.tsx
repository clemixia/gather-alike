import { useEffect, useState } from 'react';
import { CALL_RADIUS } from '../../game/world/callRange';
import { FRONT_DOOR, getHouseLayout, HOUSE_SIDE_WALL_WIDTH } from '../../game/world/layouts';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useReveal } from '../../hooks/useReveal';
import { FRAME_COUNT, idlePoseSrc, walkFrameSrc } from '../../lib/sprites';

const house = getHouseLayout('cozy-house');
const view = { x: house.left - 140, y: -36, width: house.width + 280, height: house.height + 180 };
const { garden, playground } = house.property;
const livingRoom = house.rooms.find((room) => room.id === 'living')!.bounds;
const livingRoomY = livingRoom.y + livingRoom.height / 2;

const grassDecor = [
  { tile: 1, x: 92, y: 38 }, { tile: 3, x: 153, y: 102 },
  { tile: 2, x: 111, y: 199 }, { tile: 1, x: 137, y: 223 },
  { tile: 5, x: 85, y: 323 }, { tile: 2, x: 163, y: 394 },
  { tile: 1, x: 104, y: 475 }, { tile: 4, x: 363, y: 610 },
  { tile: 2, x: 753, y: 26 }, { tile: 1, x: 793, y: 108 },
  { tile: 6, x: 726, y: 166 }, { tile: 1, x: 769, y: 259 },
  { tile: 2, x: 802, y: 288 }, { tile: 3, x: 749, y: 367 },
  { tile: 1, x: 716, y: 487 }, { tile: 5, x: 799, y: 552 },
] as const;

// Sample furniture leaves the middle of the living room clear for the two avatars.
const furniture = [
  { type: 'sharebed', x: 270, y: 151, width: 90 },
  { type: 'cabinet', x: 345, y: 112, width: 46 },
  { type: 'bed', x: 630, y: 152, width: 84 },
  { type: 'bookshelf', x: 544, y: 113, width: 43 },
  { type: 'computer', x: 568, y: 150, width: 48 },
  { type: 'refrigerator', x: 241, y: 286, width: 36 },
  { type: 'corner-counter', x: 303, y: 278, width: 80 },
  { type: 'dining-table', x: 344, y: 322, width: 64 },
  { type: 'bed', x: 604, y: 320, width: 86 },
  { type: 'cabinet', x: 664, y: 279, width: 42 },
  { type: 'sofa', x: 268, y: 441, width: 76 },
  { type: 'table', x: 331, y: 451, width: 52 },
  { type: 'sofa', x: 632, y: 441, width: 76 },
];

const yard = [
  { type: 'swings', x: playground.x + 58, y: playground.y + 77, width: 76 },
  { type: 'sandbox', x: playground.x + 119, y: playground.y + 90, width: 55 },
  { type: 'slide', x: playground.x + 174, y: playground.y + 78, width: 60 },
  { type: 'flower-bed', x: garden.x + 46, y: garden.y + 80, width: 64 },
  { type: 'vegetable-bed', x: garden.x + 119, y: garden.y + 80, width: 64 },
  { type: 'flower-bed', x: garden.x + 192, y: garden.y + 80, width: 64 },
];

const avatars = [
  { look: 'girl', name: 'You', direction: 'east', side: -1 },
  { look: 'boy', name: 'Them', direction: 'west', side: 1 },
] as const;
const WALK_DELAY_MS = 360;
const WALK_DURATION_MS = 1800;
const CALL_DELAY_MS = 900;
const PREVIEW_DURATION_MS = WALK_DELAY_MS + WALK_DURATION_MS + CALL_DELAY_MS;

function position(x: number, y: number) {
  return { left: `${(x - view.x) / view.width * 100}%`, top: `${(y - view.y) / view.height * 100}%` };
}

function rectangle(x: number, y: number, width: number, height: number) {
  return { ...position(x, y), width: `${width / view.width * 100}%`, height: `${height / view.height * 100}%` };
}

export default function HousePreview() {
  const { ref, visible } = useReveal<HTMLDivElement>();

  return (
    <div
      ref={ref}
      className={`hero-room reveal${visible ? ' is-visible' : ''}`}
      style={{ aspectRatio: `${view.width} / ${view.height}` }}
      role="img"
      aria-label="A furnished preview of Our Tiny Home. Two characters meet in the living room and their call connects."
    >
      {grassDecor.map(({ tile, x, y }) => (
        <img key={x} className="hero-room__grass" src={`/assets/grass/${tile}.png`} alt=""
          style={rectangle(x, y, 18, 18)} />
      ))}
      <span
        className="hero-room__path"
        style={rectangle(FRONT_DOOR.x - FRONT_DOOR.span / 2, house.height, FRONT_DOOR.span, view.y + view.height - house.height)}
      />
      {yard.map(({ type, x, y, width }) => (
        <img key={`${type}-${x}`} className="hero-room__item" src={`/assets/outside/${type}.png`} alt=""
          style={{ ...position(x, y), width: `${width / view.width * 100}%` }} />
      ))}
      <span
        className="hero-room__floor"
        style={{
          ...rectangle(house.left + HOUSE_SIDE_WALL_WIDTH / 2, 0, house.width - HOUSE_SIDE_WALL_WIDTH, house.height),
          backgroundSize: `${96 / (house.width - HOUSE_SIDE_WALL_WIDTH) * 100}% ${64 / house.height * 100}%`,
        }}
      />
      {house.walls.map(({ x, y, w, h }) => {
        const horizontal = w >= h;
        return (
          <span key={`${x}-${y}`} className={`hero-room__wall hero-room__wall--${horizontal ? 'horizontal' : 'vertical'}`}
            style={{
              ...rectangle(x - w / 2, y - h / 2, w, h),
              backgroundSize: horizontal ? `${32 / w * 100}% 100%` : `100% ${32 / h * 100}%`,
            }} />
        );
      })}
      {house.doorways.filter((door) => door.axis === 'y').map(({ roomId, x, y, span }) => (
        <span key={roomId} className="hero-room__room-door"
          style={rectangle(x - HOUSE_SIDE_WALL_WIDTH / 2, y - span / 2, HOUSE_SIDE_WALL_WIDTH, span)} />
      ))}
      <span className="hero-room__front-door"
        style={rectangle(FRONT_DOOR.x - FRONT_DOOR.span / 2, FRONT_DOOR.y - 64, FRONT_DOOR.span, 64)} />
      {furniture.map(({ type, x, y, width }) => (
        <img key={`${type}-${x}`} className="hero-room__item hero-room__furniture" src={`/assets/furniture/${type}/south.png`} alt=""
          style={{ ...position(x, y), width: `${width / view.width * 100}%` }} />
      ))}
      <PreviewCouple visible={visible} />
    </div>
  );
}

function PreviewCouple({ visible }: { visible: boolean }) {
  const reducedMotion = useReducedMotion();
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!visible || reducedMotion) return;
    for (const { look, direction } of avatars) {
      for (let frame = 0; frame < FRAME_COUNT; frame++) {
        const image = new Image();
        image.src = walkFrameSrc(look, direction, frame);
      }
    }
  }, [visible, reducedMotion]);

  useEffect(() => {
    if (!visible || reducedMotion) return;

    const start = performance.now();
    let animation = requestAnimationFrame(tick);

    function tick(now: number) {
      const next = Math.min(now - start, PREVIEW_DURATION_MS);
      setElapsed(next);
      if (next < PREVIEW_DURATION_MS) animation = requestAnimationFrame(tick);
    }

    return () => cancelAnimationFrame(animation);
  }, [visible, reducedMotion]);

  const walkTime = elapsed - WALK_DELAY_MS;
  const progress = reducedMotion ? 1 : Math.min(1, Math.max(0, walkTime / WALK_DURATION_MS));
  const walking = progress > 0 && progress < 1;
  const gap = CALL_RADIUS - 4 + 174 * (1 - progress);
  const connected = reducedMotion || elapsed >= PREVIEW_DURATION_MS;

  return (
    <>
      {avatars.map(({ look, name, direction, side }) => (
        <span key={look} className="hero-room__actor" style={position(FRONT_DOOR.x + side * gap / 2, livingRoomY)}>
          <span className="hero-room__name">{name}</span>
          <img className={`hero-room__sprite${walking ? ' hero-room__sprite--walking' : ''}`}
            src={walking ? walkFrameSrc(look, direction, Math.floor(walkTime / 86) % FRAME_COUNT) : idlePoseSrc(look, direction)}
            alt="" />
        </span>
      ))}
      {connected && <span className="hero-room__call"><i /> Call connected</span>}
    </>
  );
}
