// src/game/world/rooms.ts

export interface Room {
  id: string;
  name: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  lightingAreas?: readonly Room['bounds'][];
}

export function getRoomAtPosition(
  x: number,
  y: number,
  rooms: readonly Room[] = []
): Room | null {
  for (const room of rooms) {
    const { x: rx, y: ry, width, height } = room.bounds;

    if (x >= rx && x <= rx + width && y >= ry && y <= ry + height) {
      return room;
    }
  }

  return null;
}

// Adjacent lighting areas share an edge. Include the top and left edges only
// so the threshold always belongs to a single room.
export function getRoomInLightingArea(x: number, y: number, rooms: readonly Room[]): Room | null {
  for (const room of rooms) {
    if (room.lightingAreas?.some((area) =>
      x >= area.x && x < area.x + area.width &&
      y >= area.y && y < area.y + area.height
    )) return room;
  }

  return null;
}
