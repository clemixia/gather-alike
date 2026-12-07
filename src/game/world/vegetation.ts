import Phaser from 'phaser';
import { groupGroundScenery, SceneryImage } from '../engine/Scenery';
import type { Position } from './callRange';
import { getStreetLayout, type HouseLayout, type WallRect } from './layouts';
import { getOutsideLawnBounds } from './outside';
import {
  BUSH_TEXTURES, FIELD_GRASS_SIZE, FIELD_GRASS_TEXTURES, GRASS_TEXTURES, PLANT_SHADOW, TREE_TEXTURES,
  prepareVegetationTextures,
} from './vegetationArt';

type PlantTexture = typeof TREE_TEXTURES[number] | typeof BUSH_TEXTURES[number];
type Planting = readonly [texture: PlantTexture, x: number, y: number, scale: number];
interface FieldTree extends Position {
  texture: typeof TREE_TEXTURES[number];
  scale: number;
}

const GROVE_SPACING = 166;
const TREE_REMOVAL_FRACTION = 0.2;

// The offsets follow the gate so every house style shares the same planting beds.
const TREES: readonly Planting[] = [
  ['tree-birch', -328, -625, 0.94], ['tree-oak', -344, -457, 1.05], ['tree-fir', -349, -270, 0.91],
  ['tree-maple', -347, -157, 0.84], ['tree-fir', -220, -706, 0.9], ['tree-oak', 204, -695, 0.9],
  ['tree-maple', 344, -537, 1.04], ['tree-fir', 350, -366, 1.04], ['tree-birch', 330, -201, 1.05],
  ['tree-oak', 351, -154, 0.81],
  ['tree-oak', -560, -613, 1.07], ['tree-birch', -473, -521, 0.9], ['tree-fir', -743, -471, 1.04],
  ['tree-maple', -550, -333, 0.97], ['tree-oak', -658, -213, 1.11], ['tree-birch', -837, -168, 1.05],
  ['tree-fir', -515, -113, 0.89], ['tree-maple', -710, 109, 0.93], ['tree-fir', -888, 75, 0.86],
  ['tree-fir', 499, -620, 0.97], ['tree-oak', 619, -563, 1.09], ['tree-fir', 810, -502, 1.12],
  ['tree-birch', 519, -420, 0.96], ['tree-maple', 710, -324, 0.94], ['tree-oak', 511, -230, 0.96],
  ['tree-fir', 600, -143, 1.1], ['tree-birch', 854, -119, 1.08], ['tree-oak', 685, 85, 0.98],
  ['tree-oak', -308, 120, 0.92], ['tree-birch', -499, 91, 0.87],
  ['tree-maple', 294, 100, 0.88], ['tree-fir', 475, 139, 0.9],
];

const BUSHES: readonly Planting[] = [
  ['bush-laurel', -302, -580, 0.9], ['bush-sage', -348, -419, 1], ['bush-flowering', -319, -230, 0.87],
  ['bush-flowering', -384, -119, 0.82], ['bush-laurel', 330, -589, 0.96], ['bush-sage', 378, -481, 1.07],
  ['bush-flowering', 310, -148, 0.96], ['bush-sage', 384, -95, 0.93],
  ['bush-flowering', -84, 60, 0.82], ['bush-laurel', -204, 94, 1.1], ['bush-sage', -189, 120, 0.79],
  ['bush-sage', -357, 48, 0.99], ['bush-laurel', -385, 68, 0.83],
  ['bush-flowering', 105, 56, 0.86], ['bush-laurel', 196, 121, 1.04], ['bush-sage', 249, 69, 0.86],
  ['bush-flowering', 388, 97, 0.95], ['bush-laurel', 431, 59, 1.1],
];

const FAR_TREES: readonly Planting[] = [
  ['tree-oak', -646, 144, 1.04], ['tree-birch', -415, 113, 0.94], ['tree-fir', -246, 158, 0.98],
  ['tree-maple', 241, 137, 0.94], ['tree-fir', 426, 161, 1.06], ['tree-oak', 630, 155, 1.01],
  ['tree-maple', -541, 291, 0.93], ['tree-oak', -172, 325, 0.96], ['tree-birch', 126, 269, 1.02],
  ['tree-maple', 520, 313, 1.04],
];

function thinFieldTrees(trees: readonly FieldTree[], anchors: readonly Position[]) {
  const removeCount = Math.round((trees.length + anchors.length) * TREE_REMOVAL_FRACTION);
  const keepCount = Math.max(0, trees.length - removeCount);
  const distanceSquared = Phaser.Math.Distance.Squared;
  const candidates = trees.map((tree) => ({
    tree,
    nearest: anchors.reduce((distance, anchor) => Math.min(distance,
      distanceSquared(tree.x, tree.y, anchor.x, anchor.y)), Infinity),
  }));
  const kept = new Set<FieldTree>();

  // Keep the trees that fill the widest gaps first, starting with the planted anchors.
  while (kept.size < keepCount) {
    let farthest = 0;
    for (let i = 1; i < candidates.length; i++) {
      if (candidates[i].nearest > candidates[farthest].nearest) farthest = i;
    }
    const [{ tree }] = candidates.splice(farthest, 1);
    kept.add(tree);
    for (const candidate of candidates) {
      candidate.nearest = Math.min(candidate.nearest,
        distanceSquared(tree.x, tree.y, candidate.tree.x, candidate.tree.y));
    }
  }

  return trees.filter((tree) => kept.has(tree));
}

export function buildVegetation(scene: Phaser.Scene, layout: HouseLayout) {
  prepareVegetationTextures(scene);
  const visuals: Phaser.GameObjects.Image[] = [];
  const ground: SceneryImage[] = [];
  const obstacles: WallRect[] = [];
  const fieldTreeTrunks: WallRect[] = [];
  const treeBases: Position[] = [];
  const bushBases: Position[] = [];
  const random = new Phaser.Math.RandomDataGenerator(['house-planting']);
  const { bounds, gate } = layout.property;
  const { nearSidewalk, farSidewalk } = getStreetLayout(layout);
  const farEdge = farSidewalk.y + farSidewalk.height;
  const right = bounds.x + bounds.width;
  const treeTextures = [...TREE_TEXTURES];
  const bushTextures = [...BUSH_TEXTURES];
  const grassTextures = [...GRASS_TEXTURES];

  function addPlant(texture: PlantTexture, x: number, y: number, scale: number) {
    const tree = texture.startsWith('tree-');
    const plant = scene.add.existing(new SceneryImage(scene, x, y, texture))
      .setOrigin(0.5, 1).setScale(scale).setDepth(y).setName(texture);
    visuals.push(plant);
    ground.push(new SceneryImage(scene, x + 8, y + 1, PLANT_SHADOW)
      .setDisplaySize(plant.displayWidth * (tree ? 0.76 : 0.9), tree ? 22 : 9)
      .setDepth(-1000.5).setName(PLANT_SHADOW));

    (tree ? treeBases : bushBases).push({ x, y });
    if (tree) {
      const trunk = { x, y: y - 6, w: Math.round(17 * scale), h: 10 };
      if (x > bounds.x && x < right && y < nearSidewalk.y) obstacles.push(trunk);
      else fieldTreeTrunks.push(trunk);
    }
  }

  for (const [texture, x, y, scale] of [...TREES, ...BUSHES]) addPlant(texture, gate.x + x, gate.y + y, scale);
  for (const [texture, x, y, scale] of FAR_TREES) addPlant(texture, gate.x + x, farEdge + y, scale);

  // Add looser clusters around trees in the open fields and on the far verge.
  for (const [, x, y] of TREES) {
    if (Math.abs(x) < 440) continue;
    const bush = random.pick(bushTextures);
    const offsetX = x < 0 ? 40 : -40;
    addPlant(bush, gate.x + x + offsetX, gate.y + y + random.between(8, 16), random.realInRange(0.8, 1.17));
  }
  for (const [, x, y] of FAR_TREES) {
    addPlant(random.pick(bushTextures), gate.x + x + 43, farEdge + y - 66, 0.9);
  }

  // Keep the path, pavement, house, and the two front yard activity areas open.
  const fields = [
    [bounds.x - 880, layout.left - 46, bounds.y - 20, layout.height],
    [layout.left + layout.width + 46, right + 880, bounds.y - 20, layout.height],
    [bounds.x - 880, bounds.x - 25, layout.height, gate.y + 23],
    [right + 25, right + 880, layout.height, gate.y + 23],
    [bounds.x - 880, gate.x - gate.span / 2 - 25, gate.y + 23, nearSidewalk.y - 18],
    [gate.x + gate.span / 2 + 25, right + 880, gate.y + 23, nearSidewalk.y - 18],
    [bounds.x - 880, right + 880, bounds.y - 215, bounds.y - 23],
    [bounds.x - 880, right + 880, farEdge + 40, farEdge + 410],
  ];
  for (const [left, edge, top, bottom] of fields) {
    for (let y = top + 23; y + 24 < bottom; y += 53) {
      for (let x = left + 25; x + 26 < edge; x += 67) {
        if (random.frac() < 0.2) continue;
        const grass = new SceneryImage(scene, x + random.between(-23, 23), y + random.between(-22, 22), random.pick(grassTextures))
          .setOrigin(0.5, 1).setFlipX(random.frac() < 0.5).setDepth(-997).setName('field-grass');
        ground.push(grass);
      }
    }
  }

  const lawn = getOutsideLawnBounds(layout);
  const lawnRight = lawn.x + lawn.width;
  const lawnBottom = lawn.y + lawn.height;
  const fieldRandom = new Phaser.Math.RandomDataGenerator(['outer fields']);
  const fieldTextures = [...FIELD_GRASS_TEXTURES];
  for (let y = lawn.y; y < lawnBottom; y += FIELD_GRASS_SIZE) {
    for (let x = lawn.x; x < lawnRight; x += FIELD_GRASS_SIZE) {
      const patch = new SceneryImage(scene, x, y, fieldRandom.pick(fieldTextures))
        .setOrigin(0, 0).setDepth(-1001.5).setName('field-grass-patch');
      patch.setCrop(0, 0, Math.min(FIELD_GRASS_SIZE, lawnRight - x), Math.min(FIELD_GRASS_SIZE, lawnBottom - y));
      ground.push(patch);
    }
  }

  function canPlant(x: number, y: number, tree: boolean) {
    const fenceMargin = tree ? 54 : 23;
    const nearCompound = x > bounds.x - fenceMargin && x < right + fenceMargin &&
      y > bounds.y - fenceMargin && y < gate.y + (tree ? 125 : 24);
    const nearPavement = y > nearSidewalk.y - (tree ? 28 : 18) && y < farEdge + (tree ? 152 : 34);
    const nearPath = y >= gate.y && y < nearSidewalk.y && Math.abs(x - gate.x) < gate.span / 2 + (tree ? 64 : 32);
    return !nearCompound && !nearPavement && !nearPath && x > lawn.x + 24 && x < lawnRight - 24 && y < lawnBottom - 14;
  }

  function hasNeighbor(bases: Position[], x: number, y: number, radius: number) {
    return bases.some((base) => (base.x - x) ** 2 + (base.y - y) ** 2 < radius ** 2);
  }

  // Scatter trees and understory across the full lawn, with room between crowns.
  const fieldTrees: FieldTree[] = [];
  const plannedTreeBases = [...treeBases];
  for (let row = lawn.y + 130; row < lawnBottom; row += GROVE_SPACING) {
    for (let column = lawn.x + 75; column < lawnRight; column += GROVE_SPACING) {
      const x = column + fieldRandom.between(-52, 52);
      const y = row + fieldRandom.between(-45, 45);
      if (fieldRandom.frac() > 0.13 && canPlant(x, y, true) && !hasNeighbor(plannedTreeBases, x, y, 108)) {
        const tree = { texture: fieldRandom.pick(treeTextures), x, y, scale: fieldRandom.realInRange(0.78, 1.13) };
        fieldTrees.push(tree);
        plannedTreeBases.push(tree);
      }
      const shrubX = x + fieldRandom.between(35, 67) * fieldRandom.sign();
      const shrubY = y + fieldRandom.between(14, 51);
      if (canPlant(shrubX, shrubY, false) && !hasNeighbor(plannedTreeBases, shrubX, shrubY, 36) &&
        !hasNeighbor(bushBases, shrubX, shrubY, 32)) {
        addPlant(fieldRandom.pick(bushTextures), shrubX, shrubY, fieldRandom.realInRange(0.78, 1.13));
      }
    }
  }

  for (const { texture, x, y, scale } of thinFieldTrees(fieldTrees, treeBases)) addPlant(texture, x, y, scale);

  return { visuals: [...visuals, ...groupGroundScenery(scene, ground)], obstacles, fieldTreeTrunks };
}
