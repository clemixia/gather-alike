import Phaser from 'phaser';
import { SceneryImage, SceneryLayer } from '../engine/Scenery';
import { LIGHT_GLOW_DEPTH } from '../engine/WorldLighting';
import type { Position } from './callRange';
import { ROAD_LANE_COUNT, ROAD_LANE_WIDTH, ROAD_SHOULDER, STREET_VERGE_WIDTH, type getStreetLayout } from './layouts';
import { getVehicleLightTexture, prepareStreetTextures, STREET_CROSSING_SURFACE, STREET_LAMP, STREET_LAMP_GLOW,
  STREET_SURFACE, STREET_VEHICLES } from './streetArt';

type StreetLayout = ReturnType<typeof getStreetLayout>;

interface Lane {
  y: number;
  direction: -1 | 1;
  speed: number;
  entry: number;
  exit: number;
  spacing: number;
  vehicles: Phaser.GameObjects.Image[];
}

const TILE_CHUNK_WIDTH = 1024;
const LAMP_SPACING = 320;
const FAR_LAMP_OFFSET = 44;
const VEHICLE_GAP = 18;
const CROSSWALK_STOP_GAP = 14;

export class Street {
  private readonly scene: Phaser.Scene;
  private readonly layout: StreetLayout;
  private readonly scenery: Phaser.GameObjects.GameObject[] = [];
  private readonly lanes: Lane[] = [];
  private readonly lampLights: SceneryImage[] = [];
  private readonly vehicleLights = new Map<Phaser.GameObjects.Image, SceneryImage>();
  private lightStrength = 0;

  constructor(scene: Phaser.Scene, layout: StreetLayout, lawn: { x: number; width: number }) {
    this.scene = scene;
    this.layout = layout;
    const { nearSidewalk, road } = layout;
    const left = lawn.x;
    const right = lawn.x + lawn.width;
    prepareStreetTextures(scene, nearSidewalk.height, road.height);

    this.drawSurface(left, right);
    this.placeLights(left, right);

    for (let index = 0; index < ROAD_LANE_COUNT; index++) {
      const direction = index < ROAD_LANE_COUNT / 2 ? -1 : 1;
      const lane: Lane = {
        y: road.y + ROAD_SHOULDER + (index + 0.5) * ROAD_LANE_WIDTH,
        direction,
        speed: index === 0 || index === ROAD_LANE_COUNT - 1 ? 144 : 184,
        entry: direction > 0 ? left - 120 : -right - 120,
        exit: direction > 0 ? right + 120 : -left + 120,
        spacing: Phaser.Math.Between(240, 520),
        vehicles: [],
      };
      // Store vehicles front to back in the direction of travel.
      for (let position = lane.exit - lane.spacing; position > lane.entry;
        position -= Phaser.Math.Between(240, 520)) {
        this.spawnVehicle(lane, position);
      }
      this.lanes.push(lane);
    }
  }

  setLightStrength(strength: number) {
    if (this.lightStrength === strength) return;
    const visible = strength > 0;
    for (const light of this.lampLights) light.setAlpha(strength).setVisible(visible);
    for (const [vehicle, light] of this.vehicleLights) {
      if (visible && this.lightStrength === 0) light.x = vehicle.x;
      light.setAlpha(strength).setVisible(visible);
    }
    this.lightStrength = strength;
  }

  update(delta: number, local: Position, partners: readonly Position[]) {
    const { crosswalk } = this.layout;
    const atCrosswalk = ({ x, y }: Position) => x >= crosswalk.x - 6 && x <= crosswalk.x + crosswalk.width + 6 &&
      y >= crosswalk.y - 20 && y <= crosswalk.y + crosswalk.height + 20;
    const pedestrian = atCrosswalk(local) || partners.some(atCrosswalk);
    const seconds = Math.min(delta / 1000, 0.1);

    for (const lane of this.lanes) {
      const { direction, vehicles } = lane;
      const stopLine = (direction > 0 ? crosswalk.x : -(crosswalk.x + crosswalk.width)) - CROSSWALK_STOP_GAP;
      let nextRear = Infinity;
      for (const vehicle of vehicles) {
        const position = vehicle.x * direction;
        const halfWidth = vehicle.width / 2;
        const front = position + halfWidth;
        let limit = nextRear - VEHICLE_GAP;
        if (pedestrian && front <= stopLine) limit = Math.min(limit, stopLine);
        const space = Math.max(0, limit - front);
        const travel = Math.min(space, Math.min(lane.speed, space * 5) * seconds);
        vehicle.x = (position + travel) * direction;
        if (this.lightStrength > 0) {
          const light = this.vehicleLights.get(vehicle);
          if (light) light.x = vehicle.x;
        }
        nextRear = position + travel - halfWidth;
      }

      while (vehicles[0] && vehicles[0].x * direction > lane.exit) vehicles.shift()?.destroy();
      const tail = vehicles.at(-1);
      if (!tail || tail.x * direction >= lane.entry + lane.spacing) {
        this.spawnVehicle(lane, lane.entry);
        lane.spacing = Phaser.Math.Between(240, 520);
      }
    }
  }

  destroy() {
    for (const lane of this.lanes) lane.vehicles.forEach((vehicle) => vehicle.destroy());
    this.scenery.forEach((object) => object.destroy());
    this.lampLights.forEach((light) => light.destroy());
  }

  private spawnVehicle(lane: Lane, position: number) {
    const texture = Phaser.Utils.Array.GetRandom(STREET_VEHICLES);
    const vehicle = this.scene.add.existing(new SceneryImage(this.scene, position * lane.direction, lane.y, texture))
      .setFlipX(lane.direction < 0).setDepth(lane.y + 9).setName('street-vehicle');
    const light = this.addLight(vehicle.x, vehicle.y, getVehicleLightTexture(vehicle.width, vehicle.height), 'street-vehicle-light')
      .setFlipX(vehicle.flipX);
    this.vehicleLights.set(vehicle, light);
    vehicle.once(Phaser.GameObjects.Events.DESTROY, () => {
      light.destroy();
      this.vehicleLights.delete(vehicle);
    });
    lane.vehicles.push(vehicle);
  }

  private addLight(x: number, y: number, texture: string, name: string) {
    return this.scene.add.existing(new SceneryImage(this.scene, x, y, texture))
      .setDepth(LIGHT_GLOW_DEPTH).setName(name).setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(this.lightStrength).setVisible(this.lightStrength > 0);
  }

  private addTiles(left: number, right: number, texture: string, offset: number) {
    const { nearSidewalk, farSidewalk } = this.layout;
    const top = nearSidewalk.y;
    const height = farSidewalk.y + farSidewalk.height + STREET_VERGE_WIDTH - top;
    for (let x = left; x < right; x += TILE_CHUNK_WIDTH) {
      const width = Math.min(TILE_CHUNK_WIDTH, right - x);
      const tile = new Phaser.GameObjects.TileSprite(this.scene, x, top, width, height, texture)
        .setOrigin(0, 0).setName(texture).setTilePosition(offset + x - left, 0);
      const area = new Phaser.Geom.Rectangle(x, top, width, height);
      this.scenery.push(this.scene.add.existing(new SceneryLayer(this.scene, [tile], area)).setDepth(-999));
    }
  }

  private drawSurface(left: number, right: number) {
    const { road, crosswalk } = this.layout;
    const bottom = road.y + road.height;
    const median = road.y + road.height / 2;
    const margin = 11;
    const west = crosswalk.x - margin;
    const east = crosswalk.x + crosswalk.width + margin;

    this.addTiles(left, west, STREET_SURFACE, 0);
    this.addTiles(west, east, STREET_CROSSING_SURFACE, west - left);
    this.addTiles(east, right, STREET_SURFACE, east - left);

    const g = new Phaser.GameObjects.Graphics(this.scene).setName('street-markings');
    g.fillStyle(0xede2cc, 0.92);
    for (let y = road.y + 10; y + 10 <= bottom - 8; y += 20) {
      g.fillRect(crosswalk.x + 4, y, crosswalk.width - 8, 10);
    }
    g.fillRect(east + 3, road.y + ROAD_SHOULDER, 3, ROAD_LANE_WIDTH * 2 - 6);
    g.fillRect(west - 6, median + 6, 3, ROAD_LANE_WIDTH * 2 - 6);

    for (const y of [road.y - 10, bottom]) {
      g.fillStyle(0xb5a08d).fillRect(crosswalk.x, y, crosswalk.width, 10);
      g.fillStyle(0xe0c5a2).fillRect(crosswalk.x + 2, y, crosswalk.width - 4, 10);
      g.fillStyle(0xa88a68);
      for (let x = crosswalk.x + 6; x < crosswalk.x + crosswalk.width - 4; x += 7) {
        g.fillRect(x, y + 2, 2, 2);
        g.fillRect(x, y + 6, 2, 2);
      }
    }
    const area = new Phaser.Geom.Rectangle(west - 6, road.y - 10, east - west + 12, road.height + 20);
    this.scenery.push(this.scene.add.existing(new SceneryLayer(this.scene, [g], area)).setDepth(-998));
  }

  private placeLights(left: number, right: number) {
    const { nearSidewalk, farSidewalk, crosswalk } = this.layout;
    const center = crosswalk.x + crosswalk.width / 2;
    const anchor = center - LAMP_SPACING / 2;
    const start = anchor + Math.ceil((left - anchor) / LAMP_SPACING) * LAMP_SPACING;
    const nearEdge = nearSidewalk.y - 9;
    const farEdge = farSidewalk.y + farSidewalk.height + 10;
    for (let x = start; x + FAR_LAMP_OFFSET < right; x += LAMP_SPACING) {
      this.scenery.push(this.scene.add.existing(new SceneryImage(this.scene, x, nearEdge, STREET_LAMP))
        .setOrigin(0.5, 1).setDepth(nearEdge).setName('street-light'));
      this.scenery.push(this.scene.add.existing(new SceneryImage(this.scene, x + FAR_LAMP_OFFSET, farEdge, STREET_LAMP))
        .setOrigin(0.5, 1).setDepth(farEdge).setFlipX(true).setName('street-light'));
      this.lampLights.push(this.addLight(x, nearEdge, STREET_LAMP_GLOW, 'street-lamp-light').setOrigin(0.5, 0.75));
      this.lampLights.push(this.addLight(x + FAR_LAMP_OFFSET, farEdge, STREET_LAMP_GLOW, 'street-lamp-light')
        .setOrigin(0.5, 0.75).setFlipX(true));
    }
  }
}
