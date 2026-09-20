export interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RoomZone {
  id: string;
  name: string;
  emoji: string;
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
  width: number;
  height: number;
  walls: WallRect[];
  rooms: RoomZone[];
  furnitureSpots: FurnitureSpot[];
  spawnPoints: SpawnPoint[];
  floorColor: number;
  spawn: SpawnPoint;
  wallColor: number;
}

// ─── YOUR NEW HOUSE (960×720, wall thickness 32) ───────────────────────────
// Outer walls: top/bottom span the FULL width, left/right fit exactly
// between them → perfect corners, zero excess.

const WALLS: WallRect[] = [
  // Outer bands = EXACTLY floor width (16 → 944): no excess over the edges
  { x: 480, y: 32, w: 928, h: 32 },   // top band
  { x: 480, y: 688, w: 928, h: 32 },  // bottom band

  // Edge posts = FULL height (0 → 720): they sit ON TOP of both bands
  { x: 16, y: 360, w: 32, h: 720 },   // LEFT post
  { x: 944, y: 360, w: 32, h: 720 },  // RIGHT post

  // Living room line (gap 396–500 = hall entrance) — ends exactly at floor edge
  { x: 206, y: 200, w: 380, h: 32 },
  { x: 722, y: 200, w: 444, h: 32 },

  // Middle divider — ends exactly at floor edge
  { x: 206, y: 440, w: 380, h: 32 },
  { x: 722, y: 440, w: 444, h: 32 },

    // Hall LEFT posts — plug through the FULL band thickness
  { x: 400, y: 224, w: 32, h: 112 },  // 168–280 · crosses living line completely
  { x: 400, y: 416, w: 32, h: 112 },  // 360–472 · crosses middle divider completely
  { x: 400, y: 464, w: 32, h: 112 },  // 408–520 · crosses middle divider completely
  { x: 400, y: 621, w: 32, h: 70 },  // 600–720 · crosses bottom band completely

  // Hall RIGHT posts — same treatment
  { x: 500, y: 224, w: 32, h: 112 },  // 168–300
  { x: 500, y: 407, w: 32, h: 92 },   // 380–472
  { x: 500, y: 465, w: 32, h: 112 },  // 408–540
  { x: 500, y: 621, w: 32, h: 70 },  // 620–720
];

const ROOMS: RoomZone[] = [
  { id: 'living', name: 'Living Room', emoji: '🛋️', bounds: { x: 32, y: 64, width: 896, height: 104 } },
  { id: 'kitchen', name: 'Kitchen', emoji: '🍳', bounds: { x: 32, y: 232, width: 332, height: 176 } },
  { id: 'hall', name: 'Hall', emoji: '🚪', bounds: { x: 396, y: 232, width: 104, height: 424 } },
  { id: 'bedroom1', name: 'Bedroom 1', emoji: '🛏️', bounds: { x: 532, y: 232, width: 396, height: 176 } },
  { id: 'shared', name: 'Shared Bedroom', emoji: '💞', bounds: { x: 32, y: 472, width: 332, height: 184 } },
  { id: 'bedroom2', name: 'Bedroom 2', emoji: '🧸', bounds: { x: 532, y: 472, width: 396, height: 184 } },
];

const SPOTS: FurnitureSpot[] = [
  { x: 480, y: 110, type: 'sofa' },
  { x: 480, y: 64, type: 'computer' },
  { x: 200, y: 110, type: 'table' },
  { x: 780, y: 110, type: 'bookshelf' },
  { x: 120, y: 260, type: 'table' },
  { x: 240, y: 260, type: 'cabinet' },
  { x: 180, y: 380, type: 'table' },
  { x: 448, y: 660, type: 'chair' },
  { x: 720, y: 300, type: 'bed' },
  { x: 900, y: 250, type: 'bookshelf' },
  { x: 180, y: 560, type: 'sharebed' },
  { x: 320, y: 490, type: 'cabinet' },
  { x: 720, y: 560, type: 'bed' },
  { x: 900, y: 500, type: 'computer' },
];

const SPAWNS: SpawnPoint[] = [
  { x: 480, y: 110 },
  { x: 448, y: 300 },
  { x: 180, y: 320 },
  { x: 720, y: 320 },
  { x: 720, y: 560 },
  { x: 180, y: 560 },
];

function makeLayout(id: string, name: string, floorColor: number, wallColor: number): HouseLayout {
  return {
    id,
    name,
    width: 960,
    height: 720,
    walls: WALLS,
    rooms: ROOMS,
    furnitureSpots: SPOTS,
    spawnPoints: SPAWNS,
    spawn: { x: 480, y: 110 },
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

export function findFreeSpot(
  layout: HouseLayout,
  x: number,
  y: number,
  w: number,
  h: number
): { x: number; y: number } {
  // Clamp the dropped furniture inside the outer walls
  const margin = 48;
  const minX = margin + w / 2;
  const maxX = layout.width - margin - w / 2;
  const minY = margin + h / 2;
  const maxY = layout.height - margin - h / 2;
  return {
    x: Math.min(Math.max(x, minX), Math.max(minX, maxX)),
    y: Math.min(Math.max(y, minY), Math.max(minY, maxY)),
  };
}