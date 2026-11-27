import { getRoomAtPosition, type Room } from './rooms';

interface Point {
  x: number;
  y: number;
}

interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const GRID_STEP = 8;
const ROOM_CLEARANCE = 8;

function gridAxis(min: number, max: number, start: number): number[] {
  // Align the grid with the avatar so the first segment is axis-aligned, too.
  const coordinates: number[] = [];
  for (let value = start - Math.floor((start - min) / GRID_STEP) * GRID_STEP;
    value <= max; value += GRID_STEP) {
    coordinates.push(value);
  }
  return coordinates;
}

export function findRoomExit(
  start: Point,
  roomId: string,
  rooms: Room[],
  world: Bounds,
  obstacles: Bounds[],
  footprint: { width: number; height: number }
): Point[] {
  const halfWidth = footprint.width / 2;
  const halfHeight = footprint.height / 2;
  const xs = gridAxis(world.left + halfWidth, world.right - halfWidth, start.x);
  const ys = gridAxis(world.top + halfHeight, world.bottom - halfHeight, start.y);
  const columns = xs.length;
  const rows = ys.length;
  const startColumn = xs.findIndex((x) => Math.abs(x - start.x) < 0.001);
  const startRow = ys.findIndex((y) => Math.abs(y - start.y) < 0.001);
  if (startColumn < 0 || startRow < 0) return [];

  const startIndex = startRow * columns + startColumn;
  const parents = new Int32Array(columns * rows).fill(-1);
  parents[startIndex] = startIndex;
  const queue = [startIndex];
  const pointAt = (index: number): Point => ({
    x: xs[index % columns],
    y: ys[Math.floor(index / columns)],
  });

  // Check the avatar's entire swept footprint, including between grid points.
  const canWalk = (from: Point, to: Point) => !obstacles.some((obstacle) =>
    Math.min(from.x, to.x) - halfWidth < obstacle.right - 0.01 &&
    Math.max(from.x, to.x) + halfWidth > obstacle.left + 0.01 &&
    Math.min(from.y, to.y) - halfHeight < obstacle.bottom - 0.01 &&
    Math.max(from.y, to.y) + halfHeight > obstacle.top + 0.01
  );

  for (let i = 0; i < queue.length; i++) {
    const index = queue[i];
    const from = pointAt(index);
    const destination = getRoomAtPosition(from.x, from.y, rooms);
    if (destination && destination.id !== roomId) {
      const { x, y, width, height } = destination.bounds;
      if (from.x >= x + ROOM_CLEARANCE && from.x <= x + width - ROOM_CLEARANCE &&
          from.y >= y + ROOM_CLEARANCE && from.y <= y + height - ROOM_CLEARANCE) {
        const waypoints = [from];
        let next = from;
        for (let step = parents[index]; step !== startIndex; step = parents[step]) {
          const point = pointAt(step);
          const previous = pointAt(parents[step]);
          // Keep just the turns and final destination.
          if ((previous.x === point.x) !== (point.x === next.x)) {
            waypoints.push(point);
          }
          next = point;
        }
        return waypoints.reverse();
      }
    }

    const column = index % columns;
    const row = Math.floor(index / columns);
    const neighbors = [
      column > 0 ? index - 1 : -1,
      column + 1 < columns ? index + 1 : -1,
      row > 0 ? index - columns : -1,
      row + 1 < rows ? index + columns : -1,
    ];
    for (const neighbor of neighbors) {
      if (neighbor < 0 || parents[neighbor] !== -1 || !canWalk(from, pointAt(neighbor))) continue;
      parents[neighbor] = index;
      queue.push(neighbor);
    }
  }

  return [];
}
