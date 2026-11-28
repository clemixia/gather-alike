import type Phaser from 'phaser';
import { FRONT_GATE, type Doorway } from '../world/layouts';
import type { Position } from '../world/callRange';

const CONTACT_EPSILON = 0.5;
const TRAVEL_MS = 200;
const APPROACH_LEAD_MS = TRAVEL_MS / 2;
const ROOM_DOOR_OUTLINE_WIDTH = 2;
const ROOM_DOOR_CENTER_CLEARANCE = 5;

const OUTLINE = 0x59402f;
const TRIM = 0xc49160;
// Shade the wall's center colors toward the door wood.
const HINGE_TRIM_COLORS = [0xc99873, 0xdcbd97, 0xdfc4a0, 0xd2ab83];
const WOOD = 0x98623f;
const BRASS = 0xe9c883;
const FRONT_PAINT = 0xa15f66;
const FRONT_INSET = 0xbe7a81;
const GATE_METAL = 0x34383b;
const GATE_HIGHLIGHT = 0x696b69;
const GATE_TIMBER = 0xb47c4e;
const GATE_GRAIN = 0x8c5739;

export class RoomDoor {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly leaves: Phaser.GameObjects.Graphics[];
  private readonly doorway: Doorway;
  private readonly body: Phaser.Physics.Arcade.StaticBody;
  private progress = 0;

  constructor(
    scene: Phaser.Scene,
    doorway: Doorway,
    body: Phaser.Physics.Arcade.StaticBody
  ) {
    this.doorway = doorway;
    this.body = body;
    const { roomId, x, y, axis, span } = doorway;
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
    const occupied = reachesOpening(feet.center, approachSpeed) ||
      remoteOccupants.some((avatar) => reachesOpening(avatar));

    const step = delta / TRAVEL_MS;
    const next = occupied
      ? Math.min(1, this.progress + step)
      : Math.max(0, this.progress - step);

    this.body.enable = !occupied && next === 0;

    if (next !== this.progress) {
      this.progress = next;
      this.draw();
    }
  }

  destroy() {
    this.graphics.destroy();
    this.leaves.forEach((leaf) => leaf.destroy());
  }

  private draw() {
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
    } else {
      g.fillStyle(OUTLINE, 0.16 * (1 - eased)).fillRect(-4, -half, 8, span);
      this.drawRoomLeaves(half, eased);
    }
  }

  private drawGate(half: number, eased: number) {
    const g = this.graphics;
    const angle = eased * Math.PI / 2;
    const projectedWidth = Math.round(Math.cos(angle) * half);
    const projectedDepth = Math.round(Math.sin(angle) * half * 0.75);
    g.fillStyle(GATE_METAL, 0.22).fillRect(-half, -2, half * 2, 4);

    for (const side of [-1, 1]) {
      const hinge = side * half;
      const tip = hinge - side * projectedWidth;
      for (let bar = 0; bar <= 6; bar++) {
        const x = Math.round(hinge - side * projectedWidth * bar / 6);
        const y = -Math.round(projectedDepth * bar / 6);
        g.fillStyle(GATE_METAL).fillRect(x - 1, y - 46, 3, 46);
        g.fillStyle(GATE_HIGHLIGHT).fillRect(x - 1, y - 45, 1, 44);
      }

      if (projectedWidth > 0) {
        g.fillStyle(GATE_TIMBER).beginPath();
        g.moveTo(hinge, -34);
        g.lineTo(tip, -34 - projectedDepth);
        g.lineTo(tip, -13 - projectedDepth);
        g.lineTo(hinge, -13);
        g.closePath().fillPath();
        for (let slat = 1; slat < 8; slat++) {
          const x = Math.round(hinge - side * projectedWidth * slat / 8);
          const y = -Math.round(projectedDepth * slat / 8);
          g.fillStyle(GATE_GRAIN).fillRect(x, y - 33, 1, 20);
        }
      }

      for (const y of [-46, -34, -13, -2]) {
        g.lineStyle(4, GATE_METAL).lineBetween(hinge, y, tip, y - projectedDepth);
        g.lineStyle(1, GATE_HIGHLIGHT).lineBetween(hinge, y - 1, tip, y - projectedDepth - 1);
      }
      g.fillStyle(GATE_METAL).fillRect(tip - 2, -projectedDepth - 47, 4, 47);
      if (side === -1) g.fillStyle(BRASS).fillRect(tip - 4, -projectedDepth - 22, 4, 3);
    }
  }

  private drawEntryLeaves(half: number, eased: number) {
    const angle = eased * Math.PI / 2;
    const across = Math.round(Math.sin(angle) * half);
    const along = Math.round(Math.cos(angle) * half);
    const faceHeight = Math.min(46 - across, Math.round(46 * Math.cos(angle)));

    this.leaves.forEach((leaf, index) => {
      const side = index === 0 ? -1 : 1;
      const hinge = { x: side * half, y: 0 };
      const tip = { x: hinge.x - side * along, y: -across };
      leaf.clear().setDepth(this.doorway.y - 0.1);
      if (faceHeight >= 3) this.drawEntryFace(leaf, hinge, tip, faceHeight);
      leaf.lineStyle(6, OUTLINE).lineBetween(hinge.x, hinge.y, tip.x, tip.y);
      leaf.lineStyle(3, FRONT_INSET).lineBetween(hinge.x, hinge.y, tip.x, tip.y);

      const handleX = Math.round(hinge.x + (tip.x - hinge.x) * 0.85);
      const handleY = Math.round(tip.y * 0.85 - faceHeight / 2);
      leaf.fillStyle(BRASS).fillRect(handleX - 1, handleY - 1, 3, 3);
    });
  }

  private drawRoomLeaves(half: number, eased: number) {
    const angle = eased * Math.PI / 2;
    const along = Math.round(Math.cos(angle) * half);
    const reach = Math.round(Math.sin(angle) * half * 1.2);
    const roomSide = this.doorway.swing === 'left' ? -1 : 1;
    // Reveal each face within its half of the opening as its tip clears the center.
    const height = Math.min(Math.round(half * 0.7), half - along - ROOM_DOOR_CENTER_CLEARANCE);

    this.leaves.forEach((leaf, index) => {
      const side = index === 0 ? -1 : 1;
      const hingeY = side * half;
      const tip = { x: roomSide * reach, y: hingeY - side * along };
      leaf.clear().setDepth(this.doorway.y + Math.min(hingeY, tip.y) - 0.1);

      let handleOffset = 0;
      if (height >= 3) {
        // Align the outer edge of the outline with the wall centerline.
        const faceStart = { x: roomSide * ROOM_DOOR_OUTLINE_WIDTH / 2, y: hingeY };
        this.drawRoomFace(leaf, faceStart, tip, height, side);
        handleOffset = -side * height / 2;
      } else {
        leaf.lineStyle(6, OUTLINE).lineBetween(0, hingeY, tip.x, tip.y);
        leaf.lineStyle(3, WOOD).lineBetween(0, hingeY, tip.x, tip.y);
      }

      const handleX = Math.round(tip.x * 0.85);
      const handleY = Math.round(hingeY + (tip.y - hingeY) * 0.85 + handleOffset);
      leaf.fillStyle(BRASS).fillRect(handleX - 1, handleY - 1, 3, 3);

      const jambY = side * half - (side < 0 ? 3 : 2);
      leaf.fillStyle(OUTLINE).fillRect(-7, jambY, 14, 5);
      leaf.fillStyle(TRIM).fillRect(-6, jambY + 1, 12, 3);
    });
  }

  private drawRoomFace(leaf: Phaser.GameObjects.Graphics, start: Position, tip: Position, height: number, side: number) {
    const topOffset = side < 0 ? 0 : -height;
    const topStart = start.y + topOffset;
    const topEnd = tip.y + topOffset;
    const bottomStart = topStart + height;
    const bottomEnd = topEnd + height;

    const shadowStartX = start.x + Math.sign(tip.x);
    leaf.lineStyle(3, OUTLINE, 0.18).lineBetween(shadowStartX, bottomStart + 2, tip.x, bottomEnd + 2);
    leaf.fillStyle(WOOD).lineStyle(ROOM_DOOR_OUTLINE_WIDTH, OUTLINE).beginPath();
    leaf.moveTo(start.x, topStart);
    leaf.lineTo(tip.x, topEnd);
    leaf.lineTo(tip.x, bottomEnd);
    leaf.lineTo(start.x, bottomStart);
    leaf.closePath().fillPath().strokePath();
    leaf.lineStyle(2, TRIM).lineBetween(start.x, topStart + 2, tip.x, topEnd + 2);

    HINGE_TRIM_COLORS.forEach((color, column) => {
      leaf.fillStyle(color).fillRect(column - HINGE_TRIM_COLORS.length / 2, topStart, 1, height);
    });
  }

  private drawEntryFace(leaf: Phaser.GameObjects.Graphics, hinge: Position, tip: Position, height: number) {
    leaf.fillStyle(FRONT_PAINT).beginPath();
    leaf.moveTo(hinge.x, hinge.y);
    leaf.lineTo(hinge.x, hinge.y - height);
    leaf.lineTo(tip.x, tip.y - height);
    leaf.lineTo(tip.x, tip.y);
    leaf.closePath().fillPath();
    leaf.lineStyle(2, OUTLINE).lineBetween(hinge.x, hinge.y - height, tip.x, tip.y - height);
    leaf.lineBetween(tip.x, tip.y - height, tip.x, tip.y);
    leaf.lineStyle(2, FRONT_INSET).lineBetween(hinge.x, hinge.y - height / 2, tip.x, tip.y - height / 2);
  }
}
