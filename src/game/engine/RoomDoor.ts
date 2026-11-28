import type Phaser from 'phaser';
import type { Doorway } from '../world/layouts';
import type { Position } from '../world/callRange';

const CONTACT_EPSILON = 0.5;
const TRAVEL_MS = 200;

const OUTLINE = 0x59402f;
const TRIM = 0xc49160;
const WOOD = 0x98623f;
const PANEL = 0xb67b4f;
const BRASS = 0xe9c883;

export class RoomDoor {
  private readonly graphics: Phaser.GameObjects.Graphics;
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
  }

  private draw() {
    const { span, axis } = this.doorway;
    const half = span / 2;
    const eased = this.progress ** 2 * (3 - 2 * this.progress);
    const exposed = Math.round(half * (1 - eased));
    const g = this.graphics.clear();

    if (axis === 'x') {
      g.fillStyle(OUTLINE, 0.32).fillRect(-half, -3, span, 6);
      if (exposed > 0) {
        this.drawFrontPanel(-half, exposed, true);
        this.drawFrontPanel(half - exposed, exposed, false);
      }
      for (const x of [-half - 3, half - 2]) {
        g.fillStyle(OUTLINE).fillRect(x, -49, 5, 51);
        g.fillStyle(TRIM).fillRect(x + 1, -48, 3, 49);
      }
    } else {
      g.fillStyle(OUTLINE, 0.32).fillRect(-4, -half, 8, span);
      if (exposed > 0) {
        this.drawSidePanel(-half, exposed, true);
        this.drawSidePanel(half - exposed, exposed, false);
      }
      for (const y of [-half - 3, half - 2]) {
        g.fillStyle(OUTLINE).fillRect(-7, y, 14, 5);
        g.fillStyle(TRIM).fillRect(-6, y + 1, 12, 3);
      }
    }
  }

  private drawFrontPanel(x: number, width: number, left: boolean) {
    const g = this.graphics;
    g.fillStyle(OUTLINE).fillRect(x, -46, width, 46);
    if (width < 5) return;

    g.fillStyle(WOOD).fillRect(x + 1, -45, width - 2, 44);
    g.fillStyle(PANEL).fillRect(x + 3, -42, width - 4, 18);
    g.fillRect(x + 3, -18, width - 4, 14);
    if (width >= 9) {
      g.fillStyle(BRASS).fillRect(left ? x + width - 6 : x + 4, -23, 2, 3);
    }
  }

  private drawSidePanel(y: number, length: number, top: boolean) {
    const g = this.graphics;
    g.fillStyle(OUTLINE).fillRect(-6, y, 12, length);
    if (length < 4) return;

    g.fillStyle(WOOD).fillRect(-5, y + 1, 10, length - 2);
    g.fillStyle(PANEL).fillRect(-4, y + 1, 3, length - 2);
    if (length >= 9) {
      g.fillStyle(BRASS).fillRect(1, top ? y + length - 6 : y + 4, 3, 2);
    }
  }
}
