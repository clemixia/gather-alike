import Phaser from 'phaser';
import type { AvatarConfig, RestPose } from '../types';
import { REST_ORIGIN_Y, REST_TEXTURE, restAnimationKey, type CompassDirection } from '../assets/assets';
import type { Position } from '../world/callRange';
import { getReactionEmojiFrame, REACTION_EMOJI_KEY } from '../assets/reactionEmoji';
import { LIGHT_GLOW_DEPTH } from './WorldLighting';

// Every trimmed sprite (idle + walk) renders at this exact height.
// Exported because the sprite is drawn from its feet up, so anything aiming at
// the middle of the character (the camera) has to lift by half of this.
export const AVATAR_HEIGHT = 48;
const REACTION_OFFSET = 33;
const REST_SCALE = AVATAR_HEIGHT / 44;
const SIT_BOUNDS = { width: 30, top: 35, bottom: 15 };
const LYING_SIDE_BOUNDS = { width: 54, top: 14, bottom: 14 };
const LYING_VERTICAL_BOUNDS = { width: 28, top: 27, bottom: 27 };

export interface AvatarRest extends Position {
  pose: RestPose;
  direction: CompassDirection;
}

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
    this.sprite = null;
    this.fallbackRect = null;

    const idleKey = `${this.currentLook}-idle-${this.facing}`;
    if (this.scene.textures.exists(idleKey)) {
      this.sprite = this.scene.add.sprite(0, 0, idleKey);
      this.sprite.setOrigin(0.5, 1); // feet = bottom edge of the trimmed sprite
      this.applySize(idleKey);
      this.container.add(this.sprite);
    } else {
      this.fallbackRect = this.scene.add.rectangle(0, -24, 32, 48, 0xff8fab);
      this.container.add(this.fallbackRect);
    }
  }

  /** Scale so the trimmed character always renders at AVATAR_HEIGHT. */
  private applySize(textureKey: string) {
    if (!this.sprite || !this.scene.textures.exists(textureKey)) return;
    const source = this.scene.textures.get(textureKey).source?.[0];
    if (source && source.height > 0) {
      this.sprite.setScale(AVATAR_HEIGHT / source.height);
    }
  }

  updateState(direction: CompassDirection | 'idle', isMoving: boolean, delta: number, rest: AvatarRest | null) {
    if (direction !== 'idle') this.facing = direction;
    if (isMoving) this.lastMoveTime = this.scene.time.now;
    const sprite = this.sprite;
    if (!sprite) return;

    const previousTop = this.rest ? restBounds(this.rest).top : AVATAR_HEIGHT;
    const restAnimation = rest && this.scene.anims.get(restAnimationKey(this.currentLook, rest.pose, rest.direction));
    this.rest = restAnimation ? rest : null;
    if (restAnimation) {
      sprite.setOrigin(0.5, REST_ORIGIN_Y).setScale(REST_SCALE);
      if (this.reducedMotion.matches) {
        const firstFrame = restAnimation.frames[0].textureFrame;
        if (sprite.anims.isPlaying || sprite.texture.key !== REST_TEXTURE || sprite.frame.name !== firstFrame) {
          sprite.stop().setTexture(REST_TEXTURE, firstFrame);
        }
      } else if (!sprite.anims.isPlaying || sprite.anims.currentAnim?.key !== restAnimation.key) {
        sprite.play(restAnimation.key);
      }
    } else {
      this.updateWalkAnimation(sprite, isMoving);
    }

    const top = this.rest ? restBounds(this.rest).top : AVATAR_HEIGHT;
    const targetX = this.rest ? this.rest.x - this.container.x : 0;
    const targetY = this.rest ? this.rest.y - this.container.y : 0;
    const ease = this.reducedMotion.matches ? 1 : Math.min(1, delta / 80);
    // Keep the head at its current height as the pose changes, then ease into place.
    sprite.setPosition(
      Phaser.Math.Linear(sprite.x, targetX, ease),
      Phaser.Math.Linear(sprite.y + top - previousTop, targetY, ease),
    );
    if (this.reaction) {
      const label = this.getLabelAnchor();
      this.reaction.anchor.setPosition(label.x, label.y - REACTION_OFFSET);
    }
  }

  private updateWalkAnimation(sprite: Phaser.GameObjects.Sprite, isMoving: boolean) {
    const walkKey = `${this.currentLook}-walk-${this.facing}`;
    const idleKey = `${this.currentLook}-idle-${this.facing}`;
    const hasWalk = this.scene.anims.exists(walkKey);
    const inGrace = this.scene.time.now - this.lastMoveTime < 140; // finish the step smoothly

    if (hasWalk && (isMoving || inGrace)) {
      const alreadyPlaying =
        sprite.anims.isPlaying && sprite.anims.currentAnim?.key === walkKey;
      if (!alreadyPlaying) {
        sprite.setOrigin(0.5, 1).play(walkKey, true);
        this.applySize(`${this.currentLook}-walk-${this.facing}-0`);
      }
    } else if (sprite.anims.isPlaying || sprite.texture.key !== idleKey) {
      sprite.stop().setTexture(idleKey).setFrame(0).setOrigin(0.5, 1);
      this.applySize(idleKey);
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
    const top = this.rest ? restBounds(this.rest).top : AVATAR_HEIGHT;
    return {
      x: this.container.x + (this.sprite?.x ?? 0),
      y: this.container.y + (this.sprite?.y ?? 0) - top,
    };
  }

  getVisualBounds(bounds: Phaser.Geom.Rectangle) {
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
