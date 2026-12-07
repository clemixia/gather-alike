import Phaser from 'phaser';
import type { Position } from './callRange';
import { FRONT_DOOR, getStreetLayout, type HouseLayout, type WallRect } from './layouts';

const ANIMAL_TEXTURE = 'yard-animals';
const FRAME_WIDTH = 40;
const FRAME_HEIGHT = 32;
const FRAMES_PER_ANIMAL = 6;
const CLEARANCE = 16;
const SHADOW_DEPTH = -995;

const SPECIES = {
  dog: { row: 0, speed: 54, cadence: 88, pause: [1800, 4200], shadow: 23 },
  cat: { row: 1, speed: 62, cadence: 82, pause: [2200, 5100], shadow: 20 },
  rabbit: { row: 2, speed: 39, cadence: 320, pause: [1000, 2900], shadow: 14 },
  bird: { row: 3, speed: 74, cadence: 90, pause: [1300, 3800], shadow: 11 },
} as const;

type Species = keyof typeof SPECIES;
type Patch = readonly [species: Species, left: number, top: number, right: number, bottom: number];

interface Animal {
  species: Species;
  patch: Phaser.Geom.Rectangle;
  blockers: Phaser.Geom.Rectangle[];
  body: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  spot: Position;
  destination: Position | null;
  elapsed: number;
  duration: number;
}

export function preloadAnimals(scene: Phaser.Scene) {
  scene.load.spritesheet(ANIMAL_TEXTURE, '/assets/outside/animals.png', {
    frameWidth: FRAME_WIDTH,
    frameHeight: FRAME_HEIGHT,
  });
}

function grassPatches(layout: HouseLayout): Patch[] {
  const { bounds, gate, playground, garden } = layout.property;
  const pathLeft = FRONT_DOOR.x - FRONT_DOOR.span / 2;
  const pathRight = FRONT_DOOR.x + FRONT_DOOR.span / 2;
  const verge = getStreetLayout(layout).nearSidewalk.y;
  // Use the grass strips beside the play area and garden, then the side lawns
  // and the meadow below the fence. Every patch stays on one side of the path.
  return [
    ['dog', playground.x + playground.width + 14, layout.height + 33, pathLeft - 20, gate.y - 45],
    ['cat', pathRight + 20, layout.height + 26, garden.x - 16, gate.y - 48],
    ['rabbit', bounds.x + 32, layout.height - 237, layout.left - 29, layout.height - 55],
    ['rabbit', layout.left + layout.width + 29, layout.height - 237, bounds.x + bounds.width - 32, layout.height - 55],
    ['bird', pathLeft - 178, gate.y + 43, pathLeft - 47, verge - 42],
    ['bird', pathRight + 47, gate.y + 43, pathRight + 178, verge - 42],
  ];
}

export class Animals {
  private readonly animals: Animal[] = [];
  private readonly random = new Phaser.Math.RandomDataGenerator();
  private readonly route = new Phaser.Geom.Line();

  constructor(scene: Phaser.Scene, layout: HouseLayout, obstacles: WallRect[]) {
    if (!scene.textures.exists(ANIMAL_TEXTURE)) return;
    scene.textures.get(ANIMAL_TEXTURE).setFilter(Phaser.Textures.FilterMode.NEAREST);
    const blocked = obstacles.map(({ x, y, w, h }) => new Phaser.Geom.Rectangle(
      x - w / 2 - CLEARANCE, y - h / 2 - CLEARANCE, w + 2 * CLEARANCE, h + 2 * CLEARANCE,
    ));

    for (const [species, left, top, right, bottom] of grassPatches(layout)) {
      if (right <= left || bottom <= top) continue;
      const patch = new Phaser.Geom.Rectangle(left, top, right - left, bottom - top);
      const blockers = blocked.filter((obstacle) => Phaser.Geom.Intersects.RectangleToRectangle(patch, obstacle));
      const spot = this.pickSpot(patch, blockers);
      if (!spot) continue;
      const art = SPECIES[species];
      const body = scene.add.image(spot.x, spot.y, ANIMAL_TEXTURE, art.row * FRAMES_PER_ANIMAL)
        .setOrigin(0.5, 29 / FRAME_HEIGHT).setName(`yard-animal-${species}`)
        .setFlipX(this.random.frac() < 0.5).setDepth(Math.floor(spot.y));
      const shadow = scene.add.ellipse(spot.x, spot.y, art.shadow, 5, 0x30362e, 0.3).setDepth(SHADOW_DEPTH);
      this.animals.push({
        species, patch, blockers, body, shadow, spot, destination: null, elapsed: 0,
        duration: this.random.between(art.pause[0], art.pause[1]),
      });
    }
  }

  update(delta: number) {
    for (const animal of this.animals) {
      const { species, body, shadow } = animal;
      const art = SPECIES[species];
      animal.elapsed += Math.min(delta, 100);
      if (animal.elapsed >= animal.duration) {
        animal.elapsed -= animal.duration;
        if (animal.destination) {
          animal.spot = animal.destination;
          animal.destination = null;
          animal.duration = this.random.between(art.pause[0], art.pause[1]);
        } else {
          animal.destination = this.pickSpot(animal.patch, animal.blockers, animal.spot);
          const { spot, destination } = animal;
          animal.duration = destination ? Phaser.Math.Distance.BetweenPoints(spot, destination) / art.speed * 1000 : 500;
          if (destination) body.setFlipX(destination.x < spot.x);
        }
      }

      const { spot, destination, elapsed, duration } = animal;
      const progress = elapsed / duration;
      let x = spot.x;
      let y = spot.y;
      let lift = 0;
      let frame = progress >= 0.48 && progress <= 0.72 ? 1 : 0;
      if (destination) {
        let travel = progress;
        frame = 2 + Math.floor(elapsed / art.cadence) % 4;
        if (species === 'rabbit') {
          const hops = Math.max(1, Math.round(duration / art.cadence));
          const step = progress * hops;
          const phase = step % 1;
          // Push off and land once per hop, with the paws gathering at its ends.
          travel = (Math.floor(step) + Phaser.Math.SmoothStep(phase, 0, 1)) / hops;
          lift = 8 * Math.sin(phase * Math.PI);
          frame = 2 + Math.floor(phase * 4);
        } else if (species === 'bird') {
          lift = 28 * Math.sin(progress * Math.PI);
        }
        x = Phaser.Math.Linear(spot.x, destination.x, travel);
        y = Phaser.Math.Linear(spot.y, destination.y, travel);
      }

      const textureFrame = art.row * FRAMES_PER_ANIMAL + frame;
      if (Number(body.frame.name) !== textureFrame) body.setFrame(textureFrame);
      body.setPosition(x, y - lift);
      const depth = Math.floor(y);
      if (body.depth !== depth) body.setDepth(depth);
      shadow.setPosition(x, y).setAlpha(0.72 - lift / 65);
    }
  }

  destroy() {
    for (const { body, shadow } of this.animals) {
      body.destroy();
      shadow.destroy();
    }
    this.animals.length = 0;
  }

  private pickSpot(patch: Phaser.Geom.Rectangle, blockers: Phaser.Geom.Rectangle[], from?: Position) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const x = this.random.realInRange(patch.left, patch.right);
      const y = this.random.realInRange(patch.top, patch.bottom);
      if (from && Phaser.Math.Distance.Squared(from.x, from.y, x, y) < 24 ** 2) continue;
      this.route.setTo(from?.x ?? x, from?.y ?? y, x, y);
      // Validate the whole segment so short runs cannot cut through a tree or fence.
      if (!blockers.some((box) => Phaser.Geom.Intersects.LineToRectangle(this.route, box))) return { x, y };
    }
    return null;
  }
}
