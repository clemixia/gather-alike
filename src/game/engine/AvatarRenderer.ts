import Phaser from 'phaser';
import type { AvatarConfig, RestPose } from '../types';
import {
  getRestFrameBounds, REST_MOVEMENT_FRAME_COUNTS, REST_MOVEMENT_TEXTURE, REST_ORIGIN_Y,
  REST_TEXTURE_DENSITY, restAnimationKey, restMovementFrame, type CompassDirection,
} from '../assets/assets';
import type { Position } from '../world/callRange';
import { getReactionEmojiFrame, REACTION_EMOJI_KEY } from '../assets/reactionEmoji';
import { LIGHT_GLOW_DEPTH } from './WorldLighting';

// Idle and movement frames use this display height.
// Exported because the sprite is drawn from its feet up, so anything aiming at
// the middle of the character (the camera) has to lift by half of this.
export const AVATAR_HEIGHT = 48;
const REACTION_OFFSET = 33;
const REST_SCALE = AVATAR_HEIGHT / 44;
const REST_SPRITE_SCALE = REST_SCALE / REST_TEXTURE_DENSITY;
// Hip contact relative to the seated sprite origin in the east-facing art. West mirrors x.
export const SIDE_SIT_HIP_OFFSET = { x: -2 * REST_SCALE, y: 3.5 * REST_SCALE };
const SIT_BOUNDS = { width: 30, top: 35, bottom: 15 };
const LYING_SIDE_BOUNDS = { width: 54, top: 14, bottom: 14 };
const LYING_VERTICAL_BOUNDS = { width: 28, top: 27, bottom: 27 };
const POSTURE_FRAME_MS = 76;
const SEAT_TURN_MS = 95;
const ALIGNMENT_SPEED = 132;
const MATTRESS_ENTRY_OFFSETS = [1, 1, 0.88, 0.63, 0.36, 0.15, 0] as const;

interface Bedside extends Position {
  direction: CompassDirection;
}

export interface AvatarRest extends Position {
  furnitureId: string;
  pose: RestPose;
  direction: CompassDirection;
  bedside?: Bedside;
  oppositeBedside?: Bedside;
  northSeat?: { id: string; centerY: number };
  armrestSeatId?: string;
}

interface RestMovement {
  rest: AvatarRest;
  from: Position;
  standing: Position;
  bedside?: Bedside;
  landAtBedside?: boolean;
  walkMs: number;
  postureStartMs: number;
  duration: number;
  elapsed: number;
}

function isSameRest(a: AvatarRest, b: AvatarRest | null) {
  return b !== null && a.furnitureId === b.furnitureId && a.pose === b.pose && a.direction === b.direction &&
    a.x === b.x && a.y === b.y &&
    a.bedside?.direction === b.bedside?.direction && a.bedside?.x === b.bedside?.x && a.bedside?.y === b.bedside?.y &&
    a.northSeat?.id === b.northSeat?.id && a.northSeat?.centerY === b.northSeat?.centerY &&
    a.armrestSeatId === b.armrestSeatId;
}

function firstPostureFootPosition(rest: AvatarRest, bedside?: Bedside): Position {
  const sideways = rest.direction === 'east' || rest.direction === 'west';
  const side = rest.direction === 'west' ? -1 : 1;
  // These offsets match the first frame's feet in the movement sprite sheet.
  const x = rest.pose === 'sit' ? (sideways ? side * 7 : 0) : (sideways ? -side * 8 : bedside?.direction === 'west' ? -11 : 11);
  const y = rest.pose === 'sit' ? 7 : (sideways ? 14 : 11);
  return { x: rest.x + x * REST_SCALE, y: rest.y + y * REST_SCALE };
}

function directionToward(from: Position, to: Position): CompassDirection {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'west' : 'east') : (dy < 0 ? 'north' : 'south');
}

function createRestMovement(rest: AvatarRest, from: Position, facing: CompassDirection, bedside = rest.bedside): RestMovement {
  const standing = bedside ?? firstPostureFootPosition(rest);
  const distance = Phaser.Math.Distance.Between(from.x, from.y, standing.x, standing.y);
  const walkMs = distance < 1 ? 0 : distance / ALIGNMENT_SPEED * 1000;
  const approach = walkMs > 0 ? directionToward(from, standing) : facing;
  const postureStartMs = walkMs + (rest.pose === 'sit' && approach !== rest.direction ? SEAT_TURN_MS : 0);
  return {
    rest, from, standing, bedside, walkMs, postureStartMs,
    duration: postureStartMs + REST_MOVEMENT_FRAME_COUNTS[rest.pose] * POSTURE_FRAME_MS, elapsed: 0,
  };
}

type CanStandAt = (from: Position, to: Position) => boolean;

function restBounds({ pose, direction }: AvatarRest) {
  if (pose === 'sit') return SIT_BOUNDS;
  return direction === 'east' || direction === 'west' ? LYING_SIDE_BOUNDS : LYING_VERTICAL_BOUNDS;
}

export class AvatarRenderer {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private sprite: Phaser.GameObjects.Sprite | null = null;
  private reaction: {
    anchor: Phaser.GameObjects.Container;
    motion: Phaser.Tweens.TweenChain;
    wave: Phaser.Tweens.Tween | null;
  } | null = null;
  private fallbackRect: Phaser.GameObjects.Rectangle | null = null;

  private currentLook: string;
  private facing: CompassDirection = 'south';
  private lastMoveTime = 0;
  private rest: AvatarRest | null = null;
  private restMovement: RestMovement | null = null;
  private northSeat: AvatarRest['northSeat'];
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(scene: Phaser.Scene, x: number, y: number, config: AvatarConfig) {
    this.scene = scene;
    this.container = scene.add.container(x, y);
    this.currentLook = config.look || 'boy';
    this.build();
  }

  private build() {
    this.container.removeAll(true);
    this.rest = null;
    this.restMovement = null;
    this.northSeat = undefined;
    this.sprite = null;
    this.fallbackRect = null;

    const idleKey = `${this.currentLook}-idle-${this.facing}`;
    if (this.scene.textures.exists(idleKey)) {
      this.sprite = this.scene.add.sprite(0, 0, idleKey);
      this.sprite.setOrigin(0.5, 1); // feet = bottom edge of the trimmed sprite
      this.applySize();
      this.container.add(this.sprite);
    } else {
      this.fallbackRect = this.scene.add.rectangle(0, -24, 32, 48, 0xff8fab);
      this.container.add(this.fallbackRect);
    }
  }

  private applySize() {
    const sprite = this.sprite;
    if (sprite?.frame.realHeight) sprite.setScale(AVATAR_HEIGHT / sprite.frame.realHeight);
  }

  updateState(
    direction: CompassDirection | 'idle', isMoving: boolean, delta: number, rest: AvatarRest | null,
    canStandAt?: CanStandAt, running = false,
  ): Position | null {
    if (direction !== 'idle') this.facing = direction;
    if (isMoving) this.lastMoveTime = this.scene.time.now;
    const sprite = this.sprite;
    if (!sprite) return null;

    const { x, y } = this.container;
    this.northSeat = undefined;
    if (!this.updateRest(sprite, rest, delta, direction, canStandAt)) {
      this.rest = null;
      this.updateMovementAnimation(sprite, isMoving, running);
      sprite.setPosition(0, 0);
    }
    this.applySeatCrop(sprite);
    if (this.reaction) {
      const label = this.getLabelAnchor();
      this.reaction.anchor.setPosition(label.x, label.y - REACTION_OFFSET);
    }
    return this.container.x === x && this.container.y === y ? null : { x: this.container.x, y: this.container.y };
  }

  private applySeatCrop(sprite: Phaser.GameObjects.Sprite) {
    if (this.northSeat && sprite.texture.key === REST_MOVEMENT_TEXTURE) {
      // The bent frame still includes the shoes. Keep them forward of the chair legs.
      const clipHeight = sprite.displayOriginY + (this.northSeat.centerY - this.container.y - sprite.y) / sprite.scaleY;
      sprite.setCrop(0, 0, sprite.frame.realWidth, Phaser.Math.Clamp(clipHeight, 0, sprite.frame.realHeight));
    } else if (sprite.isCropped) {
      sprite.setCrop();
    }
  }

  hasRestMovement() {
    return !this.reducedMotion.matches && this.restMovement !== null;
  }

  getRestingFurnitureId() {
    return this.restMovement?.rest.furnitureId ?? this.rest?.furnitureId;
  }

  getForegroundSeatId(): string | undefined {
    return this.northSeat?.id;
  }

  private getVisibleRest(): AvatarRest | null {
    const movement = this.restMovement;
    return this.rest ?? (movement && movement.elapsed >= movement.postureStartMs ? movement.rest : null);
  }

  getArmrestSeat() {
    const rest = this.getVisibleRest();
    return rest?.armrestSeatId ? { id: rest.armrestSeatId, direction: rest.direction } : null;
  }

  getGroundContactY(): number | null {
    const rest = this.getVisibleRest();
    if (rest?.pose === 'lie') return null;
    if (rest?.pose === 'sit') return rest.northSeat?.centerY ?? rest.y + SIT_BOUNDS.bottom;
    return this.container.y + (this.sprite?.y ?? 0);
  }

  private updateRest(
    sprite: Phaser.GameObjects.Sprite, target: AvatarRest | null, delta: number,
    direction: CompassDirection | 'idle', canStandAt?: CanStandAt,
  ): boolean {
    const rest = target && this.scene.anims.exists(restAnimationKey(this.currentLook, target.pose, target.direction)) ? target : null;
    if (this.reducedMotion.matches || !this.scene.textures.exists(REST_MOVEMENT_TEXTURE)) {
      this.restMovement = null;
      if (!rest) return false;
      this.showRestPose(sprite, rest);
      return true;
    }

    if (!this.restMovement && rest) {
      const from = { x: this.container.x, y: this.container.y };
      const movement = createRestMovement(rest, from, this.facing);
      if (this.rest && isSameRest(this.rest, rest)) movement.elapsed = movement.duration;
      this.restMovement = movement;
    }

    let movement = this.restMovement;
    if (!movement) return false;
    const entering = isSameRest(movement.rest, rest);
    const { bedside: entrySide, oppositeBedside: otherSide } = movement.rest;
    // Both sides meet at the same lying pose. Keep the current side when interrupting a partial entry.
    if (!entering && movement.elapsed === movement.duration && entrySide && otherSide && direction !== 'idle') {
      const sides = otherSide.direction === direction ? [otherSide, entrySide] : [entrySide, otherSide];
      const bedside = sides.find((side) => canStandAt?.(this.container, side));
      if (bedside) {
        // The pose ends at the bedside, so walking can continue from there without a return step.
        movement = createRestMovement(movement.rest, bedside, this.facing, bedside);
        movement.elapsed = movement.duration;
        movement.landAtBedside = true;
        this.restMovement = movement;
      }
    }
    // Reverse the same sequence on departure, including a movement interrupt halfway through entry.
    movement.elapsed = Phaser.Math.Clamp(movement.elapsed + (entering ? delta : -delta), 0, movement.duration);
    if (!entering && movement.elapsed === 0) {
      if (movement.landAtBedside) {
        // Recheck in case someone moved furniture during the animation.
        if (!canStandAt?.(this.container, movement.standing)) {
          const from = { x: this.container.x, y: this.container.y };
          this.restMovement = createRestMovement(movement.rest, from, this.facing, movement.bedside);
          this.restMovement.elapsed = this.restMovement.postureStartMs;
          this.showRestMovement(sprite, this.restMovement, false, direction);
          return true;
        }
        this.container.setPosition(movement.standing.x, movement.standing.y);
      }
      this.restMovement = null;
      return false;
    }
    if (movement.elapsed === movement.duration) {
      this.showRestPose(sprite, movement.rest);
    } else {
      this.rest = null;
      this.showRestMovement(sprite, movement, entering, direction);
    }
    return true;
  }

  private showRestMovement(
    sprite: Phaser.GameObjects.Sprite, movement: RestMovement, entering: boolean, departure: CompassDirection | 'idle',
  ) {
    const { elapsed, walkMs, postureStartMs, from, standing, rest, bedside } = movement;
    if (elapsed < walkMs) {
      this.updateMovementAnimation(sprite, true, false, entering ? directionToward(from, standing) : directionToward(standing, from));
      sprite.setPosition(
        Phaser.Math.Linear(from.x, standing.x, elapsed / walkMs) - this.container.x,
        Phaser.Math.Linear(from.y, standing.y, elapsed / walkMs) - this.container.y,
      );
      return;
    }

    const postureElapsed = elapsed - postureStartMs;
    const step = Math.min(REST_MOVEMENT_FRAME_COUNTS[rest.pose] - 1, Math.floor(postureElapsed / POSTURE_FRAME_MS));
    if (step < 0 || (!entering && step === 0 && departure !== 'idle')) {
      // Turn toward the seat before bending, or face the requested direction as the feet touch down.
      this.showStanding(sprite, !entering && departure !== 'idle' ? departure : rest.direction);
      sprite.setPosition(standing.x - this.container.x, standing.y - this.container.y);
      return;
    }

    // Finish the sit and start the reverse transition on the same frame and origin as the seated pose.
    const seatedFrame = rest.pose === 'sit' && step === REST_MOVEMENT_FRAME_COUNTS.sit - 1
      ? this.scene.anims.get(restAnimationKey(this.currentLook, 'sit', rest.direction))?.frames[0]
      : undefined;
    const texture = seatedFrame?.textureKey ?? REST_MOVEMENT_TEXTURE;
    const frame = seatedFrame?.textureFrame ??
      restMovementFrame(this.currentLook, rest.pose, rest.direction, step, bedside?.direction === 'north');
    if (sprite.anims.isPlaying || sprite.frame !== this.scene.textures.getFrame(texture, frame)) {
      sprite.stop().setTexture(texture, frame).setOrigin(0.5, seatedFrame ? REST_ORIGIN_Y : 0.5).setScale(REST_SPRITE_SCALE);
    }
    sprite.setFlipX(bedside?.direction === 'west');
    const firstFoot = firstPostureFootPosition(rest, bedside);
    const edgeOffset = bedside ? MATTRESS_ENTRY_OFFSETS[step] ?? 0 : 0;
    if (rest.pose === 'sit') {
      // Easing between the drawn frames gives the bend weight and settles into the idle pose.
      const bendDuration = movement.duration - postureStartMs - (rest.northSeat ? 0 : POSTURE_FRAME_MS);
      const progress = Math.min(1, postureElapsed / bendDuration);
      const bend = Math.sin(progress * Math.PI);
      const side = rest.direction === 'east' ? 1 : rest.direction === 'west' ? -1 : 0;
      const seatOffset = bend * (rest.northSeat ? -1.5 : 1.2);
      sprite.setPosition(
        rest.x - this.container.x - side * bend * 2,
        rest.y - this.container.y + seatOffset,
      );
      if (step > 0) this.northSeat = rest.northSeat;
      return;
    }
    sprite.setPosition(
      rest.x - this.container.x + (standing.x - firstFoot.x) * edgeOffset,
      rest.y - this.container.y + (standing.y - firstFoot.y) * edgeOffset,
    );
  }

  private showRestPose(sprite: Phaser.GameObjects.Sprite, rest: AvatarRest) {
    this.rest = rest;
    this.northSeat = rest.northSeat;
    const key = restAnimationKey(this.currentLook, rest.pose, rest.direction);
    sprite.setFlipX(false).setOrigin(0.5, REST_ORIGIN_Y).setScale(REST_SPRITE_SCALE);
    if (this.reducedMotion.matches) {
      const firstFrame = this.scene.anims.get(key)?.frames[0];
      if (firstFrame && (sprite.anims.isPlaying || sprite.frame !== firstFrame.frame)) {
        sprite.stop().setTexture(firstFrame.textureKey, firstFrame.textureFrame);
      }
    } else if (!sprite.anims.isPlaying || sprite.anims.currentAnim?.key !== key) {
      sprite.play(key);
    }
    sprite.setPosition(rest.x - this.container.x, rest.y - this.container.y);
  }

  private updateMovementAnimation(
    sprite: Phaser.GameObjects.Sprite, isMoving: boolean, running: boolean, facing = this.facing,
  ) {
    sprite.setFlipX(false);
    const runKey = `${this.currentLook}-run-${facing}`;
    const walkKey = `${this.currentLook}-walk-${facing}`;
    const key = isMoving && running && this.scene.anims.exists(runKey) ? runKey : walkKey;
    const inGrace = this.scene.time.now - this.lastMoveTime < 140; // finish the step smoothly

    if (this.scene.anims.exists(key) && (isMoving || inGrace)) {
      if (!sprite.anims.isPlaying || sprite.anims.currentAnim?.key !== key) {
        sprite.setOrigin(0.5, 1).play(key, true);
        this.applySize();
      }
    } else {
      this.showStanding(sprite, facing);
    }
  }

  private showStanding(sprite: Phaser.GameObjects.Sprite, facing: CompassDirection) {
    sprite.setFlipX(false);
    const idleKey = `${this.currentLook}-idle-${facing}`;
    if (sprite.anims.isPlaying || sprite.texture.key !== idleKey) {
      sprite.stop().setTexture(idleKey).setFrame(0).setOrigin(0.5, 1);
      this.applySize();
    }
  }

  update(config: AvatarConfig) {
    if (config.look && config.look !== this.currentLook) {
      this.currentLook = config.look;
      this.build();
    }
  }

  playReaction(emoji: string, waving = false) {
    this.clearReaction();
    const reduced = this.reducedMotion.matches;
    const outline = waving ? 0xffd38e : 0xffb5cf;
    const bubble = this.scene.add.graphics();
    bubble.fillStyle(0x130c17, 0.35).fillRoundedRect(-17, -12, 34, 30, 13);
    bubble.fillStyle(0x342335).fillRoundedRect(-17, -15, 34, 30, 13);
    bubble.lineStyle(1, outline, 0.85).strokeRoundedRect(-17, -15, 34, 30, 13);
    bubble.fillStyle(outline).fillTriangle(-3, 15, 3, 15, 0, 19);
    if (waving) {
      bubble.lineStyle(1.4, outline).lineBetween(19, -13, 23, -17).lineBetween(21, -7, 26, -8);
    } else {
      bubble.fillCircle(-20, -8, 1.6).fillCircle(20, 4, 1.35);
    }

    const frame = getReactionEmojiFrame(emoji);
    const art = frame >= 0 && this.scene.textures.exists(REACTION_EMOJI_KEY)
      ? this.scene.add.image(0, 0, REACTION_EMOJI_KEY, frame).setDisplaySize(24, 24)
      : this.scene.add.text(0, 0, emoji.slice(0, 40), { fontSize: '19px', resolution: 2 }).setOrigin(0.5);
    const badge = this.scene.add.container(0, reduced ? 0 : 5, [bubble, art]).setScale(reduced ? 1 : 0.65).setAlpha(reduced ? 1 : 0);
    const { x, y } = this.getLabelAnchor();
    const anchor = this.scene.add.container(x, y - REACTION_OFFSET, [badge]).setDepth(LIGHT_GLOW_DEPTH + 2);
    const wave = waving && !reduced ? this.scene.tweens.add({
      targets: art, angle: { from: -22, to: 21 }, duration: 125, ease: 'Sine.inOut', yoyo: true, repeat: 3,
    }) : null;
    const motion = this.scene.tweens.chain({
      targets: badge,
      tweens: [
        { y: 0, scale: 1, alpha: 1, duration: reduced ? 1 : 230, ease: 'Back.Out' },
        { y: reduced ? 0 : -13, alpha: 0, delay: 850, duration: reduced ? 1 : 400, ease: 'Cubic.In' },
      ],
      onComplete: () => {
        anchor.destroy();
        this.reaction = null;
      },
    });
    this.reaction = { anchor, motion, wave };
  }

  private clearReaction() {
    const reaction = this.reaction;
    if (!reaction) return;
    this.reaction = null;
    reaction.wave?.stop();
    reaction.motion.stop();
    reaction.anchor.destroy();
  }

  setPosition(x: number, y: number) {
    this.container.setPosition(x, y);
    if (!this.sprite) this.reaction?.anchor.setPosition(x, y - AVATAR_HEIGHT - REACTION_OFFSET);
  }

  getLabelAnchor(): Position {
    const sprite = this.sprite;
    const movement = sprite && getRestFrameBounds(sprite.frame);
    if (movement && sprite) {
      const center = (movement.x + movement.w / 2 - sprite.displayOriginX) * REST_SPRITE_SCALE;
      return {
        x: this.container.x + sprite.x + (sprite.flipX ? -center : center),
        y: this.container.y + sprite.y + (movement.y - sprite.displayOriginY) * REST_SPRITE_SCALE,
      };
    }
    const top = this.rest ? restBounds(this.rest).top : AVATAR_HEIGHT;
    return {
      x: this.container.x + (this.sprite?.x ?? 0),
      y: this.container.y + (this.sprite?.y ?? 0) - top,
    };
  }

  getVisualBounds(bounds: Phaser.Geom.Rectangle) {
    const movement = this.sprite && getRestFrameBounds(this.sprite.frame);
    if (movement) {
      const anchor = this.getLabelAnchor();
      const width = movement.w * REST_SPRITE_SCALE;
      return bounds.setTo(anchor.x - width / 2, anchor.y, width, movement.h * REST_SPRITE_SCALE);
    }
    if (!this.rest) return this.container.getBounds(bounds);
    const { width, top, bottom } = restBounds(this.rest);
    const anchor = this.getLabelAnchor();
    return bounds.setTo(anchor.x - width / 2, anchor.y, width, top + bottom);
  }

  setDepth(depth: number) {
    if (this.container.depth !== depth) this.container.setDepth(depth);
  }
  destroy() {
    this.clearReaction();
    this.container.destroy();
  }
  getContainer() { return this.container; }
}
