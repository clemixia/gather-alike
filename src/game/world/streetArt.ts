import Phaser from 'phaser';
import { ROAD_LANE_COUNT, ROAD_LANE_WIDTH, ROAD_SHOULDER, STREET_VERGE_WIDTH } from './layouts';

export const STREET_SURFACE = 'street-surface';
export const STREET_LAMP = 'street-lamp';

const SURFACE_TILE_WIDTH = 256;
const VEHICLES = [
  { key: 'street-car-teal', kind: 'car', width: 60, height: 32, paint: '#5c9696', trim: '#9fc6bb' },
  { key: 'street-car-red', kind: 'car', width: 60, height: 32, paint: '#ae6c70', trim: '#e5a49b' },
  { key: 'street-car-blue', kind: 'car', width: 60, height: 32, paint: '#627da3', trim: '#a4b9d3' },
  { key: 'street-van-cream', kind: 'van', width: 77, height: 41, paint: '#c5b28e', trim: '#eedbbc' },
  { key: 'street-van-green', kind: 'van', width: 77, height: 41, paint: '#77916c', trim: '#b2c69b' },
  { key: 'street-pickup', kind: 'pickup', width: 77, height: 35, paint: '#b98465', trim: '#deb48d' },
  { key: 'street-bus-gold', kind: 'bus', width: 108, height: 46, paint: '#b58b55', trim: '#e2bb75' },
  { key: 'street-bus-mint', kind: 'bus', width: 108, height: 46, paint: '#5d8c86', trim: '#a8c5a9' },
] as const;

export const STREET_VEHICLES = VEHICLES.map(({ key }) => key);

function paintTexture(scene: Phaser.Scene, key: string, width: number, height: number,
  paint: (ctx: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  paint(texture.getContext());
  texture.refresh().setFilter(Phaser.Textures.FilterMode.NEAREST);
}

export function prepareStreetTextures(scene: Phaser.Scene, sidewalkWidth: number, roadWidth: number) {
  const width = SURFACE_TILE_WIDTH;
  const height = sidewalkWidth * 2 + STREET_VERGE_WIDTH + roadWidth;
  paintTexture(scene, STREET_SURFACE, width, height, (ctx) => {
    const random = new Phaser.Math.RandomDataGenerator(['street-surface']);
    const near = 0;
    const road = near + sidewalkWidth;
    const far = road + roadWidth;

    ctx.fillStyle = '#84975e';
    ctx.fillRect(0, 0, width, height);
    const grass = scene.textures.get('yard-grass').getSourceImage();
    if (grass instanceof HTMLImageElement || grass instanceof HTMLCanvasElement) {
      const pattern = ctx.createPattern(grass, 'repeat');
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, far + sidewalkWidth, width, STREET_VERGE_WIDTH);
      }
    }

    ctx.fillStyle = '#4b5156';
    ctx.fillRect(0, road, width, roadWidth);
    for (let lane = 0; lane < ROAD_LANE_COUNT; lane++) {
      const y = road + ROAD_SHOULDER + lane * ROAD_LANE_WIDTH;
      ctx.fillStyle = lane % 2 === 0 ? '#555a60' : '#53585d';
      ctx.fillRect(0, y, width, ROAD_LANE_WIDTH);
      ctx.fillStyle = '#50555a';
      ctx.fillRect(0, y + 15, width, 4);
      ctx.fillRect(0, y + ROAD_LANE_WIDTH - 19, width, 4);
    }
    for (let i = 0; i < 680; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#d9d5c312' : '#20272d1c';
      ctx.fillRect(random.between(0, width - 1), random.between(road, far - 1), random.between(1, 4), 1);
    }

    for (const sidewalk of [near, far]) {
      ctx.fillStyle = '#d2c4b4';
      ctx.fillRect(0, sidewalk, width, sidewalkWidth);
      for (let row = 0; row < 3; row++) {
        const y = sidewalk + row * 14;
        ctx.fillStyle = '#e6daca';
        ctx.fillRect(0, y, width, 2);
        ctx.fillStyle = '#b8a99b';
        ctx.fillRect(0, y + 12, width, 1);
        for (let x = row % 2 === 0 ? 0 : 32; x < width; x += 64) {
          ctx.fillRect(x, y + 2, 1, 10);
          ctx.fillStyle = '#e6daca';
          ctx.fillRect(x + 1, y + 2, 1, 10);
          ctx.fillStyle = '#b8a99b';
        }
      }
    }
    ctx.fillStyle = '#aa9d8e';
    ctx.fillRect(0, near, width, 2);
    ctx.fillRect(0, far + sidewalkWidth - 2, width, 2);
    ctx.fillStyle = '#eee2cd';
    ctx.fillRect(0, road - 5, width, 3);
    ctx.fillRect(0, far, width, 3);
    ctx.fillStyle = '#8d827a';
    ctx.fillRect(0, road - 2, width, 2);
    ctx.fillRect(0, far + 3, width, 2);
  });

  paintTexture(scene, STREET_LAMP, 44, 76, (ctx) => {
    ctx.fillStyle = '#383c373b';
    ctx.fillRect(13, 68, 26, 7);
    ctx.fillRect(16, 66, 18, 10);
    ctx.fillStyle = '#393e42';
    ctx.fillRect(15, 66, 14, 7);
    ctx.fillRect(18, 62, 8, 8);
    ctx.fillRect(19, 13, 6, 53);
    ctx.fillRect(21, 9, 19, 5);
    ctx.fillRect(24, 6, 15, 5);
    ctx.fillStyle = '#777a74';
    ctx.fillRect(20, 14, 2, 50);
    ctx.fillRect(17, 67, 10, 2);
    ctx.fillRect(22, 10, 15, 2);
    ctx.fillStyle = '#393e42';
    ctx.fillRect(29, 10, 14, 6);
    ctx.fillStyle = '#e4bb75';
    ctx.fillRect(31, 15, 10, 3);
    ctx.fillStyle = '#fae4ae';
    ctx.fillRect(33, 16, 6, 2);
  });

  for (const vehicle of VEHICLES) {
    paintTexture(scene, vehicle.key, vehicle.width, vehicle.height, (ctx) => drawVehicle(ctx, vehicle));
  }
}

function drawVehicle(ctx: CanvasRenderingContext2D, vehicle: typeof VEHICLES[number]) {
  const { width, height, kind, paint, trim } = vehicle;
  const front = width - 4;
  const bottom = height - 8;

  ctx.fillStyle = '#20272d5c';
  ctx.fillRect(5, 10, width - 7, height - 12);
  ctx.fillRect(9, height - 2, width - 17, 2);
  ctx.fillStyle = '#2e3137';
  ctx.fillRect(11, bottom - 1, 11, 6);
  ctx.fillRect(width - 22, bottom - 1, 11, 6);
  ctx.fillRect(1, 8, width - 2, bottom - 8);
  ctx.fillRect(4, 4, width - 8, bottom - 2);
  ctx.fillStyle = paint;
  ctx.fillRect(3, 8, width - 6, bottom - 8);
  ctx.fillRect(6, 5, width - 12, bottom - 6);
  ctx.fillStyle = '#2e31374d';
  ctx.fillRect(4, bottom - 5, width - 8, 6);

  ctx.fillStyle = '#394b53';
  if (kind === 'car') {
    ctx.fillRect(12, 7, width - 27, bottom - 13);
    ctx.fillStyle = trim;
    ctx.fillRect(18, 6, width - 39, bottom - 15);
    ctx.fillRect(front - 8, 10, 7, 2);
  } else {
    const windshield = kind === 'bus' ? 11 : 13;
    ctx.fillRect(front - windshield, 7, windshield - 2, bottom - 11);
    ctx.fillStyle = trim;
    ctx.fillRect(6, 6, front - windshield - 7, kind === 'pickup' ? 3 : bottom - 16);
    if (kind === 'bus') {
      for (let x = 9; x < front - 20; x += 15) {
        ctx.fillStyle = '#394b53';
        ctx.fillRect(x, bottom - 12, 12, 7);
        ctx.fillStyle = '#72919a';
        ctx.fillRect(x + 1, bottom - 11, 10, 2);
      }
    }
    if (kind === 'pickup') {
      ctx.fillStyle = '#524d48';
      ctx.fillRect(7, 9, 29, bottom - 16);
      ctx.fillStyle = '#736455';
      ctx.fillRect(9, 11, 25, 2);
      ctx.fillRect(9, bottom - 11, 25, 2);
      ctx.fillStyle = trim;
      ctx.fillRect(40, 8, 17, bottom - 15);
    }
  }

  ctx.fillStyle = '#83a6ae';
  ctx.fillRect(front - (kind === 'car' ? 15 : 12), 9, 4, 2);
  ctx.fillStyle = '#f6e8ba';
  ctx.fillRect(front, 9, 3, 4);
  ctx.fillRect(front, bottom - 5, 3, 4);
  ctx.fillStyle = '#a85155';
  ctx.fillRect(2, 9, 3, 4);
  ctx.fillRect(2, bottom - 5, 3, 4);
}
