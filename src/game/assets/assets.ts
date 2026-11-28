import Phaser from 'phaser';
import { FURNITURE_CATALOG, FURNITURE_DIRECTIONS } from '../entities/furniture';
import type { WallRect } from '../world/layouts';

export { FURNITURE_DIRECTIONS };

export const CHARACTER_LOOKS = ['boy', 'girl'];
export const DIRECTIONS = ['south', 'north', 'east', 'west'] as const;
export type CompassDirection = (typeof DIRECTIONS)[number];

export const INPUT_TO_COMPASS: Record<'up' | 'down' | 'left' | 'right', CompassDirection> = {
  down: 'south',
  up: 'north',
  right: 'east',
  left: 'west',
};

const FRAME_COUNT = 8;

export function preloadCharacterAssets(scene: Phaser.Scene): void {
  for (const look of CHARACTER_LOOKS) {
    for (const dir of DIRECTIONS) {
      scene.load.image(`${look}-idle-${dir}`, `/assets/characters/${look}/Idle/rotations/${dir}.png`);
      for (let i = 0; i < FRAME_COUNT; i++) {
        scene.load.image(
          `${look}-walk-${dir}-${i}`,
          `/assets/characters/${look}/Idle/animations/Walking/${dir}/frame_00${i}.png`
        );
      }
    }
  }
}

// ─── Transparent-padding trimmer ───────────────────────────────────────────

interface Box { x: number; y: number; w: number; h: number; }

function readPixels(texture: Phaser.Textures.Texture) {
  const source = texture.getSourceImage() as HTMLImageElement;
  const w = source.width;
  const h = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0);
  return { source, data: ctx.getImageData(0, 0, w, h).data, w, h };
}

function measureAlpha(data: Uint8ClampedArray, w: number, h: number): Box | null {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function crop(source: HTMLImageElement, box: Box): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = box.w;
  canvas.height = box.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.drawImage(source, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  return canvas;
}

function trimTextures(scene: Phaser.Scene, look: string, dir: CompassDirection): void {
  const textures = scene.textures;

  // Idle: crop to its own character pixels
  const idleKey = `${look}-idle-${dir}`;
  if (textures.exists(idleKey)) {
    const px = readPixels(textures.get(idleKey));
    const box = px ? measureAlpha(px.data, px.w, px.h) : null;
    if (px && box) {
      const canvas = crop(px.source, box);
      textures.remove(idleKey);
      textures.addCanvas(idleKey, canvas);
      console.log(`[assets] ${look}/${dir} idle ${px.w}x${px.h} -> ${box.w}x${box.h}`);
    }
  }

  // Walk: crop ALL frames with ONE shared box (no jitter mid-step)
  const frameKeys: string[] = [];
  for (let i = 0; i < FRAME_COUNT; i++) frameKeys.push(`${look}-walk-${dir}-${i}`);
  if (!frameKeys.every((k) => textures.exists(k))) return;

  const pixels = frameKeys.map((k) => readPixels(textures.get(k)));
  if (pixels.some((p) => !p)) return;

  let union: Box | null = null;
  for (const p of pixels) {
    if (!p) continue;
    const b = measureAlpha(p.data, p.w, p.h);
    if (!b) continue;
    if (!union) {
      union = { ...b };
    } else {
      const x = Math.min(union.x, b.x);
      const y = Math.min(union.y, b.y);
      const right = Math.max(union.x + union.w, b.x + b.w);
      const bottom = Math.max(union.y + union.h, b.y + b.h);
      union = { x, y, w: right - x, h: bottom - y };
    }
  }
  if (!union) return;

  const box = union;
  const canvases = pixels.map((p) => crop((p as NonNullable<typeof p>).source, box));
  frameKeys.forEach((k, i) => {
    textures.remove(k);
    textures.addCanvas(k, canvases[i]);
  });
  const first = pixels[0];
  if (first) console.log(`[assets] ${look}/${dir} walk ${first.w}x${first.h} -> ${box.w}x${box.h}`);
}

// ─── Build animations AFTER trimming ───────────────────────────────────────

export function createCharacterAnimations(scene: Phaser.Scene): void {
  for (const look of CHARACTER_LOOKS) {
    for (const dir of DIRECTIONS) {
      trimTextures(scene, look, dir);

      const keys = Array.from({ length: FRAME_COUNT }, (_, i) => `${look}-walk-${dir}-${i}`);
      if (!keys.every((k) => scene.textures.exists(k))) {
        console.warn(`[assets] No walk frames for ${look}/${dir} — using idle pose there.`);
        continue;
      }
      scene.anims.create({
        key: `${look}-walk-${dir}`,
        frames: keys.map((key) => ({ key })),
        frameRate: 12,
        repeat: -1,
      });
    }
  }
}

export const HOUSE_TEXTURES = {
  floor: 'floor',
  horizontalWall: 'wall-h',
  verticalWall: 'wall-v',
} as const;

export function preloadHouseAssets(scene: Phaser.Scene): void {
  // These tiles are authored at the dimensions the layout uses.
  for (const key of Object.values(HOUSE_TEXTURES)) {
    scene.load.image(key, `/assets/house/cozy-house/${key}.png`);
  }
}

interface FurnitureContact {
  x: number;
  y: number;
  w: number;
}

const furnitureContacts = new WeakMap<Phaser.Textures.Texture, readonly FurnitureContact[]>();
const furnitureOutlines = new WeakMap<Phaser.Textures.Texture, readonly WallRect[]>();

function measureFurnitureOutline(data: Uint8ClampedArray, sourceWidth: number, box: Box): WallRect[] {
  const outline: WallRect[] = [];
  for (let row = 0; row < box.h; row++) {
    let left = box.w;
    let right = -1;
    for (let column = 0; column < box.w; column++) {
      if (data[((box.y + row) * sourceWidth + box.x + column) * 4 + 3] <= 10) continue;
      left = Math.min(left, column);
      right = column;
    }
    if (right < left) continue;

    const w = right - left + 1;
    const x = left + w / 2 - box.w / 2;
    const top = row - box.h / 2;
    const previous = outline[outline.length - 1];
    if (previous && previous.x === x && previous.w === w && previous.y + previous.h / 2 === top) {
      previous.h++;
      previous.y += 0.5;
    } else {
      outline.push({ x, y: top + 0.5, w, h: 1 });
    }
  }
  return outline;
}

function measureFurnitureContacts(data: Uint8ClampedArray, sourceWidth: number, box: Box): FurnitureContact[] {
  // Alpha at the foot of each column separates legs from the open space below a seat or tabletop.
  const columnBottoms = Array.from({ length: box.w }, (_, column) => {
    for (let row = box.h - 1; row >= 0; row--) {
      if (data[((box.y + row) * sourceWidth + box.x + column) * 4 + 3] >= 128) return row;
    }
    return -Infinity;
  });
  const floor = Math.max(...columnBottoms);
  if (!Number.isFinite(floor)) return [];

  const contacts: FurnitureContact[] = [];
  let start = 0;
  let lowest = -Infinity;
  for (let column = 0; column <= box.w; column++) {
    const bottom = columnBottoms[column] ?? -Infinity;
    if (bottom >= floor - 2) {
      lowest = Math.max(lowest, bottom);
      continue;
    }
    if (column > start) {
      contacts.push({ x: (start + column - box.w) / 2, y: lowest + 1 - box.h / 2, w: column - start });
    }
    start = column + 1;
    lowest = -Infinity;
  }
  return contacts;
}

export function getFurnitureContacts(texture: Phaser.Textures.Texture) {
  return furnitureContacts.get(texture);
}

export function getFurnitureOutline(texture: Phaser.Textures.Texture) {
  return furnitureOutlines.get(texture);
}

function prepareFurnitureTexture(scene: Phaser.Scene, key: string, hasCutout: boolean) {
  const textures = scene.textures;
  if (!textures.exists(key)) return;
  const original = textures.get(key);
  if (furnitureContacts.has(original)) return;
  const px = readPixels(original);
  const box = px ? measureAlpha(px.data, px.w, px.h) : null;
  if (!px || !box) return;
  let texture: Phaser.Textures.Texture | null = original;
  if (box.w !== px.w || box.h !== px.h) {
    const canvas = crop(px.source, box);
    textures.remove(key);
    texture = textures.addCanvas(key, canvas);
  }
  if (texture) {
    furnitureContacts.set(texture, measureFurnitureContacts(px.data, px.w, box));
    // Keep large empty corners available when placing furniture next to a shaped piece.
    if (hasCutout) furnitureOutlines.set(texture, measureFurnitureOutline(px.data, px.w, box));
  }
}

export function preloadFurnitureAssets(scene: Phaser.Scene): void {
  for (const item of FURNITURE_CATALOG) {
    for (const dir of FURNITURE_DIRECTIONS) {
      scene.load.image(`furniture-${item.id}-${dir}`, `/assets/furniture/${item.id}/${dir}.png`);
    }
  }
}

export function prepareFurnitureTextures(scene: Phaser.Scene): void {
  for (const item of FURNITURE_CATALOG) {
    for (const dir of FURNITURE_DIRECTIONS) {
      prepareFurnitureTexture(scene, `furniture-${item.id}-${dir}`, !!item.footprints);
    }
  }
}
