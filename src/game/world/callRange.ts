import { getRoomAtPosition, getRoomInLightingArea, type Room } from './rooms';

export const CALL_RADIUS = 72;

export interface Position {
  x: number;
  y: number;
}

export type CallRange = 'same-room' | 'outdoor' | 'out-of-range';

function isWithinCallDistance(a: Position, b: Position, radius: number): boolean {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= radius ** 2;
}

export function getCallRange(
  a: Position, b: Position, indoorRooms: readonly Room[] = [], outdoorRadius = CALL_RADIUS,
): CallRange {
  // Match the room shown in the HUD, including the floor at doorways.
  const roomA = getRoomInLightingArea(a.x, a.y, indoorRooms) ?? getRoomAtPosition(a.x, a.y, indoorRooms);
  const roomB = getRoomInLightingArea(b.x, b.y, indoorRooms) ?? getRoomAtPosition(b.x, b.y, indoorRooms);
  if (roomA || roomB) return roomA === roomB ? 'same-room' : 'out-of-range';
  return isWithinCallDistance(a, b, outdoorRadius) ? 'outdoor' : 'out-of-range';
}

export function isWithinCallRange(
  a: Position, b: Position, indoorRooms: readonly Room[] = [], outdoorRadius = CALL_RADIUS,
): boolean {
  return getCallRange(a, b, indoorRooms, outdoorRadius) !== 'out-of-range';
}
