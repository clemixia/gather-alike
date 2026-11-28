import type Phaser from 'phaser';
import { FRONT_DOOR, FRONT_GATE, type Doorway } from '../world/layouts';
import type { Position } from '../world/callRange';

const CONTACT_EPSILON = 0.5;
const TRAVEL_MS = 200;

const OUTLINE = 0x59402f;
const TRIM = 0xc49160;
const WOOD = 0x98623f;
const PANEL = 0xb67b4f;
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
      .setDepth(axis === 'x' ? y : y + span / 2);
    this.leaves = axis === 'y'
      ? [scene.add.graphics().setPosition(x, y), scene.add.graphics().setPosition(x, y)]
      : [];
    this.draw();
  }

  update(
    delta: number,
    avatars: readonly Position[],
    feet: Pick<Phaser.Physics.Arcade.Body, 'halfWidth' | 'halfHeight'>
  ) {
    const { x, y, axis, span } = this.doorway;
    const horizontal = axis === 'x';
    const openingLimit = span / 2 - (horizontal ? feet.halfWidth : feet.halfHeight);
    // A closed collider stops the avatar's feet at the threshold's edge.
    const contactLimit = horizontal
      ? this.body.halfHeight + feet.halfHeight
      : this.body.halfWidth + feet.halfWidth;
    const occupied = avatars.some((avatar) => {
      const dx = Math.abs(avatar.x - x);
      const dy = Math.abs(avatar.y - y);
      const along = horizontal ? dx : dy;
      const across = horizontal ? dy : dx;
      return along <= openingLimit && across <= contactLimit + CONTACT_EPSILON;
    });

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
      const isFrontDoor = roomId === FRONT_DOOR.roomId;
      const exposed = Math.round(half * (1 - eased));
      g.fillStyle(OUTLINE, 0.32).fillRect(-half, -3, span, 6);
      if (isFrontDoor) {
        g.fillStyle(OUTLINE).fillRect(-half, -64, span, 15);
        g.fillStyle(TRIM).fillRect(-half, -61, span, 9);
        g.fillStyle(BRASS).fillRect(-half, -58, span, 2);
      }
      if (exposed > 0) {
        this.drawFrontPanel(-half, exposed, true, isFrontDoor);
        this.drawFrontPanel(half - exposed, exposed, false, isFrontDoor);
      }
      for (const x of [-half - 3, half - 2]) {
        g.fillStyle(OUTLINE).fillRect(x, -49, 5, 51);
        g.fillStyle(TRIM).fillRect(x + 1, -48, 3, 49);
      }
    } else {
      g.fillStyle(OUTLINE, 0.32).fillRect(-4, -half, 8, span);
      this.drawInteriorLeaves(half, eased);
      for (const y of [-half - 3, half - 2]) {
        g.fillStyle(OUTLINE).fillRect(-7, y, 14, 5);
        g.fillStyle(TRIM).fillRect(-6, y + 1, 12, 3);
      }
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

  private drawFrontPanel(x: number, width: number, left: boolean, painted: boolean) {
    const g = this.graphics;
    g.fillStyle(OUTLINE).fillRect(x, -46, width, 46);
    if (width < 5) return;

    g.fillStyle(painted ? FRONT_PAINT : WOOD).fillRect(x + 1, -45, width - 2, 44);
    g.fillStyle(painted ? FRONT_INSET : PANEL).fillRect(x + 3, -42, width - 4, 18);
    g.fillRect(x + 3, -18, width - 4, 14);
    if (width >= 9) {
      g.fillStyle(BRASS).fillRect(left ? x + width - 6 : x + 4, -23, 2, 3);
    }
  }

  private drawInteriorLeaves(half: number, eased: number) {
    const angle = eased * Math.PI / 2;
    const reach = Math.round(Math.sin(angle) * half);
    const tipX = this.doorway.swing === 'left' ? -reach : reach;
    const length = Math.round(Math.cos(angle) * half);
    const height = Math.round(Math.sin(angle) * 36);

    this.leaves.forEach((leaf, index) => {
      const side = index === 0 ? -1 : 1;
      const hingeY = side * half;
      const tipY = hingeY - side * length;
      // Each leaf sorts by its own feet as it swings into the room.
      leaf.clear().setDepth(this.doorway.y + Math.max(hingeY, tipY));
      leaf.lineStyle(10, OUTLINE).lineBetween(0, hingeY, tipX, tipY);
      leaf.lineStyle(7, WOOD).lineBetween(0, hingeY, tipX, tipY);

      if (height >= 4) {
        leaf.fillStyle(WOOD).beginPath();
        leaf.moveTo(0, hingeY);
        leaf.lineTo(0, hingeY - height);
        leaf.lineTo(tipX, tipY - height);
        leaf.lineTo(tipX, tipY);
        leaf.closePath().fillPath();
        leaf.lineStyle(2, OUTLINE).lineBetween(0, hingeY - height, tipX, tipY - height);
        leaf.lineBetween(tipX, tipY - height, tipX, tipY);
        leaf.lineStyle(2, PANEL).lineBetween(0, hingeY - height / 2, tipX, tipY - height / 2);
      }

      const handleX = Math.round(tipX * 0.85);
      const handleY = Math.round(hingeY + (tipY - hingeY) * 0.85 - height / 2);
      leaf.fillStyle(BRASS).fillRect(handleX - 1, handleY - 1, 3, 3);
    });
  }
}
