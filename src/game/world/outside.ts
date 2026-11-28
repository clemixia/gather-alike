import Phaser from 'phaser';
import { FRONT_DOOR, type HouseLayout } from './layouts';

const TILE_SIZE = 32;
const OUTSIDE_PADDING = 384;
const YARD_TEXTURE = 'outside-yard';
const GRASS_DECOR_COUNT = 6;
const GROUND_TILES = ['grass', 'meadow', 'path'] as const;
export const OUTSIDE_GRASS_COLOR = 0x84975e;
const LAWN_PADDING = 2000;

export function getOutsideLawnBounds(house: HouseLayout) {
  return {
    x: house.left - LAWN_PADDING,
    y: -LAWN_PADDING,
    width: house.width + LAWN_PADDING * 2,
    height: house.height + LAWN_PADDING * 2,
  };
}

function grassDecorKey(n: number): string {
  return `grass-decor-${n}`;
}

export function preloadOutsideAssets(scene: Phaser.Scene): void {
  for (const tile of GROUND_TILES) {
    scene.load.image(`yard-${tile}`, `/assets/outside/${tile}.png`);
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

function fieldNoise(col: number, row: number): number {
  const x = col / 4;
  const y = row / 4;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = Phaser.Math.SmoothStep(x - x0, 0, 1);
  const sy = Phaser.Math.SmoothStep(y - y0, 0, 1);
  const top = Phaser.Math.Linear(hash2(x0, y0), hash2(x0 + 1, y0), sx);
  const bottom = Phaser.Math.Linear(hash2(x0, y0 + 1), hash2(x0 + 1, y0 + 1), sx);
  return Phaser.Math.Linear(top, bottom, sy);
}

export function createOutsideYardTexture(scene: Phaser.Scene, house: HouseLayout): string {
  const canvas = document.createElement('canvas');
  const cols = Math.ceil((house.width + OUTSIDE_PADDING * 2) / TILE_SIZE);
  const rows = Math.ceil((house.height + OUTSIDE_PADDING * 2) / TILE_SIZE);
  canvas.width = cols * TILE_SIZE;
  canvas.height = rows * TILE_SIZE;

  const ctx = canvas.getContext('2d');
  if (!ctx) return YARD_TEXTURE;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#84975e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const sourceFor = (key: string) => {
    if (!scene.textures.exists(key)) return null;
    const source = scene.textures.get(key).getSourceImage();
    return source instanceof HTMLImageElement || source instanceof HTMLCanvasElement ? source : null;
  };
  const grass = sourceFor('yard-grass');
  const meadow = sourceFor('yard-meadow');
  const decorations = Array.from({ length: GRASS_DECOR_COUNT }, (_, i) =>
    sourceFor(grassDecorKey(i + 1))
  );

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * TILE_SIZE;
      const y = row * TILE_SIZE;
      const dark = fieldNoise(col, row) < 0.42;
      const tile = dark ? meadow : grass;
      if (tile) ctx.drawImage(tile, x, y);

      if (hash2(col + 101, row + 211) < (dark ? 0.7 : 0.48)) {
        const index = Math.floor(hash2(col + 77, row + 173) * decorations.length);
        const decoration = decorations[index];
        if (decoration) {
          const dx = Math.floor(hash2(col + 521, row + 79) * 20);
          const dy = Math.floor(hash2(col + 37, row + 331) * 20);
          ctx.drawImage(decoration, x + dx, y + dy);
        }
      }
    }
  }

  // Put the path flush against the living room floor, using the door's world position
  // so it stays centered even when the yard texture rounds to whole tiles.
  const originX = house.left + house.width / 2 - canvas.width / 2;
  const originY = house.height / 2 - canvas.height / 2;
  const pathX = FRONT_DOOR.x - FRONT_DOOR.span / 2 - originX;
  const pathY = FRONT_DOOR.y - 16 - originY;
  const { gate, entryDepth } = house.property;
  const pathHeight = gate.y - FRONT_DOOR.y + entryDepth + 16;
  const pathTile = sourceFor('yard-path');
  ctx.fillStyle = (pathTile && ctx.createPattern(pathTile, 'repeat')) || '#d5ad91';
  ctx.fillRect(pathX, pathY, FRONT_DOOR.span, pathHeight);
  ctx.fillStyle = '#ad886e';
  ctx.fillRect(pathX, pathY, 2, pathHeight);
  ctx.fillRect(pathX + FRONT_DOOR.span - 2, pathY, 2, pathHeight);
  ctx.fillRect(pathX, pathY + pathHeight - 2, FRONT_DOOR.span, 2);

  if (scene.textures.exists(YARD_TEXTURE)) scene.textures.remove(YARD_TEXTURE);
  scene.textures.addCanvas(YARD_TEXTURE, canvas);
  scene.textures.get(YARD_TEXTURE).setFilter(Phaser.Textures.FilterMode.NEAREST);
  return YARD_TEXTURE;
}
