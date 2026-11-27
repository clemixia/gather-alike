export const CALL_RADIUS = 72;

export interface Position {
  x: number;
  y: number;
}

export function isWithinCallRange(a: Position, b: Position, radius = CALL_RADIUS): boolean {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= radius ** 2;
}
