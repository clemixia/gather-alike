import Phaser from 'phaser';

export const OUTSIDE_TILE_SIZE = 32;
export const OUTSIDE_TILE_COUNT = 64;
export const OUTSIDE_PADDING_TILES = 12;
export const OUTSIDE_YARD_KEY = 'outside-yard';
export const OUTSIDE_DIRT_COLOR = 0xa6b04f;
export const GRASS_DECOR_COUNT = 6;

const LAWN_TILE = 38;
const MOSS_TILES = [47, 19, 42, 44, 6, 8, 10, 43, 41, 12];
const DIRT_TILES = [1, 11, 18, 20, 27, 5, 7, 16, 33, 37];

type Ground = 'lawn' | 'moss' | 'dirt';

export function outsideTileKey(n: number): string {
  return `outside-${String(n).padStart(2, '0')}`;
}

export function grassDecorKey(n: number): string {
  return `grass-decor-${n}`;
}

export function preloadOutsideAssets(scene: Phaser.Scene): void {
  for (let i = 1; i <= OUTSIDE_TILE_COUNT; i++) {
    scene.load.image(outsideTileKey(i), `/assets/outside/FieldsTile_${String(i).padStart(2, '0')}.png`);
  }
  for (let i = 1; i <= GRASS_DECOR_COUNT; i++) {
    scene.load.image(grassDecorKey(i), `/assets/grass/${i}.png`);
  }
}

function hash2(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = fade(x - x0);
  const sy = fade(y - y0);
  return lerp(
    lerp(hash2(x0, y0), hash2(x0 + 1, y0), sx),
    lerp(hash2(x0, y0 + 1), hash2(x0 + 1, y0 + 1), sx),
    sy
  );
}

/** Large smooth blobs so dirt sits in patches, not speckles. */
function fieldNoise(col: number, row: number): number {
  return valueNoise(col / 7, row / 7) * 0.7 + valueNoise(col / 3.5, row / 3.5) * 0.3;
}

function pick(tiles: number[], col: number, row: number, salt: number): number {
  return tiles[Math.floor(hash2(col + salt, row + salt * 7) * tiles.length)] ?? tiles[0]!;
}

function pickTile(
  col: number,
  row: number,
  house: { col: number; row: number; cols: number; rows: number }
): { id: number; ground: Ground } {
  const localCol = col - house.col;
  const localRow = row - house.row;
  const worldX = localCol * OUTSIDE_TILE_SIZE;
  const worldY = localRow * OUTSIDE_TILE_SIZE;
  const houseH = house.rows * OUTSIDE_TILE_SIZE;
  const centerX = house.cols * OUTSIDE_TILE_SIZE / 2;

  const onFrontPath =
    worldY >= houseH - OUTSIDE_TILE_SIZE &&
    worldX >= centerX - 48 &&
    worldX < centerX + 48;

  if (onFrontPath) return { id: pick(DIRT_TILES, col, row, 1), ground: 'dirt' };

  const n = fieldNoise(col, row);

  // Tuned so the yard lands near 70% solid lawn. Grass tufts do the visual
  // variation, so the lawn itself stays clean instead of speckled with mud.
  if (n < 0.56) return { id: LAWN_TILE, ground: 'lawn' };

  // Organized dirt islands. Edges get moss, centers get cracked mud.
  if (n < 0.68) return { id: pick(MOSS_TILES, col, row, 3), ground: 'moss' };
  return { id: pick(DIRT_TILES, col, row, 4), ground: 'dirt' };
}

/** How many grass tufts sit on one tile. Lawn is lush, moss is sparse, dirt is bare. */
function tuftCount(col: number, row: number, ground: Ground): number {
  if (ground === 'dirt') return 0;
  const r = hash2(col + 101, row + 211);
  if (ground === 'moss') return r < 0.72 ? 0 : 1;
  if (r < 0.3) return 0;
  if (r < 0.72) return 1;
  if (r < 0.93) return 2;
  return 3;
}

export function createOutsideYardTexture(scene: Phaser.Scene, houseW: number, houseH: number): {
  key: string;
  width: number;
  height: number;
} {
  const tile = OUTSIDE_TILE_SIZE;
  const pad = OUTSIDE_PADDING_TILES * tile;
  const cols = Math.ceil((houseW + pad * 2) / tile);
  const rows = Math.ceil((houseH + pad * 2) / tile);
  const house = {
    col: Math.round(pad / tile),
    row: Math.round(pad / tile),
    cols: Math.round(houseW / tile),
    rows: Math.round(houseH / tile),
  };

  const canvas = document.createElement('canvas');
  canvas.width = cols * tile;
  canvas.height = rows * tile;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { key: OUTSIDE_YARD_KEY, width: canvas.width, height: canvas.height };

  ctx.imageSmoothingEnabled = false;

  const sourceFor = (key: string): CanvasImageSource | null => {
    if (!scene.textures.exists(key)) return null;
    return (scene.textures.get(key).getSourceImage() as CanvasImageSource) ?? null;
  };

  // Pass 1: ground tiles.
  const ground: Ground[] = new Array(cols * rows).fill('dirt');
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const { id, ground: kind } = pickTile(col, row, house);
      ground[row * cols + col] = kind;
      const src = sourceFor(outsideTileKey(id));
      if (src) ctx.drawImage(src, col * tile, row * tile);
    }
  }

  // Pass 2: grass tufts on top, after every base tile is down so nothing clips them.
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const kind = ground[row * cols + col]!;
      const tufts = tuftCount(col, row, kind);

      for (let i = 0; i < tufts; i++) {
        const n = 1 + Math.floor(hash2(col + i * 31, row + i * 47) * GRASS_DECOR_COUNT);
        const src = sourceFor(grassDecorKey(Math.min(n, GRASS_DECOR_COUNT)));
        if (!src) continue;

        const w = Number((src as HTMLImageElement | HTMLCanvasElement).width) || 8;
        const h = Number((src as HTMLImageElement | HTMLCanvasElement).height) || 8;
        const offsetX = hash2(col * 7 + i, row * 13 + i * 5) * Math.max(1, tile - w);
        const offsetY = hash2(col * 11 + i * 3, row * 17 + i) * Math.max(1, tile - h);

        ctx.drawImage(
          src,
          Math.round(col * tile + offsetX),
          Math.round(row * tile + offsetY)
        );
      }
    }
  }

  if (scene.textures.exists(OUTSIDE_YARD_KEY)) {
    scene.textures.remove(OUTSIDE_YARD_KEY);
  }
  scene.textures.addCanvas(OUTSIDE_YARD_KEY, canvas);
  scene.textures.get(OUTSIDE_YARD_KEY).setFilter(Phaser.Textures.FilterMode.NEAREST);

  return { key: OUTSIDE_YARD_KEY, width: canvas.width, height: canvas.height };
}
