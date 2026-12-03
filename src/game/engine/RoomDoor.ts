import type Phaser from 'phaser';
import { FRONT_GATE, type Doorway } from '../world/layouts';
import type { Position } from '../world/callRange';

const CONTACT_EPSILON = 0.5;
const TRAVEL_MS = 200;
const APPROACH_LEAD_MS = TRAVEL_MS / 2;
const ENTRY_SWING_ANGLE = Math.PI / 3;
const ENTRY_FACE_HEIGHT = 46;
const DOOR_OUTLINE_WIDTH = 2;
const DOOR_SHADOW_PADDING = 4;
const ROOM_DOOR_CENTER_CLEARANCE = 5;

const OUTLINE = 0x59402f;
const TRIM = 0xc49160;
// Shade the wall's center colors toward the door wood.
const HINGE_TRIM_COLORS = [0xc99873, 0xdcbd97, 0xdfc4a0, 0xd2ab83];
const WOOD = 0x98623f;
const BRASS = 0xe9c883;
const GATE_METAL = 0x34383b;
const GATE_HIGHLIGHT = 0x696b69;
const GATE_TIMBER = 0xb47c4e;
const GATE_GRAIN = 0x8c5739;

type FurnitureDepthInBounds = (left: number, top: number, right: number, bottom: number) => number;

export class RoomDoor {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly leaves: Phaser.GameObjects.Graphics[];
  private readonly doorway: Doorway;
  private readonly body: Phaser.Physics.Arcade.StaticBody;
  private readonly furnitureDepthInBounds: FurnitureDepthInBounds;
  private progress = 0;
  private swingDirection: -1 | 1;

  constructor(
    scene: Phaser.Scene,
    doorway: Doorway,
    body: Phaser.Physics.Arcade.StaticBody,
    furnitureDepthInBounds: FurnitureDepthInBounds,
  ) {
    this.doorway = doorway;
    this.body = body;
    this.furnitureDepthInBounds = furnitureDepthInBounds;
    const { roomId, x, y, axis, span } = doorway;
    this.swingDirection = doorway.swing === 'right' ? 1 : -1;
    this.graphics = scene.add.graphics()
      .setName(`door-${roomId}`)
      .setPosition(x, y)
      .setDepth(axis === 'x' ? y : y - span / 2);
    this.leaves = roomId === FRONT_GATE.roomId
      ? []
      : [scene.add.graphics().setPosition(x, y), scene.add.graphics().setPosition(x, y)];
    this.draw();
  }

  update(
    delta: number,
    feet: Pick<Phaser.Physics.Arcade.Body, 'center' | 'velocity' | 'halfWidth' | 'halfHeight'>,
    remoteOccupants: readonly Position[]
  ) {
    const { x, y, axis, span } = this.doorway;
    const horizontal = axis === 'x';
    const openingLimit = span / 2 - (horizontal ? feet.halfWidth : feet.halfHeight);
    const contactLimit = horizontal
      ? this.body.halfHeight + feet.halfHeight
      : this.body.halfWidth + feet.halfWidth;
    const lookAheadSeconds = Math.max(delta, APPROACH_LEAD_MS) / 1000;
    const reachesOpening = (avatar: Position, approachSpeed = 0) => {
      const dx = avatar.x - x;
      const dy = avatar.y - y;
      const along = horizontal ? dx : dy;
      const across = horizontal ? dy : dx;
      // Only motion facing the opening advances the trigger. Parallel motion
      // and nearby stationary avatars still use the threshold itself.
      const towardDoor = Math.max(0, -Math.sign(across) * approachSpeed);
      return Math.abs(along) <= openingLimit &&
        Math.abs(across) <= contactLimit + CONTACT_EPSILON + towardDoor * lookAheadSeconds;
    };
    const approachSpeed = horizontal ? feet.velocity.y : feet.velocity.x;
    const localOpening = reachesOpening(feet.center, approachSpeed);
    const opener = localOpening ? feet.center : remoteOccupants.find((avatar) => reachesOpening(avatar));

    // Keep the same swing until it closes, including while players cross the threshold.
    if (opener && this.progress === 0) {
      const towardDoor = horizontal ? y - opener.y : x - opener.x;
      const direction = towardDoor || (localOpening ? approachSpeed : 0);
      if (direction !== 0) this.swingDirection = direction < 0 ? -1 : 1;
    }

    const step = delta / TRAVEL_MS;
    const next = opener
      ? Math.min(1, this.progress + step)
      : Math.max(0, this.progress - step);

    this.body.enable = !opener && next === 0;

    if (next !== this.progress) {
      this.progress = next;
      this.draw();
    }
  }

  destroy() {
    this.graphics.destroy();
    this.leaves.forEach((leaf) => leaf.destroy());
  }

  public draw() {
    const { span, axis, roomId } = this.doorway;
    const half = span / 2;
    const eased = this.progress ** 2 * (3 - 2 * this.progress);
    const g = this.graphics.clear();

    if (roomId === FRONT_GATE.roomId) {
      this.drawGate(half, eased);
      return;
    }

    if (axis === 'x') {
      g.fillStyle(OUTLINE, 0.32).fillRect(-half, -3, span, 6);
      g.fillStyle(OUTLINE).fillRect(-half, -64, span, 15);
      g.fillStyle(TRIM).fillRect(-half, -61, span, 9);
      g.fillStyle(BRASS).fillRect(-half, -58, span, 2);
      for (const x of [-half - 3, half - 2]) {
        g.fillStyle(OUTLINE).fillRect(x, -49, 5, 51);
        g.fillStyle(TRIM).fillRect(x + 1, -48, 3, 49);
      }
      this.drawEntryLeaves(half, eased);
      // Keep the lintel above the leaves when furniture raises their depth.
      g.setDepth(Math.max(this.doorway.y, ...this.leaves.map((leaf) => leaf.depth + 0.05)));
    } else {
      g.fillStyle(OUTLINE, 0.16 * (1 - eased)).fillRect(-4, -half, 8, span);
      this.drawRoomLeaves(half, eased);
    }
  }

  private drawGate(half: number, eased: number) {
    const g = this.graphics;
    const angle = eased * ENTRY_SWING_ANGLE;
    const projectedWidth = Math.round(Math.cos(angle) * half);
    const tipY = this.swingDirection * Math.round(Math.sin(angle) * half * 0.75);
    g.fillStyle(GATE_METAL, 0.22).fillRect(-half, -2, half * 2, 4);

    for (const side of [-1, 1]) {
      const hinge = side * half;
      const tip = hinge - side * projectedWidth;
      for (let bar = 0; bar <= 6; bar++) {
        const x = Math.round(hinge - side * projectedWidth * bar / 6);
        const y = Math.round(tipY * bar / 6);
        g.fillStyle(GATE_METAL).fillRect(x - 1, y - 46, 3, 46);
        g.fillStyle(GATE_HIGHLIGHT).fillRect(x - 1, y - 45, 1, 44);
      }

      g.fillStyle(GATE_TIMBER).beginPath();
      g.moveTo(hinge, -34);
      g.lineTo(tip, tipY - 34);
      g.lineTo(tip, tipY - 13);
      g.lineTo(hinge, -13);
      g.closePath().fillPath();
      for (let slat = 1; slat < 8; slat++) {
        const x = Math.round(hinge - side * projectedWidth * slat / 8);
        const y = Math.round(tipY * slat / 8);
        g.fillStyle(GATE_GRAIN).fillRect(x, y - 33, 1, 20);
      }

      for (const y of [-46, -34, -13, -2]) {
        g.lineStyle(4, GATE_METAL).lineBetween(hinge, y, tip, y + tipY);
        g.lineStyle(1, GATE_HIGHLIGHT).lineBetween(hinge, y - 1, tip, y + tipY - 1);
      }
      g.fillStyle(GATE_METAL).fillRect(tip - 2, tipY - 47, 4, 47);
      if (side === -1) g.fillStyle(BRASS).fillRect(tip - 4, tipY - 22, 4, 3);
    }
  }

  private drawEntryLeaves(half: number, eased: number) {
    // The shallow screen-space depth keeps the inward swing under the lintel.
    const angle = eased * ENTRY_SWING_ANGLE;
    const tipY = this.swingDirection * Math.round(Math.sin(angle) * half * 0.55);
    const width = Math.round(Math.cos(angle) * half);

    this.leaves.forEach((leaf, index) => {
      const side = index === 0 ? -1 : 1;
      const hingeX = side * half;
      const tipX = hingeX - side * width;
      const start = { x: hingeX, y: -ENTRY_FACE_HEIGHT };
      const tip = { x: tipX, y: tipY - ENTRY_FACE_HEIGHT };
      const depth = this.doorway.y + Math.min(0, tipY) - 0.1;
      leaf.clear().setDepth(this.leafDepth(depth, start, tip, ENTRY_FACE_HEIGHT));
      this.drawWoodFace(leaf, start, tip, ENTRY_FACE_HEIGHT);

      const handleX = Math.round(hingeX - side * width * 0.85);
      const handleY = Math.round(tipY * 0.85 - ENTRY_FACE_HEIGHT / 2);
      leaf.fillStyle(BRASS).fillRect(handleX - 1, handleY - 1, 3, 3);
    });
  }

  private drawRoomLeaves(half: number, eased: number) {
    const angle = eased * Math.PI / 2;
    const along = Math.round(Math.cos(angle) * half);
    const reach = Math.round(Math.sin(angle) * half * 1.2);
    const roomSide = this.swingDirection;
    // Reveal each face within its half of the opening as its tip clears the center.
    const height = Math.min(Math.round(half * 0.7), half - along - ROOM_DOOR_CENTER_CLEARANCE);

    this.leaves.forEach((leaf, index) => {
      const side = index === 0 ? -1 : 1;
      const hingeY = side * half;
      const tipX = roomSide * reach;
      const tipY = hingeY - side * along;
      const depth = this.doorway.y + Math.min(hingeY, tipY) - 0.1;
      leaf.clear();

      let handleOffset = 0;
      if (height >= 3) {
        // Align the outer edge of the outline with the wall centerline.
        const topOffset = side < 0 ? 0 : -height;
        const topY = hingeY + topOffset;
        const start = { x: roomSide * DOOR_OUTLINE_WIDTH / 2, y: topY };
        const tip = { x: tipX, y: tipY + topOffset };
        leaf.setDepth(this.leafDepth(depth, start, tip, height));
        this.drawWoodFace(leaf, start, tip, height);
        HINGE_TRIM_COLORS.forEach((color, column) => {
          leaf.fillStyle(color).fillRect(column - HINGE_TRIM_COLORS.length / 2, topY, 1, height);
        });
        handleOffset = -side * height / 2;
      } else {
        leaf.setDepth(this.leafDepth(depth, { x: 0, y: hingeY }, { x: tipX, y: tipY }, 0));
        leaf.lineStyle(6, OUTLINE).lineBetween(0, hingeY, tipX, tipY);
        leaf.lineStyle(3, WOOD).lineBetween(0, hingeY, tipX, tipY);
      }

      const handleX = Math.round(tipX * 0.85);
      const handleY = Math.round(hingeY + (tipY - hingeY) * 0.85 + handleOffset);
      leaf.fillStyle(BRASS).fillRect(handleX - 1, handleY - 1, 3, 3);

      const jambY = side * half - (side < 0 ? 3 : 2);
      leaf.fillStyle(OUTLINE).fillRect(-7, jambY, 14, 5);
      leaf.fillStyle(TRIM).fillRect(-6, jambY + 1, 12, 3);
    });
  }

  private leafDepth(depth: number, start: Position, tip: Position, height: number): number {
    const { x, y } = this.doorway;
    const furnitureDepth = this.furnitureDepthInBounds(
      x + Math.min(start.x, tip.x) - DOOR_SHADOW_PADDING,
      y + Math.min(start.y, tip.y) - DOOR_SHADOW_PADDING,
      x + Math.max(start.x, tip.x) + DOOR_SHADOW_PADDING,
      y + Math.max(start.y, tip.y) + height + DOOR_SHADOW_PADDING,
    );
    return Math.max(depth, furnitureDepth + 0.05);
  }

  private drawWoodFace(leaf: Phaser.GameObjects.Graphics, start: Position, tip: Position, height: number) {
    const bottomStart = start.y + height;
    const bottomEnd = tip.y + height;

    const shadowStartX = start.x + Math.sign(tip.x - start.x);
    leaf.lineStyle(3, OUTLINE, 0.18).lineBetween(shadowStartX, bottomStart + 2, tip.x, bottomEnd + 2);
    leaf.fillStyle(WOOD).lineStyle(DOOR_OUTLINE_WIDTH, OUTLINE).beginPath();
    leaf.moveTo(start.x, start.y);
    leaf.lineTo(tip.x, tip.y);
    leaf.lineTo(tip.x, bottomEnd);
    leaf.lineTo(start.x, bottomStart);
    leaf.closePath().fillPath().strokePath();
    leaf.lineStyle(2, TRIM).lineBetween(start.x, start.y + 2, tip.x, tip.y + 2);
  }
}
