import { getRoomAtPosition, getRoomInLightingArea, type Room } from './rooms';

export const CALL_RADIUS = 72;

export interface Position {
  x: number;
  y: number;
}

export function isWithinCallDistance(a: Position, b: Position, radius = CALL_RADIUS): boolean {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= radius ** 2;
}

export function isWithinCallRange(
  a: Position, b: Position, indoorRooms: readonly Room[] = [],
): boolean {
  if (isWithinCallDistance(a, b)) return true;

  // Match the room shown in the HUD, including the floor at doorways.
  const roomA = getRoomInLightingArea(a.x, a.y, indoorRooms) ?? getRoomAtPosition(a.x, a.y, indoorRooms);
  if (!roomA) return false;
  const roomB = getRoomInLightingArea(b.x, b.y, indoorRooms) ?? getRoomAtPosition(b.x, b.y, indoorRooms);
  return roomA === roomB;
}
