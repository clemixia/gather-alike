import Phaser from 'phaser';

export const TREE_TEXTURES = ['tree-oak', 'tree-maple', 'tree-birch', 'tree-fir'] as const;
export const BUSH_TEXTURES = ['bush-laurel', 'bush-flowering', 'bush-sage'] as const;
export const GRASS_TEXTURES = ['grass-blades', 'grass-fan', 'grass-reeds'] as const;
export const FIELD_GRASS_TEXTURES = ['field-grass-a', 'field-grass-b', 'field-grass-c'] as const;
export const FIELD_GRASS_SIZE = 256;
export const PLANT_SHADOW = 'plant-shadow';

type Canvas = CanvasRenderingContext2D;
type LeafCluster = readonly [x: number, y: number, radiusX: number, radiusY: number];
type Foliage = readonly [edge: string, shade: string, leaf: string, light: string];

const OAK: Foliage = ['#324f3b', '#416545', '#62834e', '#8ea65f'];
const MAPLE: Foliage = ['#634b37', '#93613f', '#b88046', '#dfac60'];
const BIRCH: Foliage = ['#3c533a', '#657a43', '#8c9b50', '#b2b76d'];
const FIR: Foliage = ['#294b3e', '#355f4a', '#497258', '#729167'];

function paintTexture(scene: Phaser.Scene, key: string, width: number, height: number, paint: (ctx: Canvas) => void) {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  paint(texture.getContext());
  texture.refresh().setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function pixelOval(ctx: Canvas, x: number, y: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color;
  for (let row = -ry; row < ry; row += 2) {
    const radius = Math.max(1, Math.round(rx * Math.sqrt(1 - ((row + 1) / ry) ** 2)));
    ctx.fillRect(x - radius, y + row, radius * 2, 2);
  }
}

function foliage(ctx: Canvas, clusters: readonly LeafCluster[], colors: Foliage, seed: string) {
  const [edge, shade, leaf, light] = colors;
  const random = new Phaser.Math.RandomDataGenerator([seed]);
  for (const [x, y, rx, ry] of clusters) pixelOval(ctx, x, y, rx, ry, edge);
  for (const [x, y, rx, ry] of clusters) {
    pixelOval(ctx, x, y - 1, rx - 2, ry - 2, shade);
    pixelOval(ctx, x - 2, y - 3, Math.round(rx * 0.8), Math.round(ry * 0.77), leaf);
    pixelOval(ctx, x - Math.round(rx / 5), y - Math.round(ry / 3), Math.round(rx * 0.51),
      Math.round(ry * 0.34), light);
  }
  for (const [x, y, rx, ry] of clusters) {
    for (let i = 0; i < rx; i += 3) {
      ctx.fillStyle = i % 2 === 0 ? light : shade;
      const dx = random.between(-Math.floor(rx / 2), Math.floor(rx / 2));
      const dy = random.between(-Math.floor(ry / 2), Math.floor(ry / 2));
      ctx.fillRect(x + dx, y + dy, random.between(2, 5), 2);
    }
  }
}

function trunk(ctx: Canvas, x: number, base: number, bark: string, litBark: string) {
  ctx.fillStyle = '#4c4337';
  ctx.fillRect(x - 5, base - 52, 11, 46);
  ctx.fillRect(x - 7, base - 14, 15, 10);
  ctx.fillRect(x - 10, base - 7, 21, 5);
  ctx.fillStyle = bark;
  ctx.fillRect(x - 3, base - 49, 7, 44);
  ctx.fillRect(x - 7, base - 11, 11, 6);
  ctx.fillStyle = litBark;
  ctx.fillRect(x - 3, base - 48, 2, 36);
  ctx.fillRect(x - 6, base - 10, 2, 4);
  ctx.fillStyle = '#4c4337';
  ctx.fillRect(x + 1, base - 19, 3, 2);
  ctx.fillRect(x - 3, base - 27, 4, 2);
}

function firBough(ctx: Canvas, y: number, width: number, height: number) {
  const [edge, shade, leaf, light] = FIR;
  for (let row = 0; row < height; row += 2) {
    const radius = Math.max(2, Math.round(row / height * width / 2));
    ctx.fillStyle = edge;
    ctx.fillRect(43 - radius, y + row, radius * 2 + 1, 2);
    if (radius < 5 || row > height - 6) continue;
    ctx.fillStyle = shade;
    ctx.fillRect(46 - radius, y + row, radius * 2 - 5, 2);
    ctx.fillStyle = leaf;
    ctx.fillRect(45 - radius, y + row, radius + Math.floor(radius / 3), 2);
    if (row % 8 === 4) {
      ctx.fillStyle = light;
      ctx.fillRect(46 - radius, y + row, Math.max(2, Math.floor(radius / 2)), 2);
    }
  }
}

export function prepareVegetationTextures(scene: Phaser.Scene) {
  paintTexture(scene, 'tree-oak', 118, 116, (ctx) => {
    trunk(ctx, 59, 116, '#805e42', '#ae8257');
    foliage(ctx, [[58, 31, 30, 26], [34, 47, 29, 25], [86, 45, 28, 28],
      [33, 68, 26, 21], [73, 73, 36, 24], [52, 52, 29, 28]], OAK, 'oak');
  });
  paintTexture(scene, 'tree-maple', 103, 112, (ctx) => {
    trunk(ctx, 51, 112, '#78543e', '#ad8258');
    foliage(ctx, [[49, 28, 22, 24], [27, 41, 23, 23], [71, 37, 24, 21],
      [77, 59, 22, 22], [35, 66, 27, 22], [52, 54, 23, 25]], MAPLE, 'maple');
  });
  paintTexture(scene, 'tree-birch', 74, 119, (ctx) => {
    trunk(ctx, 37, 119, '#c2b6a1', '#e8d8bb');
    foliage(ctx, [[31, 23, 16, 21], [45, 40, 19, 23], [26, 48, 18, 21],
      [40, 65, 24, 24], [29, 71, 16, 17]], BIRCH, 'birch');
  });
  paintTexture(scene, 'tree-fir', 86, 129, (ctx) => {
    trunk(ctx, 43, 129, '#7a6047', '#ac8759');
    firBough(ctx, 52, 81, 56);
    firBough(ctx, 32, 66, 56);
    firBough(ctx, 16, 47, 48);
    firBough(ctx, 3, 34, 43);
  });

  paintTexture(scene, 'bush-laurel', 46, 28, (ctx) => {
    foliage(ctx, [[13, 17, 12, 9], [25, 11, 13, 10], [35, 16, 10, 9]], OAK, 'laurel');
  });
  paintTexture(scene, 'bush-flowering', 44, 26, (ctx) => {
    foliage(ctx, [[11, 15, 10, 8], [24, 11, 12, 10], [34, 15, 9, 8]], OAK, 'flowering bush');
    for (const [x, y] of [[8, 11], [19, 15], [23, 6], [32, 9], [37, 17]]) {
      ctx.fillStyle = '#d38481';
      ctx.fillRect(x, y + 1, 5, 3);
      ctx.fillRect(x + 1, y, 3, 5);
      ctx.fillStyle = '#f1c3ac';
      ctx.fillRect(x + 2, y + 1, 2, 2);
    }
  });
  paintTexture(scene, 'bush-sage', 40, 25, (ctx) => {
    foliage(ctx, [[11, 16, 10, 7], [20, 10, 10, 9], [30, 15, 9, 8]], FIR, 'sage');
  });

  GRASS_TEXTURES.forEach((key, index) => {
    paintTexture(scene, key, 16, 11, (ctx) => {
      ctx.fillStyle = '#596b4240';
      ctx.fillRect(2, 8, 13, 2);
      ctx.fillStyle = '#657b47';
      ctx.fillRect(7, 3 - index, 2, 6 + index);
      ctx.fillRect(4, 7, 3, 2);
      ctx.fillRect(9, 6, 3, 3);
      ctx.fillStyle = '#778c4f';
      ctx.fillRect(3, 5 - (index % 2), 2, 3 + (index % 2));
      ctx.fillRect(11, 4 - index, 2, 4 + index);
      ctx.fillStyle = '#a6ab65';
      ctx.fillRect(7, 2 - index, 1, 3);
      ctx.fillRect(12, 4 - index, 1, 2);
    });
  });

  paintTexture(scene, PLANT_SHADOW, 80, 24, (ctx) => {
    pixelOval(ctx, 40, 12, 40, 11, '#394a3730');
    pixelOval(ctx, 34, 11, 25, 7, '#394a372e');
  });
  for (const key of FIELD_GRASS_TEXTURES) {
    paintTexture(scene, key, FIELD_GRASS_SIZE, FIELD_GRASS_SIZE, (ctx) => {
      const random = new Phaser.Math.RandomDataGenerator([key]);
      for (let i = 0; i < 12; i++) {
        const x = random.between(16, FIELD_GRASS_SIZE - 16);
        const y = random.between(10, FIELD_GRASS_SIZE - 10);
        pixelOval(ctx, x, y, random.between(7, 16), random.between(4, 9), '#74864d25');
      }
      for (let i = 0; i < 33; i++) {
        const tuft = scene.textures.get(GRASS_TEXTURES[i % GRASS_TEXTURES.length]).getSourceImage();
        if (tuft instanceof HTMLCanvasElement) {
          ctx.drawImage(tuft, random.between(0, FIELD_GRASS_SIZE - tuft.width),
            random.between(0, FIELD_GRASS_SIZE - tuft.height));
        }
      }
    });
  }
}
