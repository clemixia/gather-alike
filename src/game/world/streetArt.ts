import Phaser from 'phaser';
import { ROAD_LANE_COUNT, ROAD_LANE_WIDTH, ROAD_SHOULDER, STREET_VERGE_WIDTH } from './layouts';

export const STREET_SURFACE = 'street-surface';
export const STREET_LAMP = 'street-lamp';
export const STREET_LAMP_GLOW = 'street-lamp-glow';
export const STREET_CROSSING_SURFACE = 'street-crossing-surface';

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

export function getVehicleLightTexture(width: number, height: number) {
  return `street-vehicle-light-${width}x${height}`;
}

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
  paintTexture(scene, STREET_CROSSING_SURFACE, width, height, (ctx) => {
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

  paintTexture(scene, STREET_SURFACE, width, height, (ctx) => {
    const base = scene.textures.get(STREET_CROSSING_SURFACE).getSourceImage();
    if (base instanceof HTMLCanvasElement) ctx.drawImage(base, 0, 0);
    const median = sidewalkWidth + roadWidth / 2;
    ctx.fillStyle = '#dfd4bfd1';
    ctx.fillRect(0, sidewalkWidth + 7, width, 2);
    ctx.fillRect(0, sidewalkWidth + roadWidth - 9, width, 2);
    for (let x = 16; x < width; x += 64) {
      ctx.fillRect(x, median - ROAD_LANE_WIDTH - 1, 28, 3);
      ctx.fillRect(x, median + ROAD_LANE_WIDTH - 1, 28, 3);
    }
    ctx.fillStyle = '#d5ad67';
    ctx.fillRect(0, median - 4, width, 2);
    ctx.fillRect(0, median + 3, width, 2);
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

  paintTexture(scene, STREET_LAMP_GLOW, 160, 128, (ctx) => {
    // The anchor is (80, 96), aligning the bright strip with the lamp head.
    paintGlow(ctx, 94, 96, 60, 30, '255, 194, 106', 0.33);
    paintGlow(ctx, 94, 37, 28, 24, '255, 201, 118', 0.54);
    ctx.fillStyle = '#ffe5a0';
    ctx.fillRect(89, 36, 10, 3);
    ctx.fillStyle = '#fff5ce';
    ctx.fillRect(91, 36, 6, 2);
  });

  for (const vehicle of VEHICLES) {
    paintTexture(scene, vehicle.key, vehicle.width, vehicle.height, (ctx) => drawVehicle(ctx, vehicle));
    prepareVehicleLights(scene, vehicle.width, vehicle.height);
  }
}

function paintGlow(ctx: CanvasRenderingContext2D, x: number, y: number, radiusX: number, radiusY: number,
  color: string, opacity: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radiusX, radiusY);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, `rgba(${color}, ${opacity})`);
  glow.addColorStop(0.55, `rgba(${color}, ${opacity * 0.35})`);
  glow.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function prepareVehicleLights(scene: Phaser.Scene, width: number, height: number) {
  const beamLength = 54;
  const padding = 16;
  paintTexture(scene, getVehicleLightTexture(width, height), width + beamLength * 2, height + padding * 2, (ctx) => {
    const front = beamLength + width - 3;
    const rear = beamLength + 2;
    const beam = ctx.createLinearGradient(front, 0, front + beamLength, 0);
    beam.addColorStop(0, 'rgba(255, 225, 150, 0.53)');
    beam.addColorStop(0.35, 'rgba(255, 216, 132, 0.24)');
    beam.addColorStop(1, 'rgba(255, 216, 132, 0)');

    for (const lampY of [9, height - 13]) {
      const y = padding + lampY + 1;
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(front, y - 2);
      ctx.lineTo(front + beamLength, y - 11);
      ctx.lineTo(front + beamLength, y + 11);
      ctx.lineTo(front, y + 2);
      ctx.closePath();
      ctx.fill();
      paintGlow(ctx, front, y, 8, 6, '255, 216, 135', 0.52);
      paintGlow(ctx, rear, y, 12, 7, '255, 72, 66', 0.43);
      ctx.fillStyle = '#fff4cf';
      ctx.fillRect(front, y - 1, 2, 3);
      ctx.fillStyle = '#ff7269';
      ctx.fillRect(rear, y - 1, 2, 3);
    }
  });
}

function drawVehicle(ctx: CanvasRenderingContext2D, vehicle: typeof VEHICLES[number]) {
  const { width, height, kind, paint, trim } = vehicle;
  const front = width - 4;
  const bottom = height - 8;
  const middle = Math.floor((5 + bottom) / 2);

  ctx.fillStyle = '#20272d5c';
  ctx.fillRect(5, 10, width - 7, height - 12);
  ctx.fillRect(9, height - 2, width - 17, 2);
  for (const x of [11, width - 22]) {
    ctx.fillStyle = '#2e3137';
    ctx.fillRect(x, bottom - 1, 11, 6);
    ctx.fillStyle = '#48505a';
    ctx.fillRect(x + 3, bottom + 2, 5, 1);
  }
  ctx.fillStyle = '#2e3137';
  ctx.fillRect(1, 8, width - 2, bottom - 8);
  ctx.fillRect(4, 4, width - 8, bottom - 2);
  ctx.fillStyle = paint;
  ctx.fillRect(3, 8, width - 6, bottom - 8);
  ctx.fillRect(6, 5, width - 12, bottom - 6);
  ctx.fillStyle = '#fff2d93b';
  ctx.fillRect(7, 5, width - 14, 1);
  ctx.fillStyle = '#2e31374d';
  ctx.fillRect(4, bottom - 5, width - 8, 6);
  ctx.fillRect(7, bottom - 2, width - 14, 1);

  switch (kind) {
    case 'car': drawCarCabin(ctx, trim); break;
    case 'van': drawVanRoof(ctx, trim, bottom); break;
    case 'pickup': drawPickupBed(ctx, trim, bottom); break;
    case 'bus': drawBusRoof(ctx, trim, bottom); break;
  }

  const mirror = front - (kind === 'bus' ? 5 : 15);
  ctx.fillStyle = '#2e3137';
  ctx.fillRect(mirror, 2, 4, 4);
  ctx.fillRect(mirror, bottom - 1, 4, 4);
  ctx.fillStyle = trim;
  ctx.fillRect(mirror + 1, 3, 2, 1);
  ctx.fillRect(mirror + 1, bottom, 2, 1);

  ctx.fillStyle = '#394047';
  ctx.fillRect(front, middle - 3, 3, 7);
  ctx.fillRect(1, middle - 2, 3, 5);
  ctx.fillStyle = '#788085';
  ctx.fillRect(front + 1, middle - 2, 1, 5);
  ctx.fillStyle = '#d9d6c5';
  ctx.fillRect(2, middle - 1, 1, 3);

  for (const y of [9, bottom - 5]) {
    ctx.fillStyle = '#d3ab74';
    ctx.fillRect(front, y, 3, 4);
    ctx.fillStyle = '#fff2c9';
    ctx.fillRect(front + 1, y, 2, 3);
    ctx.fillStyle = '#a85155';
    ctx.fillRect(2, y, 3, 4);
    ctx.fillStyle = '#e69183';
    ctx.fillRect(2, y, 1, 3);
  }
}

function drawWindshield(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
  ctx.fillStyle = '#303e47';
  ctx.fillRect(x + 1, y, width - 2, height);
  ctx.fillRect(x, y + 2, width, height - 4);
  ctx.fillStyle = '#536c77';
  ctx.fillRect(x + 1, y + 2, width - 2, height - 4);
  ctx.fillStyle = '#8faeb1';
  ctx.fillRect(x + 2, y + 2, width - 4, 2);
  ctx.fillRect(x + 3, y + 4, 2, 2);
  ctx.fillRect(x + 2, y + 6, 2, 2);
  ctx.fillStyle = '#303e47';
  ctx.fillRect(x + width - 2, y + 4, 1, height - 8);
}

function drawCarCabin(ctx: CanvasRenderingContext2D, trim: string) {
  drawWindshield(ctx, 13, 7, 10, 13);
  drawWindshield(ctx, 36, 7, 12, 13);
  ctx.fillStyle = trim;
  ctx.fillRect(21, 6, 17, 13);
  ctx.fillRect(48, 10, 5, 1);
  ctx.fillRect(7, 10, 5, 1);
  ctx.fillStyle = '#364952';
  ctx.fillRect(25, 9, 9, 6);
  ctx.fillStyle = '#78959b';
  ctx.fillRect(26, 10, 7, 2);
  ctx.fillStyle = '#fff2d955';
  ctx.fillRect(22, 7, 15, 1);
  ctx.fillStyle = '#2e313765';
  ctx.fillRect(21, 18, 17, 2);
  ctx.fillRect(49, 16, 5, 1);
}

function drawVanRoof(ctx: CanvasRenderingContext2D, trim: string, bottom: number) {
  const roofEdge = bottom - 7;
  ctx.fillStyle = '#303e47';
  ctx.fillRect(7, 7, 54, roofEdge - 7);
  ctx.fillStyle = trim;
  ctx.fillRect(8, 8, 51, roofEdge - 9);
  ctx.fillStyle = '#fff2d978';
  ctx.fillRect(10, 9, 47, 1);
  ctx.fillRect(11, roofEdge - 6, 32, 1);
  ctx.fillStyle = '#303e474a';
  ctx.fillRect(12, 13, 32, 1);
  ctx.fillRect(12, 18, 32, 1);
  ctx.fillRect(48, 10, 1, roofEdge - 12);

  drawWindshield(ctx, 60, 7, 11, bottom - 12);
  ctx.fillStyle = '#3d4e57';
  ctx.fillRect(48, roofEdge, 12, 3);
  ctx.fillStyle = '#a9b9b7';
  ctx.fillRect(50, roofEdge, 8, 1);
  ctx.fillStyle = '#303e4766';
  ctx.fillRect(42, roofEdge + 1, 1, 5);
  ctx.fillRect(35, roofEdge + 3, 4, 1);
}

function drawPickupBed(ctx: CanvasRenderingContext2D, trim: string, bottom: number) {
  ctx.fillStyle = trim;
  ctx.fillRect(6, 7, 31, bottom - 12);
  ctx.fillStyle = '#494440';
  ctx.fillRect(8, 9, 27, bottom - 16);
  ctx.fillStyle = '#75665a';
  for (let y = 11; y < bottom - 8; y += 3) ctx.fillRect(10, y, 23, 1);
  ctx.fillStyle = '#9b7b66';
  ctx.fillRect(8, 10, 2, bottom - 18);
  ctx.fillRect(33, 10, 2, bottom - 18);

  drawWindshield(ctx, 37, 8, 7, bottom - 13);
  drawWindshield(ctx, 55, 7, 11, bottom - 11);
  ctx.fillStyle = trim;
  ctx.fillRect(42, 7, 14, bottom - 13);
  ctx.fillRect(66, 11, 5, 1);
  ctx.fillStyle = '#fff2d97a';
  ctx.fillRect(44, 8, 10, 1);
  ctx.fillStyle = '#303e475d';
  ctx.fillRect(43, bottom - 8, 12, 2);
  ctx.fillRect(68, 18, 3, 1);
}

function drawBusRoof(ctx: CanvasRenderingContext2D, trim: string, bottom: number) {
  const windowY = bottom - 12;
  ctx.fillStyle = trim;
  ctx.fillRect(7, 6, 85, windowY - 5);
  ctx.fillStyle = '#fff2d96b';
  ctx.fillRect(9, 7, 81, 1);
  ctx.fillStyle = '#303e4747';
  ctx.fillRect(9, windowY - 2, 81, 1);
  ctx.fillRect(22, 9, 1, windowY - 11);
  ctx.fillRect(80, 9, 1, windowY - 11);

  // Roof-mounted air unit and hatch are visible from above.
  ctx.fillStyle = '#5d6361';
  ctx.fillRect(44, 11, 24, 10);
  ctx.fillStyle = '#c5c4ac';
  ctx.fillRect(45, 11, 22, 8);
  ctx.fillStyle = '#8b968c';
  for (let x = 48; x <= 64; x += 4) ctx.fillRect(x, 13, 2, 4);
  ctx.fillStyle = '#666b61';
  ctx.fillRect(28, 13, 9, 7);
  ctx.fillStyle = '#ece0bb';
  ctx.fillRect(29, 13, 7, 4);

  drawWindshield(ctx, 92, 7, 10, bottom - 11);
  for (let x = 9; x < 87; x += 13) {
    ctx.fillStyle = '#394b53';
    ctx.fillRect(x, windowY, 10, 7);
    ctx.fillStyle = '#8faeb1';
    ctx.fillRect(x + 1, windowY + 1, 8, 1);
  }
  ctx.fillStyle = '#303e4788';
  ctx.fillRect(88, windowY - 2, 1, 11);
  ctx.fillStyle = '#e2d5b9';
  ctx.fillRect(9, bottom - 3, 71, 1);
}
