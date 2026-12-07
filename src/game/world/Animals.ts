import Phaser from 'phaser';
import type { Position } from './callRange';
import { FRONT_DOOR, getStreetLayout, type HouseLayout, type WallRect } from './layouts';
import { getOutsideLawnBounds } from './outside';

const ANIMAL_TEXTURE = 'yard-animals';
const FRAME_WIDTH = 40;
const FRAME_HEIGHT = 32;
const FRAMES_PER_ANIMAL = 6;
const CLEARANCE = 18;
const SHADOW_DEPTH = -995;
const VIEW_MARGIN = 80;

const SPECIES = {
  dog: { row: 0, speed: 54, cadence: 88, pause: [1800, 4200], stride: [72, 235], shadow: 23 },
  cat: { row: 1, speed: 62, cadence: 82, pause: [2200, 5100], stride: [60, 205], shadow: 20 },
  rabbit: { row: 2, speed: 39, cadence: 320, pause: [1000, 2900], stride: [66, 245], shadow: 14 },
  bird: { row: 3, speed: 86, cadence: 90, pause: [1300, 3800], stride: [135, 450], shadow: 11 },
  'rabbit-kit': { row: 4, speed: 34, cadence: 260, pause: [1000, 2600], stride: [50, 195], shadow: 10 },
} as const;

type Species = keyof typeof SPECIES;
type Rect = Phaser.Geom.Rectangle;

interface Habitat {
  bounds: Rect;
  blockers: Rect[];
}

interface Animal {
  species: Species;
  habitat: Habitat;
  body: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  spot: Position;
  heading: number;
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

function area(left: number, top: number, right: number, bottom: number) {
  return new Phaser.Geom.Rectangle(left, top, right - left, bottom - top);
}

function buildHabitats(layout: HouseLayout, obstacles: WallRect[]) {
  const { bounds, gate, playground, garden } = layout.property;
  const lawn = getOutsideLawnBounds(layout);
  const { nearSidewalk, farSidewalk } = getStreetLayout(layout);
  const farEdge = farSidewalk.y + farSidewalk.height;
  const left = bounds.x;
  const top = bounds.y;
  const right = left + bounds.width;
  const bottom = gate.y;
  const pathLeft = FRONT_DOOR.x - FRONT_DOOR.span / 2;
  const pathRight = FRONT_DOOR.x + FRONT_DOOR.span / 2;
  const path = area(pathLeft - CLEARANCE, layout.height - CLEARANCE,
    pathRight + CLEARANCE, nearSidewalk.y);
  const propFootprints = obstacles.map(({ x, y, w, h }) => new Phaser.Geom.Rectangle(
    x - w / 2 - CLEARANCE, y - h / 2 - CLEARANCE, w + 2 * CLEARANCE, h + 2 * CLEARANCE,
  ));
  const expanded = ({ x, y, width, height }: typeof bounds) => new Phaser.Geom.Rectangle(
    x - CLEARANCE, y - CLEARANCE, width + 2 * CLEARANCE, height + 2 * CLEARANCE,
  );

  const yard = area(left + 30, top + 23, right - 30, bottom - 28);
  const pets: Habitat = {
    bounds: yard,
    blockers: [
      path,
      expanded({ x: layout.left, y: 0, width: layout.width, height: layout.height }),
      ...propFootprints.filter((rect) => Phaser.Geom.Intersects.RectangleToRectangle(yard, rect)),
    ],
  };

  const field = area(lawn.x + 32, lawn.y + 32, lawn.x + lawn.width - 32, lawn.y + lawn.height - 32);
  const wildlife: Habitat = {
    bounds: field,
    blockers: [
      path,
      area(left - 26, top - 58, right + 26, bottom + 45),
      area(lawn.x, nearSidewalk.y - 22, lawn.x + lawn.width, farEdge + 28),
      ...propFootprints,
    ],
  };

  return {
    pets,
    wildlife,
    petSpawns: [
      { species: 'dog', zone: area(playground.x + playground.width + 19, layout.height + 34,
        pathLeft - 21, bottom - 48) },
      { species: 'cat', zone: area(pathRight + 22, layout.height + 32, garden.x - 20, bottom - 48) },
      { species: 'dog', zone: area(left + 42, layout.height - 251, layout.left - 32, layout.height - 60) },
      { species: 'cat', zone: area(layout.left + layout.width + 32, layout.height - 251,
        right - 42, layout.height - 60) },
    ] as const,
    // The spawn bands spread wildlife around the compound and into the open meadows.
    // Once spawned, they can travel anywhere in their shared habitat that has a clear route.
    wildSpawns: [
      { zone: area(left - 665, top - 80, left - 42, bottom + 82), adults: 4, kits: 2, birds: 3 },
      { zone: area(right + 42, top - 80, right + 665, bottom + 82), adults: 4, kits: 2, birds: 3 },
      { zone: area(left - 320, top - 630, right + 320, top - 74), adults: 4, kits: 2, birds: 3 },
      { zone: area(left - 285, bottom + 58, right + 285, nearSidewalk.y - 31), adults: 3, kits: 1, birds: 3 },
      { zone: area(field.left + 230, farEdge + 65, field.right - 230, field.bottom - 100), adults: 2, kits: 1, birds: 3 },
    ],
  };
}

export class Animals {
  private readonly scene: Phaser.Scene;
  private readonly animals: Animal[] = [];
  private readonly random = new Phaser.Math.RandomDataGenerator();
  private readonly route = new Phaser.Geom.Line();

  constructor(scene: Phaser.Scene, layout: HouseLayout, obstacles: WallRect[]) {
    this.scene = scene;
    if (!scene.textures.exists(ANIMAL_TEXTURE)) return;
    scene.textures.get(ANIMAL_TEXTURE).setFilter(Phaser.Textures.FilterMode.NEAREST);
    const { pets, wildlife, petSpawns, wildSpawns } = buildHabitats(layout, obstacles);

    for (const { species, zone } of petSpawns) this.spawn(species, pets, zone);
    for (const { zone, adults, kits, birds } of wildSpawns) {
      for (let i = 0; i < adults; i++) {
        const parent = this.spawn('rabbit', wildlife, zone);
        if (i < kits) {
          const nearby = parent ? area(parent.x - 75, parent.y - 75, parent.x + 75, parent.y + 75) : zone;
          this.spawn('rabbit-kit', wildlife, nearby, zone);
        }
      }
      for (let i = 0; i < birds; i++) this.spawn('bird', wildlife, zone);
    }
  }

  update(delta: number) {
    const view = this.scene.cameras.main.worldView;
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
          animal.destination = this.nextDestination(animal);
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
        if (species === 'rabbit' || species === 'rabbit-kit') {
          const hops = Math.max(1, Math.round(duration / art.cadence));
          const step = progress * hops;
          const phase = step % 1;
          // Push off and land once per hop, with the paws gathering at its ends.
          travel = (Math.floor(step) + Phaser.Math.SmoothStep(phase, 0, 1)) / hops;
          lift = (species === 'rabbit-kit' ? 6 : 8) * Math.sin(phase * Math.PI);
          frame = 2 + Math.floor(phase * 4);
        } else if (species === 'bird') {
          lift = 42 * Math.sin(progress * Math.PI);
        }
        x = Phaser.Math.Linear(spot.x, destination.x, travel);
        y = Phaser.Math.Linear(spot.y, destination.y, travel);
      }

      // Roaming continues off-screen without sending sprite changes to the renderer.
      const visible = x >= view.left - VIEW_MARGIN && x <= view.right + VIEW_MARGIN &&
        y >= view.top - VIEW_MARGIN && y <= view.bottom + VIEW_MARGIN;
      if (body.visible !== visible) {
        body.setVisible(visible);
        shadow.setVisible(visible);
      }
      if (!visible) continue;

      const textureFrame = art.row * FRAMES_PER_ANIMAL + frame;
      if (Number(body.frame.name) !== textureFrame) body.setFrame(textureFrame);
      body.setPosition(x, y - lift);
      const depth = Math.floor(y);
      if (body.depth !== depth) body.setDepth(depth);
      shadow.setPosition(x, y).setAlpha(0.72 - lift / 75);
    }
  }

  destroy() {
    for (const { body, shadow } of this.animals) {
      body.destroy();
      shadow.destroy();
    }
    this.animals.length = 0;
  }

  private spawn(species: Species, habitat: Habitat, zone: Rect, fallback = zone) {
    const spot = this.pickSpawn(habitat, zone) ?? this.pickSpawn(habitat, fallback) ??
      this.pickSpawn(habitat, habitat.bounds);
    if (!spot) return null;

    const art = SPECIES[species];
    const body = this.scene.add.image(spot.x, spot.y, ANIMAL_TEXTURE, art.row * FRAMES_PER_ANIMAL)
      .setOrigin(0.5, 29 / FRAME_HEIGHT).setName(`yard-animal-${species}`)
      .setFlipX(this.random.frac() < 0.5).setDepth(Math.floor(spot.y));
    const shadow = this.scene.add.ellipse(spot.x, spot.y, art.shadow, 5, 0x30362e, 0.3).setDepth(SHADOW_DEPTH);
    this.animals.push({
      species, habitat, body, shadow, spot, heading: this.random.realInRange(-Math.PI, Math.PI),
      destination: null, elapsed: 0, duration: this.random.between(art.pause[0], art.pause[1]),
    });
    return spot;
  }

  private pickSpawn(habitat: Habitat, zone: Rect) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = this.random.realInRange(zone.left, zone.right);
      const y = this.random.realInRange(zone.top, zone.bottom);
      if (!habitat.bounds.contains(x, y) || habitat.blockers.some((box) => box.contains(x, y))) continue;
      if (!this.animals.some(({ spot }) => Phaser.Math.Distance.Squared(spot.x, spot.y, x, y) < 27 ** 2)) {
        return { x, y };
      }
    }
    return null;
  }

  private nextDestination(animal: Animal) {
    const { spot, heading, habitat } = animal;
    const [minStride, maxStride] = SPECIES[animal.species].stride;
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = attempt < 4 ? heading + this.random.realInRange(-1, 1)
        : this.random.realInRange(-Math.PI, Math.PI);
      // Keep exploring in the same general direction. Try shorter turns in tight spaces.
      const distance = attempt < 16 ? this.random.realInRange(minStride, maxStride)
        : this.random.realInRange(26, minStride);
      const x = spot.x + Math.cos(angle) * distance;
      const y = spot.y + Math.sin(angle) * distance;
      if (!habitat.bounds.contains(x, y)) continue;
      this.route.setTo(spot.x, spot.y, x, y);
      if (habitat.blockers.some((box) => Phaser.Geom.Intersects.LineToRectangle(this.route, box))) continue;
      animal.heading = angle;
      return { x, y };
    }
    return null;
  }
}
