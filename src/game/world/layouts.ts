import { getRoomAtPosition as getRoomByBounds, getRoomInLightingArea, type Room } from './rooms';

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
  swing?: 'left' | 'right';
}

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type RoomZone = Room;

interface PropertyLayout {
  bounds: Area;
  gate: Doorway;
  entryDepth: number;
  playground: Area;
  garden: Area;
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
  property: PropertyLayout;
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
const HOUSE_HEIGHT = 520;
const WALL_HEIGHT = 64;
export const HOUSE_SIDE_WALL_WIDTH = 8;

const LEFT_POST = HOUSE_LEFT + HOUSE_SIDE_WALL_WIDTH / 2;
const RIGHT_POST = HOUSE_RIGHT - HOUSE_SIDE_WALL_WIDTH / 2;
const ROOM_LEFT = HOUSE_LEFT + 16;
const ROOM_RIGHT = HOUSE_RIGHT - 16;
const HALL_LEFT = 400;
const HALL_RIGHT = 500;
const LEFT_DIVIDER_END = HALL_LEFT - HOUSE_SIDE_WALL_WIDTH / 2;

export const FRONT_DOOR: Doorway = {
  roomId: 'yard',
  x: HOUSE_LEFT + HOUSE_WIDTH / 2,
  y: HOUSE_HEIGHT,
  axis: 'x',
  span: 64,
};

const PROPERTY_WIDTH = 832;
const BACK_YARD_DEPTH = 90;
const FRONT_YARD_DEPTH = 160;
const PROPERTY_BOUNDS = {
  x: FRONT_DOOR.x - PROPERTY_WIDTH / 2,
  y: -BACK_YARD_DEPTH,
  width: PROPERTY_WIDTH,
  height: BACK_YARD_DEPTH + HOUSE_HEIGHT + FRONT_YARD_DEPTH,
};

export const FRONT_GATE: Doorway = {
  roomId: 'gate',
  x: FRONT_DOOR.x,
  y: PROPERTY_BOUNDS.y + PROPERTY_BOUNDS.height,
  axis: 'x',
  span: FRONT_DOOR.span,
};

const PROPERTY: PropertyLayout = {
  bounds: PROPERTY_BOUNDS,
  gate: FRONT_GATE,
  entryDepth: 188,
  playground: { x: 104, y: HOUSE_HEIGHT + 17, width: 238, height: 126 },
  garden: { x: 558, y: HOUSE_HEIGHT + 17, width: 238, height: 126 },
};

const FRONT_YARD: RoomZone = {
  id: FRONT_DOOR.roomId,
  name: 'Front Yard',
  bounds: {
    x: PROPERTY_BOUNDS.x,
    y: HOUSE_HEIGHT,
    width: PROPERTY_BOUNDS.width,
    height: FRONT_GATE.y - HOUSE_HEIGHT,
  },
};

export const ROAD_LANE_COUNT = 4;
export const ROAD_LANE_WIDTH = 72;
export const ROAD_SHOULDER = 12;
const SIDEWALK_WIDTH = 42;
export const STREET_VERGE_WIDTH = 32;

export function getStreetLayout(layout: HouseLayout) {
  const { bounds, gate, entryDepth } = layout.property;
  const nearSidewalk = {
    x: bounds.x, y: gate.y + entryDepth, width: bounds.width, height: SIDEWALK_WIDTH,
  };
  const road = {
    ...nearSidewalk,
    y: nearSidewalk.y + nearSidewalk.height,
    height: ROAD_LANE_COUNT * ROAD_LANE_WIDTH + ROAD_SHOULDER * 2,
  };
  const farSidewalk = { ...nearSidewalk, y: road.y + road.height };
  const crosswalk = { ...road, x: gate.x - gate.span / 2, width: gate.span };
  return { nearSidewalk, road, farSidewalk, crosswalk };
}

export function getWalkableBounds(layout: HouseLayout): Area {
  const { bounds } = layout.property;
  const { farSidewalk } = getStreetLayout(layout);
  const bottom = farSidewalk.y + farSidewalk.height + STREET_VERGE_WIDTH / 2;
  return { ...bounds, height: bottom - bounds.y };
}

export function getFenceSegments(layout: HouseLayout): WallRect[] {
  const { bounds, gate } = layout.property;
  const { x: left, y: top, width, height } = bounds;
  const right = left + width;
  const bottom = top + height;
  const openingLeft = gate.x - gate.span / 2;
  const openingRight = gate.x + gate.span / 2;
  const thickness = 10;

  return [
    { x: left + width / 2, y: top, w: width, h: thickness },
    { x: left, y: top + height / 2, w: thickness, h: height },
    { x: right, y: top + height / 2, w: thickness, h: height },
    { x: (left + openingLeft) / 2, y: bottom, w: openingLeft - left, h: thickness },
    { x: (openingRight + right) / 2, y: bottom, w: right - openingRight, h: thickness },
  ];
}

function horizontalWall(left: number, right: number, y: number): WallRect {
  return { x: (left + right) / 2, y, w: right - left, h: WALL_HEIGHT };
}

const UPPER_DIVIDER = 160;
const LOWER_DIVIDER = 330;
const MIDDLE_ROOM_TOP = UPPER_DIVIDER + WALL_HEIGHT;
const LIVING_ROOM_TOP = LOWER_DIVIDER + WALL_HEIGHT;
const UPPER_DOOR_Y = (WALL_HEIGHT + UPPER_DIVIDER) / 2;
const MIDDLE_DOOR_Y = (MIDDLE_ROOM_TOP + LOWER_DIVIDER) / 2;
const UPPER_DOOR_SPAN = 66;
const MIDDLE_DOOR_SPAN = 80;

function hallPosts(x: number): WallRect[] {
  const post = (top: number, bottom: number): WallRect => ({
    x, y: (top + bottom) / 2, w: HOUSE_SIDE_WALL_WIDTH, h: bottom - top,
  });
  return [
    post(0, UPPER_DOOR_Y - UPPER_DOOR_SPAN / 2),
    post(UPPER_DOOR_Y + UPPER_DOOR_SPAN / 2, MIDDLE_DOOR_Y - MIDDLE_DOOR_SPAN / 2),
    post(MIDDLE_DOOR_Y + MIDDLE_DOOR_SPAN / 2, LIVING_ROOM_TOP),
  ];
}

const WALLS: WallRect[] = [
  horizontalWall(LEFT_POST, RIGHT_POST, WALL_HEIGHT / 2),
  horizontalWall(LEFT_POST, FRONT_DOOR.x - FRONT_DOOR.span / 2, HOUSE_HEIGHT - WALL_HEIGHT / 2),
  horizontalWall(FRONT_DOOR.x + FRONT_DOOR.span / 2, RIGHT_POST, HOUSE_HEIGHT - WALL_HEIGHT / 2),
  { x: LEFT_POST, y: HOUSE_HEIGHT / 2, w: HOUSE_SIDE_WALL_WIDTH, h: HOUSE_HEIGHT },
  { x: RIGHT_POST, y: HOUSE_HEIGHT / 2, w: HOUSE_SIDE_WALL_WIDTH, h: HOUSE_HEIGHT },

  horizontalWall(LEFT_POST, LEFT_DIVIDER_END, UPPER_DIVIDER + WALL_HEIGHT / 2),
  horizontalWall(HALL_RIGHT, RIGHT_POST, UPPER_DIVIDER + WALL_HEIGHT / 2),
  horizontalWall(LEFT_POST, LEFT_DIVIDER_END, LOWER_DIVIDER + WALL_HEIGHT / 2),
  horizontalWall(HALL_RIGHT, RIGHT_POST, LOWER_DIVIDER + WALL_HEIGHT / 2),
  ...hallPosts(HALL_LEFT),
  ...hallPosts(HALL_RIGHT),
];

const DOORWAYS: readonly Doorway[] = [
  { roomId: 'kitchen', x: HALL_LEFT, y: MIDDLE_DOOR_Y, axis: 'y', span: MIDDLE_DOOR_SPAN, swing: 'left' },
  { roomId: 'bedroom1', x: HALL_RIGHT, y: MIDDLE_DOOR_Y, axis: 'y', span: MIDDLE_DOOR_SPAN, swing: 'right' },
  { roomId: 'shared', x: HALL_LEFT, y: UPPER_DOOR_Y, axis: 'y', span: UPPER_DOOR_SPAN, swing: 'left' },
  { roomId: 'bedroom2', x: HALL_RIGHT, y: UPPER_DOOR_Y, axis: 'y', span: UPPER_DOOR_SPAN, swing: 'right' },
  FRONT_DOOR,
];

function roomLightingArea(left: number, right: number, top: number, bottom: number): Area {
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// Lighting includes each room's visible walls. The areas meet at the doors
// and wall edges so the house is covered without gaps.
const ROOMS: RoomZone[] = [
  { id: 'living', name: 'Living Room', bounds: {
    x: ROOM_LEFT, y: LIVING_ROOM_TOP, width: ROOM_RIGHT - ROOM_LEFT, height: HOUSE_HEIGHT - WALL_HEIGHT - LIVING_ROOM_TOP,
  }, lightingAreas: [
    roomLightingArea(HOUSE_LEFT, HALL_LEFT, LOWER_DIVIDER, LIVING_ROOM_TOP),
    roomLightingArea(HALL_RIGHT, HOUSE_RIGHT, LOWER_DIVIDER, LIVING_ROOM_TOP),
    roomLightingArea(HOUSE_LEFT, HOUSE_RIGHT, LIVING_ROOM_TOP, HOUSE_HEIGHT),
  ] },
  { id: 'kitchen', name: 'Kitchen', bounds: {
    x: ROOM_LEFT, y: MIDDLE_ROOM_TOP, width: 364 - ROOM_LEFT, height: LOWER_DIVIDER - MIDDLE_ROOM_TOP,
  }, lightingAreas: [roomLightingArea(HOUSE_LEFT, HALL_LEFT, UPPER_DIVIDER, LOWER_DIVIDER)] },
  { id: 'hall', name: 'Hall', bounds: {
    x: LEFT_DIVIDER_END, y: WALL_HEIGHT, width: HALL_RIGHT - LEFT_DIVIDER_END, height: LOWER_DIVIDER - WALL_HEIGHT,
  }, lightingAreas: [roomLightingArea(HALL_LEFT, HALL_RIGHT, 0, LIVING_ROOM_TOP)] },
  { id: 'bedroom1', name: 'Bedroom 1', bounds: {
    x: 532, y: MIDDLE_ROOM_TOP, width: ROOM_RIGHT - 532, height: LOWER_DIVIDER - MIDDLE_ROOM_TOP,
  }, lightingAreas: [roomLightingArea(HALL_RIGHT, HOUSE_RIGHT, UPPER_DIVIDER, LOWER_DIVIDER)] },
  { id: 'shared', name: 'Shared Bedroom', bounds: {
    x: ROOM_LEFT, y: WALL_HEIGHT, width: 364 - ROOM_LEFT, height: UPPER_DIVIDER - WALL_HEIGHT,
  }, lightingAreas: [roomLightingArea(HOUSE_LEFT, HALL_LEFT, 0, UPPER_DIVIDER)] },
  { id: 'bedroom2', name: 'Bedroom 2', bounds: {
    x: 532, y: WALL_HEIGHT, width: ROOM_RIGHT - 532, height: UPPER_DIVIDER - WALL_HEIGHT,
  }, lightingAreas: [roomLightingArea(HALL_RIGHT, HOUSE_RIGHT, 0, UPPER_DIVIDER)] },
];

const SPOTS: FurnitureSpot[] = [
  { x: 480, y: 428, type: 'sofa' },
  { x: 480, y: 450, type: 'computer' },
  { x: 280, y: 428, type: 'table' },
  { x: 630, y: 428, type: 'bookshelf' },
  { x: 276, y: 312, type: 'table' },
  { x: 240, y: 312, type: 'cabinet' },
  { x: 288, y: 240, type: 'table' },
  { x: 448, y: 76, type: 'chair' },
  { x: 600, y: 288, type: 'bed' },
  { x: 636, y: 318, type: 'bookshelf' },
  { x: 288, y: 114, type: 'sharebed' },
  { x: 320, y: 150, type: 'cabinet' },
  { x: 600, y: 114, type: 'bed' },
  { x: 636, y: 144, type: 'computer' },
];

const SPAWNS: SpawnPoint[] = [
  { x: 480, y: 428 },
  { x: 448, y: 288 },
  { x: 288, y: 278 },
  { x: 600, y: 278 },
  { x: 600, y: 114 },
  { x: 288, y: 114 },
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
    property: PROPERTY,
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
  return getRoomInLightingArea(x, y, layout.rooms) ?? getRoomByBounds(x, y, layout.rooms) ?? undefined;
}

// Furniture remains stored in the unflipped 720px floor plan. Map each room
// band separately so its contents follow the corresponding room when resized.
const ORIGINAL_HOUSE_HEIGHT = 720;
const FURNITURE_Y_BOUNDARIES = [
  { previous: 0, current: 0 },
  { previous: 64, current: WALL_HEIGHT },
  { previous: 248, current: UPPER_DIVIDER },
  { previous: 312, current: MIDDLE_ROOM_TOP },
  { previous: 488, current: LOWER_DIVIDER },
  { previous: 552, current: LIVING_ROOM_TOP },
  { previous: 656, current: HOUSE_HEIGHT - WALL_HEIGHT },
  { previous: ORIGINAL_HOUSE_HEIGHT, current: HOUSE_HEIGHT },
];

type FurnitureYAxis = 'previous' | 'current';

function mapFurnitureY(y: number, from: FurnitureYAxis, to: FurnitureYAxis): number {
  let end = 1;
  while (end < FURNITURE_Y_BOUNDARIES.length - 1 && y > FURNITURE_Y_BOUNDARIES[end][from]) {
    end++;
  }
  const a = FURNITURE_Y_BOUNDARIES[end - 1];
  const b = FURNITURE_Y_BOUNDARIES[end];
  return a[to] + (y - a[from]) * (b[to] - a[to]) / (b[from] - a[from]);
}

export function furnitureYFromStorage(y: number): number {
  return mapFurnitureY(ORIGINAL_HOUSE_HEIGHT - y, 'previous', 'current');
}

export function furnitureYToStorage(y: number): number {
  return ORIGINAL_HOUSE_HEIGHT - mapFurnitureY(y, 'current', 'previous');
}

export function clampFurnitureX(layout: HouseLayout, x: number, width: number): number {
  const inset = HOUSE_SIDE_WALL_WIDTH + width / 2;
  const minX = layout.left + inset;
  const maxX = layout.left + layout.width - inset;
  return minX <= maxX ? Math.min(Math.max(x, minX), maxX) : layout.left + layout.width / 2;
}

export function furnitureBackWallLimit(height: number, rearFloorOffsetY: number): number {
  // Keep the artwork inside the house and the rear feet at or below the back wall base.
  return Math.max(height / 2, WALL_HEIGHT - rearFloorOffsetY);
}

export function findFreeSpot(
  layout: HouseLayout,
  x: number,
  y: number,
  w: number,
  h: number,
  rearFloorOffsetY: number | null,
): { x: number; y: number } {
  const margin = 48;
  const minY = rearFloorOffsetY === null ? margin + h / 2 : furnitureBackWallLimit(h, rearFloorOffsetY);
  const maxY = layout.height - margin - h / 2;
  return {
    x: clampFurnitureX(layout, x, w),
    y: Math.min(Math.max(y, minY), Math.max(minY, maxY)),
  };
}
