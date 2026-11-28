import Phaser from 'phaser';
import { getWalkableBounds, type HouseLayout } from '../world/layouts';
import type { TimeOfDay } from '../world/timeOfDay';

interface LightingTone {
  red: number;
  green: number;
  blue: number;
  shade: number;
  streetLights: number;
  indoorWarmth: number;
}

const TONES: Record<TimeOfDay, LightingTone> = {
  morning: { red: 176, green: 65, blue: 44, shade: 0, streetLights: 0, indoorWarmth: 0 },
  sunset: { red: 176, green: 65, blue: 44, shade: 0.29, streetLights: 0.68, indoorWarmth: 0.12 },
  evening: { red: 16, green: 23, blue: 56, shade: 0.63, streetLights: 1, indoorWarmth: 0.22 },
};

const AMBIENT_DEPTH = 2000;
export const LIGHT_GLOW_DEPTH = AMBIENT_DEPTH + 1;
const TRANSITION_MS = 3200;
const LIGHT_SWITCH_MS = 200;

interface RoomLight {
  surfaces: Phaser.GameObjects.Rectangle[];
  enabled: boolean;
  level: number;
}

function setTint(surface: Phaser.GameObjects.Rectangle, color: number, opacity: number) {
  surface.setVisible(opacity > 0);
  if (surface.visible && (surface.fillColor !== color || surface.fillAlpha !== opacity)) {
    surface.setFillStyle(color, opacity);
  }
}

export class WorldLighting {
  private readonly scene: Phaser.Scene;
  private readonly exterior: Phaser.GameObjects.Rectangle[];
  private readonly rooms = new Map<string, RoomLight>();
  private readonly tone: LightingTone;
  private readonly panMargin: number;
  private phase: TimeOfDay;
  private layout: HouseLayout | null = null;
  private bounds: ReturnType<typeof getWalkableBounds> | null = null;
  private viewWidth = 0;
  private viewHeight = 0;

  constructor(scene: Phaser.Scene, phase: TimeOfDay, panMargin: number) {
    this.scene = scene;
    this.phase = phase;
    this.panMargin = panMargin;
    this.tone = { ...TONES[phase] };
    this.exterior = Array.from({ length: 4 }, () => this.addShade('outdoor-lighting'));
  }

  setLayout(layout: HouseLayout, darkRooms: ReadonlySet<string>) {
    this.clearRooms();
    this.layout = layout;
    this.bounds = getWalkableBounds(layout);
    this.viewWidth = 0;
    for (const room of layout.rooms) {
      if (!room.lightingAreas?.length) continue;
      const enabled = !darkRooms.has(room.id);
      const surfaces = room.lightingAreas.map(({ x, y, width, height }) =>
        this.addShade(`room-lighting-${room.id}`).setPosition(x, y).setSize(width, height));
      this.rooms.set(room.id, { surfaces, enabled, level: Number(enabled) });
    }
  }

  setRoomLights(darkRooms: ReadonlySet<string>) {
    for (const [id, light] of this.rooms) {
      const enabled = !darkRooms.has(id);
      if (enabled === light.enabled) continue;
      light.enabled = enabled;
      this.scene.tweens.killTweensOf(light);
      this.scene.tweens.add({ targets: light, level: Number(enabled), duration: LIGHT_SWITCH_MS, ease: 'Sine.easeInOut' });
    }
  }

  setPhase(phase: TimeOfDay) {
    if (this.phase === phase) return;
    this.phase = phase;
    this.scene.tweens.killTweensOf(this.tone);
    this.scene.tweens.add({
      targets: this.tone,
      ...TONES[phase],
      duration: TRANSITION_MS,
      ease: 'Sine.easeInOut',
    });
  }

  update(camera: Phaser.Cameras.Scene2D.Camera) {
    const { red, green, blue, shade, streetLights, indoorWarmth } = this.tone;
    if (shade > 0) this.fitExterior(camera.width / camera.zoomX, camera.height / camera.zoomY);
    const outdoorColor = Phaser.Display.Color.GetColor(Math.round(red), Math.round(green), Math.round(blue));
    for (const surface of this.exterior) setTint(surface, outdoorColor, shade);

    const night = TONES.evening;
    for (const { level, surfaces } of this.rooms.values()) {
      const warmth = level * indoorWarmth;
      const opacity = (1 - level) * night.shade + warmth;
      // Weight the gold and night tints by their opacity so they fade together.
      const mix = opacity > 0 ? warmth / opacity : 0;
      const color = Phaser.Display.Color.GetColor(
        Math.round(Phaser.Math.Linear(night.red, 255, mix)),
        Math.round(Phaser.Math.Linear(night.green, 207, mix)),
        Math.round(Phaser.Math.Linear(night.blue, 136, mix)),
      );
      for (const surface of surfaces) setTint(surface, color, opacity);
    }
    return streetLights;
  }

  private addShade(name: string) {
    return this.scene.add.rectangle(0, 0, 1, 1).setOrigin(0).setDepth(AMBIENT_DEPTH).setName(name).setVisible(false);
  }

  private fitExterior(width: number, height: number) {
    if (!this.layout || !this.bounds || (this.viewWidth === width && this.viewHeight === height)) return;
    this.viewWidth = width;
    this.viewHeight = height;
    const { left: houseLeft, width: houseWidth, height: houseBottom } = this.layout;
    const houseRight = houseLeft + houseWidth;
    // Extend the four outdoor areas beyond every view reachable by the panning camera.
    const left = this.bounds.x - this.panMargin - width;
    const right = this.bounds.x + this.bounds.width + this.panMargin + width;
    const top = this.bounds.y - this.panMargin - height;
    const bottom = this.bounds.y + this.bounds.height + this.panMargin + height;
    const [above, below, west, east] = this.exterior;
    above.setPosition(left, top).setSize(right - left, -top);
    below.setPosition(left, houseBottom).setSize(right - left, bottom - houseBottom);
    west.setPosition(left, 0).setSize(houseLeft - left, houseBottom);
    east.setPosition(houseRight, 0).setSize(right - houseRight, houseBottom);
  }

  private clearRooms() {
    for (const light of this.rooms.values()) {
      this.scene.tweens.killTweensOf(light);
      light.surfaces.forEach((surface) => surface.destroy());
    }
    this.rooms.clear();
  }

  destroy() {
    this.scene.tweens.killTweensOf(this.tone);
    this.exterior.forEach((surface) => surface.destroy());
    this.clearRooms();
  }
}
