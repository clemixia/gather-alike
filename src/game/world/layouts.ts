export interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Doorway {
  roomId: string;
  x: number;
  y: number;
  axis: 'x' | 'y';
  span: number;
}

export interface RoomZone {
  id: string;
  name: string;
  bounds: { x: number; y: number; width: number; height: number };
}

export interface FurnitureSpot {
  x: number;
  y: number;
  type: string;
}

export interface SpawnPoint {
  x: number;
  y: number;
}

export interface HouseLayout {
  id: string;
  name: string;
  left: number;
  width: number;
  height: number;
  walls: WallRect[];
  doorways: readonly Doorway[];
  yard: RoomZone;
  rooms: RoomZone[];
  furnitureSpots: FurnitureSpot[];
  spawnPoints: SpawnPoint[];
  floorColor: number;
  spawn: SpawnPoint;
  wallColor: number;
}

const HOUSE_LEFT = 200;
const HOUSE_WIDTH = 500;
const HOUSE_RIGHT = HOUSE_LEFT + HOUSE_WIDTH;
const HOUSE_HEIGHT = 720;
const WALL_HEIGHT = 64;
export const HOUSE_SIDE_WALL_WIDTH = 8;

const LEFT_POST = HOUSE_LEFT + HOUSE_SIDE_WALL_WIDTH / 2;
const RIGHT_POST = HOUSE_RIGHT - HOUSE_SIDE_WALL_WIDTH / 2;
const ROOM_LEFT = HOUSE_LEFT + 16;
const ROOM_RIGHT = HOUSE_RIGHT - 16;

export const FRONT_DOOR: Doorway = {
  roomId: 'yard',
  x: HOUSE_LEFT + HOUSE_WIDTH / 2,
  y: HOUSE_HEIGHT,
  axis: 'x',
  span: 64,
};

const FRONT_YARD: RoomZone = {
  id: FRONT_DOOR.roomId,
  name: 'Front Yard',
  bounds: { x: HOUSE_LEFT, y: HOUSE_HEIGHT, width: HOUSE_WIDTH, height: 160 },
};

function horizontalWall(left: number, right: number, y: number): WallRect {
  return { x: (left + right) / 2, y, w: right - left, h: WALL_HEIGHT };
}

const WALLS: WallRect[] = [
  horizontalWall(LEFT_POST, RIGHT_POST, 32),
  horizontalWall(LEFT_POST, FRONT_DOOR.x - FRONT_DOOR.span / 2, HOUSE_HEIGHT - WALL_HEIGHT / 2),
  horizontalWall(FRONT_DOOR.x + FRONT_DOOR.span / 2, RIGHT_POST, HOUSE_HEIGHT - WALL_HEIGHT / 2),
  { x: LEFT_POST, y: HOUSE_HEIGHT / 2, w: HOUSE_SIDE_WALL_WIDTH, h: HOUSE_HEIGHT },
  { x: RIGHT_POST, y: HOUSE_HEIGHT / 2, w: HOUSE_SIDE_WALL_WIDTH, h: HOUSE_HEIGHT },

  // Interior dividers leave the central hall open into the living room.
  horizontalWall(LEFT_POST, 396, 280),
  horizontalWall(500, RIGHT_POST, 280),
  horizontalWall(LEFT_POST, 396, 520),
  horizontalWall(500, RIGHT_POST, 520),

  // Hall left posts, from the north wall down to the living room.
  { x: 400, y: 99, w: HOUSE_SIDE_WALL_WIDTH, h: 70 },
  { x: 400, y: 256, w: HOUSE_SIDE_WALL_WIDTH, h: 112 },
  { x: 400, y: 304, w: HOUSE_SIDE_WALL_WIDTH, h: 112 },
  { x: 400, y: 496, w: HOUSE_SIDE_WALL_WIDTH, h: 112 },

  // Hall right posts.
  { x: 500, y: 99, w: HOUSE_SIDE_WALL_WIDTH, h: 70 },
  { x: 500, y: 255, w: HOUSE_SIDE_WALL_WIDTH, h: 112 },
  { x: 500, y: 313, w: HOUSE_SIDE_WALL_WIDTH, h: 92 },
  { x: 500, y: 496, w: HOUSE_SIDE_WALL_WIDTH, h: 112 },
];

// The front door leads straight from the living room into the yard.
const DOORWAYS: readonly Doorway[] = [
  { roomId: 'living', x: 450, y: 552, axis: 'x', span: 92 },
  { roomId: 'kitchen', x: 400, y: 400, axis: 'y', span: 80 },
  { roomId: 'bedroom1', x: 500, y: 400, axis: 'y', span: 80 },
  { roomId: 'shared', x: 400, y: 167, axis: 'y', span: 66 },
  { roomId: 'bedroom2', x: 500, y: 166, axis: 'y', span: 66 },
  FRONT_DOOR,
];

const ROOMS: RoomZone[] = [
  { id: 'living', name: 'Living Room', bounds: { x: ROOM_LEFT, y: 552, width: ROOM_RIGHT - ROOM_LEFT, height: 104 } },
  { id: 'kitchen', name: 'Kitchen', bounds: { x: ROOM_LEFT, y: 312, width: 364 - ROOM_LEFT, height: 176 } },
  { id: 'hall', name: 'Hall', bounds: { x: 396, y: 64, width: 104, height: 424 } },
  { id: 'bedroom1', name: 'Bedroom 1', bounds: { x: 532, y: 312, width: ROOM_RIGHT - 532, height: 176 } },
  { id: 'shared', name: 'Shared Bedroom', bounds: { x: ROOM_LEFT, y: 64, width: 364 - ROOM_LEFT, height: 184 } },
  { id: 'bedroom2', name: 'Bedroom 2', bounds: { x: 532, y: 64, width: ROOM_RIGHT - 532, height: 184 } },
];

const SPOTS: FurnitureSpot[] = [
  { x: 480, y: 610, type: 'sofa' },
  { x: 480, y: 656, type: 'computer' },
  { x: 280, y: 610, type: 'table' },
  { x: 630, y: 610, type: 'bookshelf' },
  { x: 276, y: 460, type: 'table' },
  { x: 240, y: 460, type: 'cabinet' },
  { x: 288, y: 340, type: 'table' },
  { x: 448, y: 60, type: 'chair' },
  { x: 600, y: 420, type: 'bed' },
  { x: 636, y: 470, type: 'bookshelf' },
  { x: 288, y: 160, type: 'sharebed' },
  { x: 320, y: 230, type: 'cabinet' },
  { x: 600, y: 160, type: 'bed' },
  { x: 636, y: 220, type: 'computer' },
];

const SPAWNS: SpawnPoint[] = [
  { x: 480, y: 610 },
  { x: 448, y: 420 },
  { x: 288, y: 400 },
  { x: 600, y: 400 },
  { x: 600, y: 160 },
  { x: 288, y: 160 },
];

function makeLayout(id: string, name: string, floorColor: number, wallColor: number): HouseLayout {
  return {
    id,
    name,
    left: HOUSE_LEFT,
    width: HOUSE_WIDTH,
    height: HOUSE_HEIGHT,
    walls: WALLS,
    doorways: DOORWAYS,
    yard: FRONT_YARD,
    rooms: ROOMS,
    furnitureSpots: SPOTS,
    spawnPoints: SPAWNS,
    spawn: SPAWNS[0],
    floorColor,
    wallColor,
  };
}

// The 🏠 button now switches DECOR STYLES (same structure, different tiles)
export const HOUSE_LAYOUTS: HouseLayout[] = [
  makeLayout('cozy-house', 'Cozy Style', 0xf5e6d3, 0x8b7355),
  makeLayout('modern-house', 'Modern Style', 0xe8e8e8, 0x666666),
  makeLayout('small-house', 'Warm Style', 0xfae5c3, 0xa0785a),
];

export function getHouseLayout(id: string | null): HouseLayout {
  return HOUSE_LAYOUTS.find((l) => l.id === id) ?? HOUSE_LAYOUTS[0];
}

export function getRoomAtPosition(
  layout: HouseLayout,
  x: number,
  y: number
): RoomZone | undefined {
  return layout.rooms.find(
    (r) =>
      x >= r.bounds.x &&
      x <= r.bounds.x + r.bounds.width &&
      y >= r.bounds.y &&
      y <= r.bounds.y + r.bounds.height
  );
}

// Stored furniture uses the original floor plan's coordinates.
export function mirrorHouseY(y: number): number {
  return HOUSE_HEIGHT - y;
}

export function clampFurnitureX(layout: HouseLayout, x: number, width: number): number {
  const inset = HOUSE_SIDE_WALL_WIDTH + width / 2;
  const minX = layout.left + inset;
  const maxX = layout.left + layout.width - inset;
  return minX <= maxX ? Math.min(Math.max(x, minX), maxX) : layout.left + layout.width / 2;
}

export function findFreeSpot(
  layout: HouseLayout,
  x: number,
  y: number,
  w: number,
  h: number
): { x: number; y: number } {
  // Clamp the dropped furniture inside the outer walls
  const margin = 48;
  const minY = margin + h / 2;
  const maxY = layout.height - margin - h / 2;
  return {
    x: clampFurnitureX(layout, x, w),
    y: Math.min(Math.max(y, minY), Math.max(minY, maxY)),
  };
}