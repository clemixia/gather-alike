import Phaser from 'phaser';
import { HOUSE_LAYOUTS } from '../world/layouts';
import { FURNITURE_CATALOG } from '../entities/furniture';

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
export function preloadHouseAssets(scene: Phaser.Scene): void {
  for (const layout of HOUSE_LAYOUTS) {
    scene.load.image(`floor-${layout.id}`, `/assets/house/${layout.id}/floor.png`);
    scene.load.image(`wall-h-${layout.id}`, `/assets/house/${layout.id}/wall-h.png`);
    scene.load.image(`wall-v-${layout.id}`, `/assets/house/${layout.id}/wall-v.png`);
  }
}

// ─── House texture preparation (trim margins + auto-thicken walls) ─────────

// ─── House texture preparation ─────────────────────────────────────────────

export const WALL_H_TILES = 1; // horizontal walls = 2 tiles tall  (try 3)
export const WALL_V_TILES = 1; // vertical walls   = 2 tiles wide  (try 3) // vertical walls: slimmer → try 12/20 to taste

function replaceWithTrimmed(scene: Phaser.Scene, key: string): Box | null {
  const textures = scene.textures;
  if (!textures.exists(key)) return null;
  const px = readPixels(textures.get(key));
  const box = px ? measureAlpha(px.data, px.w, px.h) : null;
  if (!px || !box) return null;
  const canvas = crop(px.source, box);
  textures.remove(key);
  textures.addCanvas(key, canvas);
  return box;
}

function cropTextureBy(
  scene: Phaser.Scene,
  key: string,
  left: number,
  top: number,
  right: number,
  bottom: number
): void {
  const textures = scene.textures;
  if (!textures.exists(key)) return;
  const src = textures.get(key).getSourceImage() as HTMLImageElement;
  const w = src.width - left - right;
  const h = src.height - top - bottom;
  if (w <= 0 || h <= 0) return;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(src, left, top, w, h, 0, 0, w, h);
  textures.remove(key);
  textures.addCanvas(key, canvas);
}

function upscaleTexture(scene: Phaser.Scene, key: string, scale: number): void {
  if (scale <= 1) return;
  const textures = scene.textures;
  const src = textures.get(key).getSourceImage() as HTMLImageElement;
  const canvas = document.createElement('canvas');
  canvas.width = src.width * scale;
  canvas.height = src.height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false; // crisp pixels
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  textures.remove(key);
  textures.addCanvas(key, canvas);
}

/** Makes a texture exactly `target` px thick (upscales small art, crops big art). */
export function fitThickness(scene: Phaser.Scene, key: string, target: number, axis: 'w' | 'h'): void {
  const textures = scene.textures;
  if (!textures.exists(key)) return;
  const src = textures.get(key).getSourceImage() as HTMLImageElement;
  const current = axis === 'h' ? src.height : src.width;
  if (current === target) return;

  if (current < target) {
    upscaleTexture(scene, key, Math.max(1, Math.round(target / current)));
  } else {
    const extra = current - target;
    cropTextureBy(
      scene,
      key,
      axis === 'w' ? Math.floor(extra / 2) : 0,
      axis === 'h' ? Math.floor(extra / 2) : 0,
      axis === 'w' ? Math.ceil(extra / 2) : 0,
      axis === 'h' ? Math.ceil(extra / 2) : 0
    );
  }
}

export const WALL_THICKNESS = 64;   // horizontal wall thickness (keep!)
export const WALL_V_THICKNESS = 8; // vertical wall thickness → try 12 / 16 / 20

export function prepareHouseTextures(scene: Phaser.Scene): void {
  for (const layout of HOUSE_LAYOUTS) {
    // Floor (already good)
    const floorKey = `floor-${layout.id}`;
    replaceWithTrimmed(scene, floorKey);
    cropTextureBy(scene, floorKey, 2, 2, 2, 2);

    const wallHKey = `wall-h-${layout.id}`;
    const wallVKey = `wall-v-${layout.id}`;

    // Horizontal wall: the style you approved ✔
    replaceWithTrimmed(scene, wallHKey);
    stretchTexture(scene, wallHKey, 32, WALL_THICKNESS);
    cropTextureBy(scene, wallHKey, 3, 0, 3, 0);

    // Vertical wall: same band rotated 90°, then squished to a THIN continuous column
    addRotatedTexture(scene, wallHKey, wallVKey);
    stretchTexture(scene, wallVKey, WALL_V_THICKNESS, 32);
  }
}

/** Stretches the trimmed texture to an exact size → always a SOLID band. */
function stretchTexture(scene: Phaser.Scene, key: string, targetW: number, targetH: number): void {
  const textures = scene.textures;
  if (!textures.exists(key)) return;
  const src = textures.get(key).getSourceImage() as HTMLImageElement;
  if (src.width === targetW && src.height === targetH) return;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, targetW, targetH);
  textures.remove(key);
  textures.addCanvas(key, canvas);
}

/** Creates newKey = sourceKey rotated 90° (for vertical walls). */
function addRotatedTexture(scene: Phaser.Scene, sourceKey: string, newKey: string): void {
  const textures = scene.textures;
  if (!textures.exists(sourceKey)) return;
  const src = textures.get(sourceKey).getSourceImage() as HTMLImageElement;
  const canvas = document.createElement('canvas');
  canvas.width = src.height;
  canvas.height = src.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  textures.remove(newKey);
  textures.addCanvas(newKey, canvas);
}

export const FURNITURE_DIRECTIONS = ['south', 'west', 'north', 'east'] as const;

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
      replaceWithTrimmed(scene, `furniture-${item.id}-${dir}`);
    }
  }
}