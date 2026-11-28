import Phaser from 'phaser';
import type { AvatarConfig } from '../types';
import type { CompassDirection } from '../assets/assets';
import { getReactionEmojiFrame, REACTION_EMOJI_KEY } from '../assets/reactionEmoji';
import { LIGHT_GLOW_DEPTH } from './WorldLighting';

// Every trimmed sprite (idle + walk) renders at this exact height.
// Exported because the sprite is drawn from its feet up, so anything aiming at
// the middle of the character (the camera) has to lift by half of this.
export const AVATAR_HEIGHT = 48;
const REACTION_OFFSET = AVATAR_HEIGHT + 33;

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

  constructor(scene: Phaser.Scene, x: number, y: number, config: AvatarConfig) {
    this.scene = scene;
    this.container = scene.add.container(x, y);
    this.currentLook = config.look || 'boy';
    this.build();
  }

  private build() {
    this.container.removeAll(true);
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

  updateState(direction: CompassDirection | 'idle', isMoving: boolean) {
    if (direction !== 'idle') this.facing = direction;
    if (isMoving) this.lastMoveTime = this.scene.time.now;
    if (!this.sprite) return;

    const walkKey = `${this.currentLook}-walk-${this.facing}`;
    const idleKey = `${this.currentLook}-idle-${this.facing}`;
    const hasWalk = this.scene.anims.exists(walkKey);
    const inGrace = this.scene.time.now - this.lastMoveTime < 140; // finish the step smoothly

    if (hasWalk && (isMoving || inGrace)) {
      const alreadyPlaying =
        this.sprite.anims.isPlaying && this.sprite.anims.currentAnim?.key === walkKey;
      if (!alreadyPlaying) {
        this.sprite.play(walkKey, true);
        this.sprite.setY(0); // same ground line as idle
        this.applySize(`${this.currentLook}-walk-${this.facing}-0`);
      }
    } else if (this.sprite.anims.isPlaying || this.sprite.texture.key !== idleKey) {
      this.sprite.stop();
      this.sprite.setTexture(idleKey);
      this.sprite.setFrame(0);
      this.sprite.setY(0);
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
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    const { x, y } = this.container;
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
    this.reaction?.anchor.setPosition(x, y - REACTION_OFFSET);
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