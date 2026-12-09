import Phaser from 'phaser';
import { FURNITURE_CATALOG, FURNITURE_DIRECTIONS } from '../entities/furniture';
import { FURNITURE_EXPANSION_ATLAS, FURNITURE_EXPANSION_IMAGE, FURNITURE_EXPANSION_KEY } from './furnitureExpansion';
import type { RestPose } from '../types';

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
export const REST_TEXTURE = 'character-rest-poses';
export const REST_MOVEMENT_TEXTURE = 'character-rest-movements';
export const REST_TEXTURE_DENSITY = 2;
const REST_FRAME_SIZE = 64;
const REST_MOVEMENT_FRAME_SIZE = 80;
const REST_POSES = ['sit', 'lie'] as const;
const REST_FRAMES_PER_POSE = 2;
export const REST_MOVEMENT_FRAME_COUNTS = { sit: 3, lie: 7 };
export const REST_ORIGIN_Y = 39 / REST_FRAME_SIZE;
const restFrameBounds = new WeakMap<Phaser.Textures.Frame, Box>();

export function restAnimationKey(look: string, pose: RestPose, direction: CompassDirection) {
  return `${look}-${pose}-${direction}`;
}

export function restMovementFrame(look: string, pose: RestPose, direction: CompassDirection, step: number, farSide = false) {
  const lookIndex = CHARACTER_LOOKS.indexOf(look);
  if (pose === 'lie' && farSide && (direction === 'east' || direction === 'west')) {
    // North-side clips for sideways beds follow the ordinary clips in the sheet.
    const firstFarSide = CHARACTER_LOOKS.length * REST_POSES.length * DIRECTIONS.length;
    return (firstFarSide + lookIndex * 2 + (direction === 'west' ? 1 : 0)) * REST_MOVEMENT_FRAME_COUNTS.lie + step;
  }
  const row = lookIndex * REST_POSES.length + REST_POSES.indexOf(pose);
  const directionIndex = DIRECTIONS.indexOf(direction);
  return (row * DIRECTIONS.length + directionIndex) * REST_MOVEMENT_FRAME_COUNTS.lie + step;
}

export function getRestFrameBounds(frame: Phaser.Textures.Frame) {
  return restFrameBounds.get(frame);
}

export function preloadCharacterAssets(scene: Phaser.Scene): void {
  scene.load.spritesheet(REST_TEXTURE, '/assets/characters/rest-poses-hd.png', {
    frameWidth: REST_FRAME_SIZE * REST_TEXTURE_DENSITY,
    frameHeight: REST_FRAME_SIZE * REST_TEXTURE_DENSITY,
  });
  scene.load.spritesheet(REST_MOVEMENT_TEXTURE, '/assets/characters/rest-movements-hd.png', {
    frameWidth: REST_MOVEMENT_FRAME_SIZE * REST_TEXTURE_DENSITY,
    frameHeight: REST_MOVEMENT_FRAME_SIZE * REST_TEXTURE_DENSITY,
    endFrame: 139, // The last four cells are padding in the 12-column sheet.
  });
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

function measureAlpha(data: Uint8ClampedArray, w: number, h: number, area: Box = { x: 0, y: 0, w, h }): Box | null {
  let minX = area.w, minY = area.h, maxX = -1, maxY = -1;
  for (let y = 0; y < area.h; y++) {
    for (let x = 0; x < area.w; x++) {
      if (data[((area.y + y) * w + area.x + x) * 4 + 3] > 10) {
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

// From above and behind, the forearms reach past the shoulders and the legs fold forward.
const NORTH_SIT_ARM = [
  '  ooo   ',
  ' ohhho  ',
  ' ohhho  ',
  '  ocso  ',
  '  ossao ',
  ' osssao ',
  ' ossssao',
  ' ossssao',
  ' ossssao',
  ' osssao ',
  ' osssao ',
  '  ossso ',
  '   ooo  ',
];

function northSitFrame(scene: Phaser.Scene, look: string, sourceFrame: number) {
  const key = `${look}-north-seat-${sourceFrame}`;
  if (scene.textures.exists(key)) return { key };
  const source = scene.textures.get(REST_TEXTURE).get(sourceFrame);
  const canvas = document.createElement('canvas');
  canvas.width = source.cutWidth;
  canvas.height = source.cutHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { key: REST_TEXTURE, frame: sourceFrame };

  const density = REST_TEXTURE_DENSITY;
  const pink = look === 'girl';
  const colors: Record<string, string> = {
    o: '#141018', h: '#eab491', c: pink ? '#e087a5' : '#7e7e88',
    s: pink ? '#c96483' : '#373843', a: pink ? '#ec92aa' : '#51535e',
  };
  ctx.scale(density, density);
  ctx.imageSmoothingEnabled = false;

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(REST_FRAME_SIZE / 2, 0);
    ctx.scale(side, 1);
    NORTH_SIT_ARM.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const color = colors[row[x]];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(9 + x, 24 + y, 1, 1);
      }
    });
    ctx.restore();
  }

  const image = source.source.image as HTMLImageElement;
  const draw = (x: number, y: number, w: number, h: number) =>
    ctx.drawImage(image, source.cutX + x * density, source.cutY + y * density, w * density, h * density, x, y, w, h);
  draw(0, 0, REST_FRAME_SIZE, 32); // Hair, neck and shoulders.
  draw(24, 32, 16, 14); // Torso and lap. The feet sit on the far side of the chair.

  const texture = scene.textures.addCanvas(key, canvas);
  if (!texture) return { key: REST_TEXTURE, frame: sourceFrame };
  texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  const box = measureAlpha(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  if (box) restFrameBounds.set(texture.get(), box);
  return { key };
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
      textures.addCanvas(idleKey, canvas)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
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
    textures.addCanvas(k, canvases[i])?.setFilter(Phaser.Textures.FilterMode.LINEAR);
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

  if (scene.textures.exists(REST_MOVEMENT_TEXTURE)) {
    const texture = scene.textures.get(REST_MOVEMENT_TEXTURE);
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    const px = readPixels(texture);
    if (px) {
      for (const key of texture.getFrameNames()) {
        const frame = texture.get(key);
        const { cutX: x, cutY: y, cutWidth: w, cutHeight: h } = frame;
        const bounds = measureAlpha(px.data, px.w, px.h, { x, y, w, h });
        if (bounds) restFrameBounds.set(frame, bounds);
      }
    }
  }

  if (!scene.textures.exists(REST_TEXTURE)) return;
  scene.textures.get(REST_TEXTURE).setFilter(Phaser.Textures.FilterMode.LINEAR);
  // The sheet has one row per look and pose, with a pair of frames for each direction.
  CHARACTER_LOOKS.forEach((look, lookIndex) => {
    REST_POSES.forEach((pose, poseIndex) => {
      const row = lookIndex * REST_POSES.length + poseIndex;
      DIRECTIONS.forEach((direction, directionIndex) => {
        const firstFrame = (row * DIRECTIONS.length + directionIndex) * REST_FRAMES_PER_POSE;
        const key = restAnimationKey(look, pose, direction);
        if (scene.anims.exists(key)) return;
        scene.anims.create({
          key,
          frames: [firstFrame, firstFrame + 1].map((frame) => pose === 'sit' && direction === 'north'
            ? northSitFrame(scene, look, frame)
            : { key: REST_TEXTURE, frame }),
          frameRate: pose === 'lie' ? 1.5 : 2,
          repeat: -1,
        });
      });
    });
  });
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

const furnitureContacts = new WeakMap<Phaser.Textures.Texture | Phaser.Textures.Frame, readonly FurnitureContact[]>();
const preparedFurnitureAtlases = new WeakSet<Phaser.Textures.Texture>();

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

export function getFurnitureContacts(texture: Phaser.Textures.Texture, frame?: string) {
  return furnitureContacts.get(frame ? texture.get(frame) : texture);
}

export function occupiedSeatTexture(key: string) {
  return `${key}-occupied`;
}

function prepareNorthSeatOpenings(scene: Phaser.Scene, key: string, openings: readonly Box[]) {
  const occupied = occupiedSeatTexture(key);
  if (scene.textures.exists(occupied) || !scene.textures.exists(key)) return;
  const source = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const canvas = crop(source, { x: 0, y: 0, w: source.width, h: source.height });
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  for (const { x, y, w, h } of openings) ctx.clearRect(x, y, w, h);
  scene.textures.addCanvas(occupied, canvas)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function prepareFurnitureTexture(scene: Phaser.Scene, key: string) {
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
  if (texture) furnitureContacts.set(texture, measureFurnitureContacts(px.data, px.w, box));
}

export function preloadFurnitureAssets(scene: Phaser.Scene): void {
  scene.load.atlas(FURNITURE_EXPANSION_KEY, FURNITURE_EXPANSION_IMAGE, FURNITURE_EXPANSION_ATLAS);
  for (const item of FURNITURE_CATALOG) {
    if (item.expansionArt) continue;
    for (const dir of FURNITURE_DIRECTIONS) {
      scene.load.image(`furniture-${item.id}-${dir}`, `/assets/furniture/${item.id}/${dir}.png`);
    }
  }
}

export function prepareFurnitureTextures(scene: Phaser.Scene): void {
  for (const item of FURNITURE_CATALOG) {
    if (item.expansionArt) continue;
    for (const dir of FURNITURE_DIRECTIONS) {
      prepareFurnitureTexture(scene, `furniture-${item.id}-${dir}`);
    }
    const openings = item.rest?.north?.openings;
    if (openings) prepareNorthSeatOpenings(scene, `furniture-${item.id}-north`, openings);
  }

  if (!scene.textures.exists(FURNITURE_EXPANSION_KEY)) return;
  const atlas = scene.textures.get(FURNITURE_EXPANSION_KEY);
  if (preparedFurnitureAtlases.has(atlas)) return;
  const pixels = readPixels(atlas);
  if (!pixels) return;
  for (const item of FURNITURE_CATALOG) {
    if (!item.expansionArt || item.mat) continue;
    for (const dir of FURNITURE_DIRECTIONS) {
      const key = `furniture-${item.id}-${dir}`;
      if (!atlas.has(key)) continue;
      const frame = atlas.get(key);
      const { cutX: x, cutY: y, cutWidth: w, cutHeight: h } = frame;
      furnitureContacts.set(frame, measureFurnitureContacts(pixels.data, pixels.w, { x, y, w, h }));
    }
  }
  preparedFurnitureAtlases.add(atlas);
}
