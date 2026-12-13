import Phaser from 'phaser';
import { getRoomAtPosition, getRoomInLightingArea, type Room } from '../world/rooms';
import { findWalkAwayPath } from '../world/findWalkAwayPath';
import { getCallRange, isWithinCallRange, type CallRange, type Position } from '../world/callRange';
import type { PlayerPosition } from '../../features/multiplayer/hooks/useMultiplayer';
import type { AvatarConfig, MovementDirection } from '../types';
import { AvatarRenderer, AVATAR_HEIGHT, SIDE_SIT_HIP_OFFSET, type AvatarRest } from './AvatarRenderer';
import { RoomDoor } from './RoomDoor';
import { DEFAULT_AVATAR } from '../types';
import { FURNITURE_DIRECTIONS, FURNITURE_SCALE_OVERRIDES, getFurnitureType, type FurnitureInstance, type FurnitureType } from '../entities/furniture';
import {
  clampFurnitureX,
  findFreeSpot,
  furnitureBackWallLimit,
  getHouseLayout,
  getStreetLayout,
  getWalkableBounds,
  HOUSE_SIDE_WALL_WIDTH,
  type HouseLayout,
  type WallRect,
} from '../world/layouts';
import {
  preloadCharacterAssets,
  preloadHouseAssets,
  HOUSE_TEXTURES,
  createCharacterAnimations,
  INPUT_TO_COMPASS,
  type CompassDirection,
  preloadFurnitureAssets,
  prepareFurnitureTextures,
  getFurnitureContacts,
  occupiedSeatTexture,
} from '../assets/assets';
import { FURNITURE_EXPANSION_KEY } from '../assets/furnitureExpansion';
import { REACTION_EMOJI_KEY, REACTION_EMOJI_SIZE, REACTION_EMOJI_URL } from '../assets/reactionEmoji';
import { createOutsideYardTexture, getOutsideLawnBounds, OUTSIDE_GRASS_COLOR, preloadOutsideAssets } from '../world/outside';
import { buildYardFeatures, preloadYardFeatures } from '../world/yardFeatures';
import { Animals, preloadAnimals } from '../world/Animals';
import { Street } from '../world/Street';
import { getTimeOfDay, type TimeOfDay } from '../world/timeOfDay';
import { LIGHT_GLOW_DEPTH, WorldLighting } from './WorldLighting';
import type { PresenceStatus } from '../world/playerStatus';
import { playerStatusTexture, preparePlayerStatusTextures } from './playerStatusArt';

export interface MainSceneConfig {
  avatar?: AvatarConfig;
  playerStatus?: PresenceStatus;
  spawnPosition?: Position | null;
  layout?: HouseLayout;
  timeOfDay?: TimeOfDay;
  darkRooms?: ReadonlySet<string>;
  furniture?: FurnitureInstance[];
  onPositionUpdate?: (pos: Omit<PlayerPosition, 'userId'>) => void;
  onRoomChange?: (room: Room | null) => void;
  onCallRangeChange?: (range: CallRange | null) => void;
  onReady?: () => void;
  onFurnitureMove?: (id: string, x: number, y: number, layer: number) => void;
}

interface RemotePlayer {
  avatar: AvatarRenderer;
  nameText: Phaser.GameObjects.Text;
  statusIcon: Phaser.GameObjects.Image;
  positions: (Position & { time: number; running: boolean })[];
  resting?: boolean;
  restDirection: CompassDirection | 'idle';
  currentAvatar: AvatarConfig;
  compass: CompassDirection;
}

interface FurnitureDrag {
  id: string;
  pointerId: number;
  origin: Position;
  offsetX: number;
  offsetY: number;
  moved: boolean;
  selectBehindOnClick: boolean;
}

const FLOOR_MAT_DEPTH = -9;
const REST_ACTIVATION_DISTANCE = 12;
const REST_EXIT_CLEARANCE = 1;
const POSITION_BROADCAST_MS = 100;
const REMOTE_INTERPOLATION_MS = 140;
const REMOTE_POSITION_HISTORY = 8;
const MOVE_EASE_PER_SEC = 16;
const RUN_SPEED_MULTIPLIER = 1.75;
const OPPOSITE_DIRECTION: Record<CompassDirection, CompassDirection> = {
  north: 'south', south: 'north', east: 'west', west: 'east',
};
const PLAYER_NAME_GAP = 6;
const STATUS_ICON_SIZE = 7.15;
const STATUS_ICON_GAP = 3;

// 🎥 Camera
const ZOOM_MAX = 3;
const ZOOM_DEFAULT = 2; // close enough that you feel inside the room
const ZOOM_ENTRY = 0.95; // the whole house, before the arrival zoom-in
const ZOOM_ENTRY_MS = 1000;
const ZOOM_TRANSITION_MS = 220;
const ZOOM_STEP = 1.12; // wheel / +- zoom is multiplicative, so it feels even
const RECENTER_PER_SEC = 4.5; // how quickly a dragged view slides back
const PAN_MARGIN = 280; // how far past the walls you may drag
// The avatar is drawn feet-down from its position, so aim the camera at its
// middle instead — otherwise the body sits above the centre of the screen.
const FOCUS_LIFT = AVATAR_HEIGHT / 2;

export default class MainScene extends Phaser.Scene {
  // Player
  private localAvatar!: AvatarRenderer;
  private localNameText!: Phaser.GameObjects.Text;
  private localStatusIcon!: Phaser.GameObjects.Image;
  private playerStatus: PresenceStatus = 'online';
  private spawnPosition: Position | null = null;
  private localPhysicsBody!: Phaser.GameObjects.Zone;
  private localAvatarConfig: AvatarConfig = DEFAULT_AVATAR;
  private currentDirection: PlayerPosition['direction'] = 'idle';
  private approachDirection: MovementDirection | null = null;
  private localResting = false;
  private localRunning = false;
  private stoodUpAt: {
    furnitureId: string;
    direction: MovementDirection | 'idle';
    // Undefined until planned. Null when every nearby exit is blocked.
    exit?: Position | null;
  } | null = null;
  private speed = 80;
  /** Last axis the player committed to, so two keys never produce a diagonal. */
  private moveAxis: 'x' | 'y' = 'x';

  // Input
  private touchDirection: MovementDirection | null = null;
  private touchRunning = false;
  private cursors!: Pick<Phaser.Types.Input.Keyboard.CursorKeys, 'up' | 'down' | 'left' | 'right' | 'shift'>;
  private wasd!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  };

  // World
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private doorBodies!: Phaser.Physics.Arcade.StaticGroup;
  private roomDoors: RoomDoor[] = [];
  private currentRoom: Room | null = null;
  private hudRoom: Room | null = null;
  private currentLayout: HouseLayout | null = null;
  private currentRooms: Room[] = [];
  private worldFloor: Phaser.GameObjects.TileSprite | Phaser.GameObjects.Rectangle | null = null;
  private worldLawn: Phaser.GameObjects.Rectangle | null = null;
  private worldYard: Phaser.GameObjects.Image | null = null;
  private yardFeatures: Phaser.GameObjects.GameObject[] = [];
  private animals: Animals | null = null;
  private street: Street | null = null;
  private timeOfDay: TimeOfDay = 'morning';
  private darkRooms: ReadonlySet<string> = new Set();
  private worldLighting: WorldLighting | null = null;
  private worldWallVisuals: (Phaser.GameObjects.TileSprite | Phaser.GameObjects.Rectangle)[] = [];
  private wallBases: { sprite: Phaser.GameObjects.TileSprite | Phaser.GameObjects.Rectangle; baseY: number }[] = [];
  private wallPosts: (Phaser.GameObjects.TileSprite | Phaser.GameObjects.Rectangle)[] = [];

  // Remote players
  private remotePlayers = new Map<string, RemotePlayer>();
  private readonly remoteOccupants: Position[] = [];

  // Furniture
  private furnitureSprites = new Map<string, Phaser.GameObjects.Container>();
  private readonly seatArmrests = new Map<Phaser.GameObjects.Container, Phaser.GameObjects.Sprite>();
  private readonly occupiedNorthSeats = new Set<string>();
  private furnitureBodies!: Phaser.Physics.Arcade.StaticGroup;
  private furnitureCollider!: Phaser.Physics.Arcade.Collider;
  private pendingFurniture: FurnitureInstance[] = [];
  private readonly avatarBounds = new Phaser.Geom.Rectangle();
  private editMode = false;
  private draggingFurniture: FurnitureDrag | null = null;
  private furniturePlacementPreview: Phaser.GameObjects.Container | null = null;
  private selectedFurnitureId: string | null = null;
  private selectionIndicator: Phaser.GameObjects.Rectangle | null = null;
  private partnerSpeaking = false;
  private speakingIndicator: Phaser.GameObjects.Text | null = null;
  public isReady = false;

  // Camera — how far the view is dragged away from the character, in world px
  private panOffset = { x: 0, y: 0 };
  private panning = false;
  private panStart = { pointerX: 0, pointerY: 0, offsetX: 0, offsetY: 0 };
  private cameraAtMinZoom = false;
  private playerIsMoving = false;
  private walkAway: { roomId: string | null; waypoints: Position[] } | null = null;
  private callPartnerPosition: Position | null = null;
  private partnerCallRange: CallRange | null = null;

  // Broadcast throttling
  private lastBroadcastTime = 0;
  private lastBroadcastX = 0;
  private lastBroadcastY = 0;
  private minMovement = 2;

  // Callbacks
  private callbacksRef: {
    onPositionUpdate?: MainSceneConfig['onPositionUpdate'];
    onRoomChange?: MainSceneConfig['onRoomChange'];
    onCallRangeChange?: MainSceneConfig['onCallRangeChange'];
    onReady?: MainSceneConfig['onReady'];
    onFurnitureMove?: MainSceneConfig['onFurnitureMove'];
  } = {};

  constructor() {
    super({ key: 'MainScene' });
  }

  preload() {
    preloadCharacterAssets(this);
    preloadHouseAssets(this);
    preloadFurnitureAssets(this);
    preloadOutsideAssets(this);
    preloadYardFeatures(this);
    preloadAnimals(this);
    this.load.spritesheet(REACTION_EMOJI_KEY, REACTION_EMOJI_URL, {
      frameWidth: REACTION_EMOJI_SIZE,
      frameHeight: REACTION_EMOJI_SIZE,
    });
  }

  init(data: MainSceneConfig = {}) {
    this.callbacksRef.onPositionUpdate = data.onPositionUpdate;
    this.callbacksRef.onRoomChange = data.onRoomChange;
    this.callbacksRef.onCallRangeChange = data.onCallRangeChange;
    this.callbacksRef.onReady = data.onReady;
    this.callbacksRef.onFurnitureMove = data.onFurnitureMove;
    this.localAvatarConfig = data.avatar ?? DEFAULT_AVATAR;
    this.playerStatus = data.playerStatus ?? 'online';
    this.spawnPosition = data.spawnPosition ?? null;
    this.currentLayout = data.layout ?? getHouseLayout(null);
    this.timeOfDay = data.timeOfDay ?? getTimeOfDay(new Date());
    this.darkRooms = data.darkRooms ?? new Set();
    this.currentRooms = [...this.currentLayout.rooms, this.currentLayout.yard];
    this.pendingFurniture = data.furniture ?? [];
  }

  public updateConfig(config: MainSceneConfig) {
    this.callbacksRef.onPositionUpdate = config.onPositionUpdate;
    this.callbacksRef.onRoomChange = config.onRoomChange;
    this.callbacksRef.onCallRangeChange = config.onCallRangeChange;
    this.callbacksRef.onReady = config.onReady;
    this.callbacksRef.onFurnitureMove = config.onFurnitureMove;
    if (config.timeOfDay && config.timeOfDay !== this.timeOfDay) {
      this.timeOfDay = config.timeOfDay;
      this.worldLighting?.setPhase(this.timeOfDay);
    }
    const darkRooms = config.darkRooms;
    if (darkRooms && this.darkRooms !== darkRooms) {
      this.darkRooms = darkRooms;
      this.worldLighting?.setRoomLights(darkRooms);
    }
    if (config.playerStatus) this.setPlayerStatus(config.playerStatus);
    if (config.avatar) {
      this.localAvatarConfig = config.avatar;
      if (this.localAvatar) {
        this.localAvatar.update(config.avatar);
        this.localNameText.setText(config.avatar.name);
      }
    }
    if (config.layout && config.layout.id !== this.currentLayout?.id) {
      this.currentLayout = config.layout;
      this.currentRooms = [...config.layout.rooms, config.layout.yard];
      this.rebuildWorld();
    }
  }

  create() {
    this.resetSceneState();
    createCharacterAnimations(this);
    preparePlayerStatusTextures(this);
    prepareFurnitureTextures(this);
    if (this.textures.exists(REACTION_EMOJI_KEY)) {
      this.textures.get(REACTION_EMOJI_KEY).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }

    this.doorBodies = this.physics.add.staticGroup();
    this.worldLighting = new WorldLighting(this, this.timeOfDay);
    this.buildWorld();

    const spawn = this.spawnPosition ?? this.currentLayout?.spawn ?? { x: 400, y: 300 };
    const walkable = this.currentLayout ? getWalkableBounds(this.currentLayout) : null;
    const spawnX = walkable ? Phaser.Math.Clamp(spawn.x, walkable.x + 6, walkable.x + walkable.width - 6) : spawn.x;
    const spawnY = walkable ? Phaser.Math.Clamp(spawn.y, walkable.y + 4, walkable.y + walkable.height - 4) : spawn.y;

    this.localAvatar = new AvatarRenderer(this, spawnX, spawnY, this.localAvatarConfig);
    this.localAvatar.setDepth(6);
    this.localNameText = this.addPlayerName(this.localAvatarConfig.name);
    this.localStatusIcon = this.addPlayerStatusIcon(this.playerStatus);
    this.positionPlayerLabel(this.localNameText, this.localStatusIcon, this.localAvatar.getLabelAnchor());

    // Physics body sits on the feet. Arcade defaults to 64×64 unless the Game
    // Object has displayWidth (Shapes don't), which reads as an invisible wall.
    this.localPhysicsBody = this.add.zone(spawnX, spawnY, 12, 8);
    this.physics.world.enable(this.localPhysicsBody);
    const spawnBody = this.localPhysicsBody.body as Phaser.Physics.Arcade.Body;
    spawnBody.setSize(12, 8);
    spawnBody.setCollideWorldBounds(true);
    this.physics.add.collider(this.localPhysicsBody, this.walls);
    this.physics.add.collider(this.localPhysicsBody, this.doorBodies);
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, this.updateWorldInteractions, this);
    // Arcade's post-update applies the body position to the zone before we draw the avatar.
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.updateAfterPhysics, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, this.updateWorldInteractions, this);
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.updateAfterPhysics, this);
      this.animals?.destroy();
      this.animals = null;
    });

    this.applyWorldBounds();
    this.setupCamera();
    this.street?.setLightStrength(this.worldLighting.update());

    // 🔍 Zoom: mouse wheel OR + / - keys
    this.input.on(
      'wheel',
      (
        pointer: Phaser.Input.Pointer,
        _objects: unknown[],
        _deltaX: number,
        deltaY: number
      ) => {
        if (deltaY && !pointer.event.ctrlKey && !pointer.event.metaKey) {
          this.zoomCamera(deltaY < 0 ? 'in' : 'out');
        }
      }
    );
    const zoomWithKeyboard = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || this.isMovementBlocked()) return;
      if (event.key === '+' || event.key === '=') this.zoomCamera('in');
      else if (event.key === '-') this.zoomCamera('out');
    };
    window.addEventListener('keydown', zoomWithKeyboard);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', zoomWithKeyboard));

    // Input
    if (this.input.keyboard) {
      // Leave native text editing keys available while the game is open.
      this.cursors = this.input.keyboard.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.UP,
        down: Phaser.Input.Keyboard.KeyCodes.DOWN,
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        shift: Phaser.Input.Keyboard.KeyCodes.SHIFT,
      }, false) as MainScene['cursors'];
      this.wasd = this.input.keyboard.addKeys({
        W: Phaser.Input.Keyboard.KeyCodes.W,
        A: Phaser.Input.Keyboard.KeyCodes.A,
        S: Phaser.Input.Keyboard.KeyCodes.S,
        D: Phaser.Input.Keyboard.KeyCodes.D,
      }, false) as MainScene['wasd'];
    }

    // Furniture drag handlers (scene-level)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.editMode || this.draggingFurniture) return;
      const sprite = this.findFurnitureAt(pointer.worldX, pointer.worldY);
      if (!sprite) {
        this.clearSelection();
        return;
      }
      const id = sprite.getData('furnitureId') as string;
      const selectBehindOnClick = this.selectedFurnitureId === id;
      this.selectFurniture(id);
      this.draggingFurniture = {
        id,
        pointerId: pointer.id,
        origin: { x: sprite.x, y: sprite.y },
        offsetX: pointer.worldX - sprite.x,
        offsetY: pointer.worldY - sprite.y,
        moved: false,
        selectBehindOnClick,
      };
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.draggingFurniture?.pointerId !== pointer.id) return;
      this.updateFurnitureDrag(pointer);
      this.finishFurnitureDrag(pointer);
    });

    // 🖐️ Drag the room to look around. Registered after the furniture handlers
    // above, so a press that grabbed furniture never also pans the camera.
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      if (this.draggingFurniture) return;
      this.panning = true;
      this.panStart = {
        pointerX: pointer.x,
        pointerY: pointer.y,
        offsetX: this.panOffset.x,
        offsetY: this.panOffset.y,
      };
      this.input.setDefaultCursor('grabbing');
    });

    this.input.on('pointerup', () => this.endPan());

    this.updateRoom();

    if (this.pendingFurniture.length > 0) {
      this.setFurniture(this.pendingFurniture);
      this.pendingFurniture = [];
    }

    this.isReady = true;
    this.broadcastPosition();
    this.callbacksRef.onReady?.();
  }

  shutdown() {
    this.resetSceneState();
  }

  private resetSceneState() {
    this.isReady = false;
    this.localResting = false;
    this.localRunning = false;
    this.approachDirection = null;
    this.stoodUpAt = null;
    this.panOffset = { x: 0, y: 0 };
    this.panning = false;
    this.cameraAtMinZoom = false;
    this.playerIsMoving = false;
    this.moveAxis = 'x';
    this.setTouchDirection(null);
    this.walkAway = null;
    this.setCallPartnerPosition(null);
    this.seatArmrests.forEach((armrest) => armrest.destroy());
    this.seatArmrests.clear();
    this.furnitureSprites.clear();
    this.remotePlayers.clear();
    this.remoteOccupants.length = 0;
    this.wallBases = [];
    this.wallPosts = [];
    this.worldWallVisuals = [];
    this.roomDoors.forEach((door) => door.destroy());
    this.roomDoors = [];
    this.worldFloor = null;
    this.worldLawn = null;
    this.worldYard = null;
    this.yardFeatures = [];
    this.animals?.destroy();
    this.animals = null;
    this.street?.destroy();
    this.street = null;
    this.worldLighting?.destroy();
    this.worldLighting = null;
    this.draggingFurniture = null;
    this.clearFurniturePlacementPreview();
    this.selectedFurnitureId = null;
    this.selectionIndicator = null;
    this.speakingIndicator = null;
    this.furnitureCollider = null as unknown as Phaser.Physics.Arcade.Collider;
  }

  private buildWorld() {
    const layout = this.currentLayout;
    if (!layout) return;
    this.worldLighting?.setLayout(layout, this.darkRooms);

    // Clear previous visuals
    if (this.worldFloor) {
      this.worldFloor.destroy();
      this.worldFloor = null;
    }
    if (this.worldLawn) {
      this.worldLawn.destroy();
      this.worldLawn = null;
    }
    if (this.worldYard) {
      this.worldYard.destroy();
      this.worldYard = null;
    }
    this.yardFeatures.forEach((feature) => feature.destroy());
    this.animals?.destroy();
    this.street?.destroy();
    this.worldWallVisuals.forEach((v) => v.destroy());
    this.worldWallVisuals = [];
    this.wallBases = [];
    this.wallPosts = [];
    if (this.walls) {
      this.walls.clear(true, true);
    } else {
      this.walls = this.physics.add.staticGroup();
    }

    this.doorBodies.clear(true, true);
    this.roomDoors.forEach((door) => door.destroy());
    this.roomDoors = [...layout.doorways, layout.property.gate].map((doorway) => {
      const { x, y, axis, span } = doorway;
      const zone = this.addStaticBox(
        this.doorBodies, x, y, axis === 'x' ? span : 8, axis === 'y' ? span : 8
      );
      return new RoomDoor(this, doorway, zone.body as Phaser.Physics.Arcade.StaticBody, this.furnitureDepthInBounds);
    });

    const { floor: floorKey, horizontalWall, verticalWall } = HOUSE_TEXTURES;

    const centerX = layout.left + layout.width / 2;

    const lawn = getOutsideLawnBounds(layout);
    this.worldLawn = this.add
      .rectangle(lawn.x, lawn.y, lawn.width, lawn.height, OUTSIDE_GRASS_COLOR)
      .setOrigin(0, 0)
      .setDepth(-1002);

    const yard = createOutsideYardTexture(this, layout);
    this.worldYard = this.add
      .image(centerX, layout.height / 2, yard)
      .setDepth(-1001);

    const { visuals, obstacles, fieldTreeTrunks } = buildYardFeatures(this, layout);
    this.yardFeatures = visuals;
    this.animals = new Animals(this, layout, [...obstacles, ...fieldTreeTrunks]);
    for (const obstacle of obstacles) {
      this.addWallCollider(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
    }

    const street = getStreetLayout(layout);
    this.street = new Street(this, street, lawn);
    const { road, crosswalk } = street;
    const crossingRight = crosswalk.x + crosswalk.width;
    const roadRight = road.x + road.width;
    // Pedestrians use the marked crossing. Keep the traffic lanes on either side clear.
    this.addWallCollider((road.x + crosswalk.x) / 2, road.y + road.height / 2, crosswalk.x - road.x, road.height);
    this.addWallCollider((crossingRight + roadRight) / 2, road.y + road.height / 2, roadRight - crossingRight, road.height);

    // The floor meets the centers of the outer wall posts.
    if (this.textures.exists(floorKey)) {
      this.textures.get(floorKey).setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.worldFloor = this.add.tileSprite(
        centerX,
        layout.height / 2,
        layout.width - HOUSE_SIDE_WALL_WIDTH,
        layout.height - 32,
        floorKey
      );
    } else {
      this.worldFloor = this.add.rectangle(
        centerX,
        layout.height / 2,
        layout.width - HOUSE_SIDE_WALL_WIDTH,
        layout.height - 32,
        layout.floorColor
      );
    }
    this.worldFloor.setDepth(-10);

    // ─── Visuals first so collision can copy the drawn size ───
    for (const wall of layout.walls) {
      if (wall.w < wall.h) continue;
      this.pushWallVisual(wall, horizontalWall, layout);
    }
    for (const wall of layout.walls) {
      if (wall.w >= wall.h) continue;
      this.pushWallVisual(wall, verticalWall, layout);
    }
    this.liftPostsOverBands();

    // ─── Physics: horizontal = 16px base strip; vertical = the visible post ───
    let postIndex = 0;
    for (const wall of layout.walls) {
      const isHorizontal = wall.w >= wall.h;

      if (isHorizontal) {
        const baseH = 16;
        const baseY = wall.y + wall.h / 2 - baseH / 2;
        this.addWallCollider(wall.x, baseY, wall.w, baseH);
        continue;
      }

      const post = this.wallPosts[postIndex++];
      if (!post) continue;

      let postTop = post.y - post.height / 2;
      const postBottom = post.y + post.height / 2;
      for (const hw of layout.walls) {
        if (hw.w < hw.h) continue;
        const hwTop = hw.y - hw.h / 2;
        const hwBottom = hw.y + hw.h / 2;
        if (postTop >= hwTop - 1 && postTop <= hwBottom) {
          postTop = hwBottom - 16;
          break;
        }
      }
      const ph = postBottom - postTop;
      this.addWallCollider(post.x, postTop + ph / 2, post.width, ph);
    }
  }

  private pushWallVisual(
    wall: { x: number; y: number; w: number; h: number },
    key: string,
    layout: HouseLayout
  ) {
    const isHorizontal = wall.w >= wall.h;
    let visual: Phaser.GameObjects.TileSprite | Phaser.GameObjects.Rectangle;

    if (this.textures.exists(key)) {
      const tex = this.textures.get(key);
      tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
      visual = this.add.tileSprite(wall.x, wall.y, wall.w, wall.h, key);
    } else {
      visual = this.add.rectangle(wall.x, wall.y, wall.w, wall.h, layout.wallColor);
    }

    if (isHorizontal) {
      const baseY = wall.y + wall.h / 2 - 8;
      visual.setDepth(baseY);
      this.wallBases.push({ sprite: visual, baseY });
    } else {
      visual.setDepth(wall.y + 0.5);
      this.wallPosts.push(visual);
    }

    this.worldWallVisuals.push(visual);
  }

  /**
   * Arcade StaticBody is 64×64 unless we pin width/height. Zone has
   * displayWidth, then setSize + reset so the box matches the visible edge.
   */
  private addWallCollider(x: number, y: number, w: number, h: number) {
    this.addStaticBox(this.walls, x, y, w, h);
  }

  private addStaticBox(
    group: Phaser.Physics.Arcade.StaticGroup,
    x: number,
    y: number,
    w: number,
    h: number
  ) {
    const width = Math.max(1, w);
    const height = Math.max(1, h);
    const zone = this.add.zone(x, y, width, height);
    group.add(zone);
    const body = zone.body as Phaser.Physics.Arcade.StaticBody;
    body.setSize(width, height);
    body.reset(x, y);
    return zone;
  }

  /** Keep vertical posts in front of the horizontal bands they plug into. */
  private liftPostsOverBands() {
    for (const post of this.wallPosts) {
      const postTop = post.y - post.height / 2;
      const postBottom = post.y + post.height / 2;
      let depth = post.depth;
      for (const band of this.wallBases) {
        if (postTop <= band.baseY && postBottom >= band.baseY) {
          depth = Math.max(depth, band.baseY + 0.5);
        }
      }
      post.setDepth(depth);
    }
  }

  private rebuildWorld() {
    this.buildWorld();
    this.applyWorldBounds();
    if (this.localPhysicsBody && this.currentLayout) {
      const { x, y, width, height } = getWalkableBounds(this.currentLayout);
      const body = this.localPhysicsBody.body as Phaser.Physics.Arcade.Body;
      body.reset(
        Phaser.Math.Clamp(this.localPhysicsBody.x, x + body.halfWidth, x + width - body.halfWidth),
        Phaser.Math.Clamp(this.localPhysicsBody.y, y + body.halfHeight, y + height - body.halfHeight)
      );
    }
    this.rebuildFurnitureCollision();
  }

  private applyWorldBounds() {
    const layout = this.currentLayout;
    if (!layout) return;
    const { x, y, width, height } = getWalkableBounds(layout);
    this.physics.world.setBounds(x, y, width, height);
    const lawn = this.worldLawn;
    if (lawn) this.cameras.main.setBounds(lawn.x, lawn.y, lawn.width, lawn.height);
  }

  /** Arrival shot: open on the whole house, then settle in on the character. */
  private setupCamera() {
    const cam = this.cameras.main;

    // Engine-level follow rather than our own scroll maths. Phaser recomputes
    // this in the camera's preRender from the camera's CURRENT size, so the
    // canvas resize that lands right after boot can't strand the view
    // off-centre. Lerp 1 means dead-centre with no trailing.
    // Phaser aims at (target - followOffset), hence the positive lift.
    cam.startFollow(this.localPhysicsBody, false, 1, 1, 0, FOCUS_LIFT);

    const minZoom = this.getMinCameraZoom();
    cam.setZoom(Math.max(ZOOM_ENTRY, minZoom));
    cam.zoomTo(Math.max(ZOOM_DEFAULT, minZoom), ZOOM_ENTRY_MS, 'Sine.easeInOut');
    cam.fadeIn(320);
    this.input.setDefaultCursor('grab');
  }

  private getMinCameraZoom() {
    const lawn = this.worldLawn;
    if (!lawn) return ZOOM_ENTRY;
    const { width, height } = this.scale.baseSize;
    // The world must cover both viewport axes at the widest zoom.
    return Math.max(Math.max(1, width) / lawn.width, Math.max(1, height) / lawn.height);
  }

  public zoomCamera(direction: 'in' | 'out' | 'reset') {
    if (this.isPlayerPaused() || !this.worldLawn) return;
    const cam = this.cameras.main;
    const minZoom = this.getMinCameraZoom();
    // Count rapid inputs from the current destination while easing from the visible zoom.
    const from = cam.zoomEffect.isRunning ? cam.zoomEffect.destination : cam.zoom;
    const next = direction === 'reset' ? ZOOM_DEFAULT : from * (direction === 'in' ? ZOOM_STEP : 1 / ZOOM_STEP);
    const target = Phaser.Math.Clamp(next, minZoom, Math.max(ZOOM_MAX, minZoom));
    if (target === from && direction !== 'reset') return;

    const atMinZoom = target === minZoom;
    if (direction === 'reset' || (atMinZoom && !this.cameraAtMinZoom)) {
      this.endPan();
      this.panOffset.x = 0;
      this.panOffset.y = 0;
    }
    this.cameraAtMinZoom = atMinZoom;
    if (target === cam.zoom || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      cam.zoomEffect.reset();
      cam.setZoom(target);
    } else {
      cam.zoomTo(target, ZOOM_TRANSITION_MS, 'Sine.easeOut', true);
    }
  }

  private endPan() {
    if (!this.panning) return;
    this.panning = false;
    this.input.setDefaultCursor('grab');
  }

  /** Snapshot for the HUD mini map. Positions are in world pixels. */
  public getMinimapSnapshot(): {
    you: { x: number; y: number };
    others: { x: number; y: number }[];
    view: { x: number; y: number; width: number; height: number };
    zoom: { canZoomIn: boolean; canZoomOut: boolean; canResetZoom: boolean };
  } | null {
    if (!this.isReady || !this.localPhysicsBody) return null;

    const others: { x: number; y: number }[] = [];
    this.remotePlayers.forEach((rp) => {
      const container = rp.avatar.getContainer();
      others.push({ x: container.x, y: container.y });
    });

    const cam = this.cameras.main;
    const view = cam.worldView;
    const canZoom = !this.isPlayerPaused();
    const minZoom = this.getMinCameraZoom();
    const zoom = cam.zoomEffect.isRunning ? cam.zoomEffect.destination : cam.zoom;
    return {
      you: { x: this.localPhysicsBody.x, y: this.localPhysicsBody.y },
      others,
      view: { x: view.x, y: view.y, width: view.width, height: view.height },
      zoom: {
        canZoomIn: canZoom && zoom < ZOOM_MAX,
        canZoomOut: canZoom && !this.cameraAtMinZoom && zoom > minZoom,
        canResetZoom: canZoom && (zoom !== Math.max(ZOOM_DEFAULT, minZoom) ||
          this.panOffset.x !== 0 || this.panOffset.y !== 0),
      },
    };
  }

  /** Shift the follow so the camera looks at a world point (mini-map click). */
  public lookAt(worldX: number, worldY: number) {
    if (!this.localPhysicsBody) return;
    this.panOffset.x = worldX - this.localPhysicsBody.x;
    this.panOffset.y = worldY - this.localPhysicsBody.y;
    this.clampPanOffset();
    this.cameras.main.setFollowOffset(-this.panOffset.x, FOCUS_LIFT - this.panOffset.y);
  }

  /** Keeps the view centre within the house plus a margin of yard. */
  private clampPanOffset() {
    const layout = this.currentLayout;
    if (!layout) return;
    const { x, y } = this.localPhysicsBody;
    const bounds = getWalkableBounds(layout);
    this.panOffset.x = Phaser.Math.Clamp(
      this.panOffset.x,
      bounds.x - PAN_MARGIN - x,
      bounds.x + bounds.width + PAN_MARGIN - x
    );
    this.panOffset.y = Phaser.Math.Clamp(
      this.panOffset.y,
      bounds.y - PAN_MARGIN - y,
      bounds.y + bounds.height + PAN_MARGIN - y
    );
  }

  public setTouchDirection(direction: MovementDirection | null, running = false) {
    this.touchDirection = direction;
    this.touchRunning = direction !== null && running;
    if (direction) this.moveAxis = direction === 'left' || direction === 'right' ? 'x' : 'y';
  }

  private justPressedX(): boolean {
    if (!this.cursors || !this.wasd) return false;
    return (
      Phaser.Input.Keyboard.JustDown(this.wasd.A) ||
      Phaser.Input.Keyboard.JustDown(this.wasd.D) ||
      Phaser.Input.Keyboard.JustDown(this.cursors.left) ||
      Phaser.Input.Keyboard.JustDown(this.cursors.right)
    );
  }

  private justPressedY(): boolean {
    if (!this.cursors || !this.wasd) return false;
    return (
      Phaser.Input.Keyboard.JustDown(this.wasd.W) ||
      Phaser.Input.Keyboard.JustDown(this.wasd.S) ||
      Phaser.Input.Keyboard.JustDown(this.cursors.up) ||
      Phaser.Input.Keyboard.JustDown(this.cursors.down)
    );
  }

  private isMovementBlocked() {
    if (this.isPlayerPaused()) return true;
    if (typeof document === 'undefined') return false;

    const activeElement = document.activeElement;
    const isInteractiveElement = activeElement instanceof HTMLElement &&
      (activeElement.matches('input, textarea, select, [contenteditable="true"]') ||
        activeElement.closest('input, textarea, select, [contenteditable="true"]'));
    const hasActiveOverlay = document.querySelector(
      '.chat-panel, .emoji-picker-backdrop, .game-ui-modal'
    );

    return Boolean(isInteractiveElement || hasActiveOverlay);
  }

  private updateCamera(delta: number) {
    const cam = this.cameras.main;
    const minZoom = this.getMinCameraZoom();
    const zoom = this.cameraAtMinZoom && !cam.zoomEffect.isRunning ? minZoom : Math.max(cam.zoom, minZoom);
    if (cam.zoom !== zoom) cam.setZoom(zoom);
    const dt = delta / 1000;

    if (this.panning) {
      const pointer = this.input.activePointer;
      if (pointer.isDown) {
        // Drag the world with the cursor: 1:1 in world units at any zoom.
        this.panOffset.x = this.panStart.offsetX - (pointer.x - this.panStart.pointerX) / cam.zoom;
        this.panOffset.y = this.panStart.offsetY - (pointer.y - this.panStart.pointerY) / cam.zoom;
        this.clampPanOffset();
      } else {
        // Released outside the canvas, so no pointerup arrived.
        this.endPan();
      }
    } else if (this.playerIsMoving && (this.panOffset.x !== 0 || this.panOffset.y !== 0)) {
      // Walking pulls the view back until the character is centred again.
      const k = 1 - Math.exp(-dt * RECENTER_PER_SEC);
      this.panOffset.x -= this.panOffset.x * k;
      this.panOffset.y -= this.panOffset.y * k;
      if (Math.hypot(this.panOffset.x, this.panOffset.y) < 0.5) {
        this.panOffset.x = 0;
        this.panOffset.y = 0;
      }
    }

    // The follow set up in setupCamera() does the centring; a drag just shifts
    // where it aims. Offset is subtracted by Phaser, so these signs are flipped.
    cam.setFollowOffset(-this.panOffset.x, FOCUS_LIFT - this.panOffset.y);
  }

  private updateWorldInteractions(_time: number, delta: number) {
    const feet = this.localPhysicsBody.body as Phaser.Physics.Arcade.Body;
    const remoteOccupants = this.remoteOccupants;
    remoteOccupants.length = 0;
    for (const player of this.remotePlayers.values()) {
      remoteOccupants.push(player.avatar.getContainer());
    }
    for (const door of this.roomDoors) door.update(delta, feet, remoteOccupants);
    this.street?.update(delta, feet.center, remoteOccupants);
    this.animals?.update(delta);
  }

  private updateAfterPhysics(time: number, delta: number) {
    const body = this.localPhysicsBody.body as Phaser.Physics.Arcade.Body;
    const movementBlocked = this.isMovementBlocked();
    const touch = this.touchDirection;
    const runInput = this.touchRunning || this.cursors?.shift.isDown === true;
    const moveSpeed = this.speed * (runInput ? RUN_SPEED_MULTIPLIER : 1);
    let vx = 0;
    let vy = 0;
    const left = !movementBlocked && (touch === 'left' || this.cursors?.left.isDown || this.wasd?.A.isDown);
    const right = !movementBlocked && (touch === 'right' || this.cursors?.right.isDown || this.wasd?.D.isDown);
    const up = !movementBlocked && (touch === 'up' || this.cursors?.up.isDown || this.wasd?.W.isDown);
    const down = !movementBlocked && (touch === 'down' || this.cursors?.down.isDown || this.wasd?.S.isDown);

    const wantX = left !== right;
    const wantY = up !== down;

    // Newest key wins. Holding two directions at once stays on one axis.
    if (wantX || wantY) {
      this.walkAway = null;
      if (this.justPressedX()) this.moveAxis = 'x';
      else if (this.justPressedY()) this.moveAxis = 'y';
      else if (wantX !== wantY) this.moveAxis = wantX ? 'x' : 'y';
    }

    if (wantX && (this.moveAxis === 'x' || !wantY)) {
      vx = left ? -moveSpeed : moveSpeed;
      this.currentDirection = left ? 'left' : 'right';
    } else if (wantY) {
      vy = up ? -moveSpeed : moveSpeed;
      this.currentDirection = up ? 'up' : 'down';
    } else {
      this.currentDirection = 'idle';
    }

    const hasMoveInput = vx !== 0 || vy !== 0;
    const wantsToMove = hasMoveInput || this.walkAway !== null;
    const restingFurnitureId = this.localAvatar.getRestingFurnitureId();
    if (wantsToMove && restingFurnitureId && !this.stoodUpAt) {
      this.stoodUpAt = { furnitureId: restingFurnitureId, direction: this.currentDirection };
    }
    const leavingRest = this.stoodUpAt !== null && this.localAvatar.hasRestMovement();
    const exitBlocked = this.stoodUpAt?.exit === null;
    const directionChanged = this.stoodUpAt?.direction !== this.currentDirection;
    const departureChanged = hasMoveInput && ((leavingRest && directionChanged) ||
      (exitBlocked && (directionChanged || !this.playerIsMoving)));
    if (this.stoodUpAt && departureChanged) {
      this.stoodUpAt.direction = this.currentDirection;
      this.stoodUpAt.exit = undefined;
    }
    if (!leavingRest && !movementBlocked && !this.walkAway) this.updateRestExit();

    const restExit = this.stoodUpAt?.exit;
    let restExitReached = false;
    const ease = 1 - Math.exp(-delta / 1000 * MOVE_EASE_PER_SEC);
    if (leavingRest) {
      body.setVelocity(0, 0);
    } else if (this.walkAway) {
      this.followWalkAway(body, this.walkAway);
    } else if (movementBlocked) {
      body.setVelocity(0, 0);
    } else if (restExit) {
      restExitReached = this.moveToward(body, restExit);
      if (restExitReached) this.stoodUpAt = null;
    } else if (vx !== 0) {
      body.setVelocity(Phaser.Math.Linear(body.velocity.x, vx, ease), 0);
    } else if (vy !== 0) {
      body.setVelocity(0, Phaser.Math.Linear(body.velocity.y, vy, ease));
    } else if (Math.abs(body.velocity.x) < 0.1 && Math.abs(body.velocity.y) < 0.1) {
      body.setVelocity(0, 0);
    } else {
      body.setVelocity(
        Phaser.Math.Linear(body.velocity.x, 0, ease),
        Phaser.Math.Linear(body.velocity.y, 0, ease)
      );
    }

    // Derive direction from ACTUAL velocity
    const speed = Math.hypot(body.velocity.x, body.velocity.y);
    this.playerIsMoving = hasMoveInput || speed > 12;
    if (speed > 12) {
      if (Math.abs(body.velocity.x) > Math.abs(body.velocity.y)) {
        this.currentDirection = body.velocity.x < 0 ? 'left' : 'right';
      } else {
        this.currentDirection = body.velocity.y < 0 ? 'up' : 'down';
      }
    } else if (speed < 2) {
      this.currentDirection = 'idle';
    }
    if (this.currentDirection !== 'idle' && !leavingRest) this.approachDirection = this.currentDirection;

    const approach = this.approachDirection && INPUT_TO_COMPASS[this.approachDirection];
    const rest = !wantsToMove && !this.stoodUpAt && speed < 2 ? this.getRestPlacement(this.localPhysicsBody, approach) : null;
    const restChanged = (rest !== null) !== this.localResting;
    this.localResting = rest !== null;
    const running = !restExit && hasMoveInput && runInput && speed > 8;
    const runChanged = running !== this.localRunning;
    this.localRunning = running;
    const facing = leavingRest ? this.stoodUpAt?.direction ?? 'idle' : this.currentDirection;
    this.localAvatar.setPosition(this.localPhysicsBody.x, this.localPhysicsBody.y);
    const bedside = this.localAvatar.updateState(
      facing === 'idle' ? 'idle' : INPUT_TO_COMPASS[facing],
      speed > 8,
      delta,
      rest,
      this.canWalkBetween,
      running,
    );
    if (bedside) body.reset(bedside.x, bedside.y);
    this.positionPlayerLabel(this.localNameText, this.localStatusIcon, this.localAvatar.getLabelAnchor());

    // Throttled broadcast
    const dx = this.localPhysicsBody.x - this.lastBroadcastX;
    const dy = this.localPhysicsBody.y - this.lastBroadcastY;
    const moved = Math.abs(dx) > this.minMovement || Math.abs(dy) > this.minMovement;
    const roomChanged = this.updateRoom();
    const callRangeChanged = this.updateCallRange();
    if (bedside || restExitReached || restChanged || runChanged || departureChanged || roomChanged || (callRangeChanged && (dx !== 0 || dy !== 0)) ||
        (time - this.lastBroadcastTime > POSITION_BROADCAST_MS && moved)) {
      this.broadcastPosition();
    }

    // Handle furniture dragging
    if (this.draggingFurniture) {
      const pointer = this.input.manager.pointers[this.draggingFurniture.pointerId];
      if (pointer?.isDown) this.updateFurnitureDrag(pointer);
      else this.finishFurnitureDrag();
    }

    // Draw near the end of the buffered positions instead of easing toward each arriving packet.
    const renderTime = time - REMOTE_INTERPOLATION_MS;
    this.remotePlayers.forEach((rp) => {
      const positions = rp.positions;
      while (positions.length > 1 && positions[1]!.time <= renderTime) positions.shift();
      const from = positions[0]!;
      const to = positions[1];
      const target = positions.at(-1)!;
      let newX = from.x;
      let newY = from.y;
      if (to) {
        // After a packet gap, spread the next movement over at most one buffer window.
        const start = Math.max(from.time, to.time - REMOTE_INTERPOLATION_MS);
        const amount = Phaser.Math.Clamp((renderTime - start) / (to.time - start), 0, 1);
        newX = Phaser.Math.Linear(from.x, to.x, amount);
        newY = Phaser.Math.Linear(from.y, to.y, amount);
      }
      const arrived = Math.hypot(target.x - newX, target.y - newY) < 1.5;
      const approach = rp.restDirection === 'idle' ? null : rp.restDirection;
      const rest = arrived && rp.resting !== false ? this.getRestPlacement(target, approach) : null;
      // Keep the person at their seat while their stand-up sequence finishes.
      const leavingRest = !rest && rp.avatar.hasRestMovement();
      if (!leavingRest) rp.avatar.setPosition(newX, newY);
      const direction = leavingRest ? rp.restDirection : arrived ? 'idle' : rp.compass;
      const moving = !arrived && !leavingRest;
      const running = moving && (to?.running ?? from.running);
      const bedside = rp.avatar.updateState(direction, moving, delta, rest, this.canWalkBetween, running);
      if (bedside && arrived) {
        // The partner's final position packet may arrive just after their stand-up finishes.
        target.x = bedside.x;
        target.y = bedside.y;
      }
      this.positionPlayerLabel(rp.nameText, rp.statusIcon, rp.avatar.getLabelAnchor());
    });

    // Speaking indicator above partner avatar
    const firstRemote = this.remotePlayers.values().next().value;
    if (this.partnerSpeaking && firstRemote) {
      if (!this.speakingIndicator) {
        this.speakingIndicator = this.add
          .text(0, 0, '🔊', { fontSize: '18px' })
          .setOrigin(0.5)
          .setDepth(1000);
      }
      const label = firstRemote.avatar.getLabelAnchor();
      const indicatorX = label.x + 18;
      const indicatorY = label.y + 14;
      const pulse = 1 + Math.sin(time / 120) * 0.18;
      this.speakingIndicator.setPosition(indicatorX, indicatorY);
      this.speakingIndicator.setScale(pulse);
    } else if (this.speakingIndicator) {
      this.speakingIndicator.destroy();
      this.speakingIndicator = null;
    }

    this.applyWorldObjectDepths();

    this.updateCamera(delta);
    if (this.worldLighting) {
      const lightStrength = this.worldLighting.update();
      this.street?.setLightStrength(lightStrength);
    }
  }

  private broadcastPosition() {
    this.lastBroadcastTime = this.time.now;
    this.lastBroadcastX = this.localPhysicsBody.x;
    this.lastBroadcastY = this.localPhysicsBody.y;
    const departureDirection = this.localAvatar.hasRestMovement() ? this.stoodUpAt?.direction : undefined;
    const payload = {
      x: this.localPhysicsBody.x,
      y: this.localPhysicsBody.y,
      room: this.currentRoom?.id ?? null,
      direction: this.localResting ? this.approachDirection ?? 'idle' : departureDirection ?? this.currentDirection,
      resting: this.localResting,
      running: this.localRunning,
      avatar: this.localAvatarConfig,
    };
    this.callbacksRef.onPositionUpdate?.(payload);
  }

  private updateRoom() {
    const { x, y } = this.localPhysicsBody;
    const room = getRoomAtPosition(x, y, this.currentRooms);
    const roomChanged = room?.id !== this.currentRoom?.id;
    this.currentRoom = room;

    // The room label and light switch follow the visible lighting at doorways.
    const hudRoom = getRoomInLightingArea(x, y, this.currentRooms) ?? room;
    if (hudRoom !== this.hudRoom) {
      this.hudRoom = hudRoom;
      this.callbacksRef.onRoomChange?.(hudRoom);
    }
    return roomChanged;
  }

  private addPlayerName(name: string) {
    return this.add.text(0, 0, name, {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: ZOOM_MAX,
    }).setOrigin(0.5).setDepth(LIGHT_GLOW_DEPTH + 1);
  }

  private addPlayerStatusIcon(status: PresenceStatus) {
    return this.add.image(0, 0, playerStatusTexture(status))
      .setDisplaySize(STATUS_ICON_SIZE, STATUS_ICON_SIZE).setDepth(LIGHT_GLOW_DEPTH + 1);
  }

  private positionPlayerLabel(name: Phaser.GameObjects.Text, icon: Phaser.GameObjects.Image, { x, y }: Position) {
    const labelY = y - PLAYER_NAME_GAP;
    name.setPosition(x - (STATUS_ICON_GAP + STATUS_ICON_SIZE) / 2, labelY);
    icon.setPosition(x + (name.width + STATUS_ICON_GAP) / 2, labelY);
  }

  private isPlayerPaused() {
    return this.playerStatus === 'offline' || this.playerStatus === 'sleeping';
  }

  public setPlayerStatus(status: PresenceStatus) {
    if (this.playerStatus === status) return;
    const wasPaused = this.isPlayerPaused();
    this.playerStatus = status;
    this.localStatusIcon.setTexture(playerStatusTexture(status));
    if (wasPaused === this.isPlayerPaused()) return;
    this.setTouchDirection(null);

    const body = this.localPhysicsBody.body as Phaser.Physics.Arcade.Body;
    body.stop();
    this.walkAway = null;
    this.stoodUpAt = null;
    this.endPan();
    this.input.keyboard?.resetKeys();
  }

  public canSleepHere() {
    return this.findRestFurniture(this.localPhysicsBody) !== undefined;
  }

  private restDistanceSquared({ x, y }: Position, furniture: Phaser.GameObjects.Container) {
    const dx = Math.max(0, Math.abs(x - furniture.x) - furniture.getData('width') / 2);
    const dy = Math.max(0, Math.abs(y - furniture.y) - furniture.getData('height') / 2);
    return dx * dx + dy * dy;
  }

  private findRestFurniture(position: Position) {
    let furniture: Phaser.GameObjects.Container | undefined;
    let bestDistanceSquared = REST_ACTIVATION_DISTANCE ** 2;
    for (const sprite of this.furnitureSprites.values()) {
      if (!sprite.getData('rest') || sprite.getData('furnitureId') === this.draggingFurniture?.id) continue;
      const distanceSquared = this.restDistanceSquared(position, sprite);
      // At equal distances, keep the furniture that is drawn in front.
      if (distanceSquared > bestDistanceSquared ||
          (distanceSquared === bestDistanceSquared && furniture && sprite.depth <= furniture.depth)) continue;
      if (distanceSquared > 0 && !this.canWalkBetween(position, sprite)) continue;
      furniture = sprite;
      bestDistanceSquared = distanceSquared;
    }
    return furniture;
  }

  private updateRestExit() {
    const standUp = this.stoodUpAt;
    if (!standUp) return;
    const furniture = this.furnitureSprites.get(standUp.furnitureId);
    const from = this.localPhysicsBody;
    if (!furniture?.getData('rest') || (!standUp.exit && this.restDistanceSquared(from, furniture) > REST_ACTIVATION_DISTANCE ** 2)) {
      this.stoodUpAt = null;
      return;
    }
    const exit = standUp.exit;
    if (exit === undefined || (exit && (!this.canWalkBetween(from, exit) || this.findRestFurniture(exit)))) {
      standUp.exit = this.findRestExit(furniture, standUp.direction);
    }
  }

  private findRestExit(furniture: Phaser.GameObjects.Container, direction: MovementDirection | 'idle'): Position | null {
    const { x, y } = this.localPhysicsBody;
    const clearance = REST_ACTIVATION_DISTANCE + REST_EXIT_CLEARANCE;
    const horizontal = furniture.getData('width') / 2 + clearance;
    const vertical = furniture.getData('height') / 2 + clearance;
    const exits = {
      left: { x: furniture.x - horizontal, y },
      right: { x: furniture.x + horizontal, y },
      up: { x, y: furniture.y - vertical },
      down: { x, y: furniture.y + vertical },
    };
    let closest: Position | null = null;
    let bestDistance = Infinity;
    for (const [heading, exit] of Object.entries(exits)) {
      if (!this.canWalkBetween({ x, y }, exit) || this.findRestFurniture(exit)) continue;
      if (heading === direction) return exit;
      const distance = Math.abs(exit.x - x) + Math.abs(exit.y - y);
      if (distance < bestDistance) {
        closest = exit;
        bestDistance = distance;
      }
    }
    return closest;
  }

  private readonly canWalkBetween = (from: Position, to: Position): boolean => {
    const { halfWidth, halfHeight } = this.localPhysicsBody.body as Phaser.Physics.Arcade.Body;
    const left = Math.min(from.x, to.x) - halfWidth;
    const right = Math.max(from.x, to.x) + halfWidth;
    const top = Math.min(from.y, to.y) - halfHeight;
    const bottom = Math.max(from.y, to.y) + halfHeight;
    const bounds = this.physics.world.bounds;
    if (!bounds.contains(left, top) || !bounds.contains(right, bottom)) return false;
    return ![this.walls, this.doorBodies, this.furnitureBodies].some((group) =>
      group?.getChildren().some((child) => {
        const body = (child as Phaser.GameObjects.Zone).body as Phaser.Physics.Arcade.StaticBody;
        return body.enable && left < body.right && right > body.left && top < body.bottom && bottom > body.top;
      }),
    );
  };

  private getRestPlacement(position: Position, approach: CompassDirection | null = null): AvatarRest | null {
    const furniture = this.findRestFurniture(position);
    if (!furniture) return null;
    const furnitureId = furniture.getData('furnitureId') as string;
    const { pose, spots, cushion, north, sideArmrestY } = furniture.getData('rest') as NonNullable<FurnitureType['rest']>;
    const direction = furniture.getData('direction') as CompassDirection;
    const width = furniture.getData('width') as number;
    const height = furniture.getData('height') as number;
    const { x, y } = furniture;
    const sideways = direction === 'east' || direction === 'west';
    // A sofa or shared bed uses the spot nearest to where the player stopped.
    const spotSide = spots === 2 ? ((sideways ? position.y < y : position.x < x) ? -1 : 1) : 0;
    const side = direction === 'west' || direction === 'north' ? -1 : 1;
    if (pose === 'lie') {
      // Line the head up with the pillows in each view.
      const verticalOffset = direction === 'north' ? -0.11 : -0.04;
      const pillowOffset = sideways ? -0.10 + spotSide * 0.13 : verticalOffset;
      // Approach the side the player came from. Along the bed's length, use the closest side.
      const incoming = approach && OPPOSITE_DIRECTION[approach];
      const negativeSide = sideways ? 'north' : 'west';
      const positiveSide = sideways ? 'south' : 'east';
      const fromNegative = incoming === negativeSide ||
        (incoming !== positiveSide && (sideways ? position.y < y : position.x < x));
      const bedside = (negative: boolean): NonNullable<AvatarRest['bedside']> => {
        const edge = negative ? -1 : 1;
        return {
          direction: negative ? negativeSide : positiveSide,
          x: sideways ? x - side * width * 0.10 : x + edge * width * 0.47,
          y: sideways ? y + edge * height * (negative ? 0.34 : 0.47) : y + height * 0.10,
        };
      };
      return {
        furnitureId, pose, direction,
        x: x + (sideways ? side * width * 0.20 : spotSide * width * 0.20),
        y: y + height * pillowOffset,
        bedside: bedside(fromNegative),
        oppositeBedside: bedside(!fromNegative),
      };
    }
    const northSeat = direction === 'north';
    const scale = FURNITURE_SCALE_OVERRIDES[furniture.getData('type') as string] ?? 1;
    if (sideways && cushion) {
      const [cushionX, cushionY, spotOffset] = cushion.east;
      const art = furniture.getByName<Phaser.GameObjects.Sprite>('furniture-art');
      const offsetX = cushionX * scale - (art?.displayWidth ?? width) / 2;
      const offsetY = cushionY * scale - (art?.displayHeight ?? height) / 2;
      const sideSpacing = spotOffset === undefined ? height * 0.17 : spotOffset * scale;
      return {
        furnitureId, pose, direction,
        x: x + (offsetX - SIDE_SIT_HIP_OFFSET.x) * side,
        y: y + offsetY + spotSide * sideSpacing - SIDE_SIT_HIP_OFFSET.y,
        armrestSeatId: sideArmrestY === undefined ? undefined : furnitureId,
      };
    }
    if (direction === 'south' && cushion) {
      const [cushionX, cushionY] = cushion.south;
      const offsetX = cushionX * scale - width / 2;
      return {
        furnitureId, pose, direction,
        x: x + (offsetX + spotSide * width * 0.20),
        y: y + cushionY * scale - height / 2,
      };
    }
    const northOffset = north ? north.inset * scale - height / 2 : -height * 0.10;
    const seatOffset = northSeat ? northOffset : height * (0.15 + (sideways ? spotSide * 0.17 : 0));
    return {
      furnitureId, pose, direction,
      x: x + (sideways ? side * width * 0.12 : spotSide * width * (northSeat ? 0.22 : 0.20)),
      y: y + seatOffset,
      northSeat: northSeat ? { id: furnitureId, centerY: y } : undefined,
    };
  }

  // ─── Remote Players ───
  public setRemotePlayer(userId: string, pos: PlayerPosition, status: PresenceStatus = 'online') {
    const position = { x: pos.x, y: pos.y, time: this.time.now, running: pos.running === true };
    let rp = this.remotePlayers.get(userId);
    if (!rp) {
      const avatar = new AvatarRenderer(this, pos.x, pos.y, pos.avatar ?? DEFAULT_AVATAR);
      avatar.setDepth(6);
      const nameText = this.addPlayerName(pos.avatar?.name ?? '💕');
      const statusIcon = this.addPlayerStatusIcon(status);
      this.positionPlayerLabel(nameText, statusIcon, avatar.getLabelAnchor());
      rp = {
        avatar,
        nameText,
        statusIcon,
        positions: [position],
        resting: pos.resting,
        restDirection: pos.direction === 'idle' ? 'idle' : INPUT_TO_COMPASS[pos.direction],
        currentAvatar: pos.avatar ?? DEFAULT_AVATAR,
        compass: pos.direction === 'idle' ? 'south' : INPUT_TO_COMPASS[pos.direction],
      };
      this.remotePlayers.set(userId, rp);
    } else {
      const texture = playerStatusTexture(status);
      if (rp.statusIcon.texture.key !== texture) rp.statusIcon.setTexture(texture);
      const positions = rp.positions;
      const last = positions[positions.length - 1]!;
      if (last.time === position.time) {
        positions[positions.length - 1] = position;
      } else if (last.x !== position.x || last.y !== position.y || last.running !== position.running) {
        positions.push(position);
        if (positions.length > REMOTE_POSITION_HISTORY) positions.shift();
      }
      rp.resting = pos.resting;
      rp.restDirection = pos.direction === 'idle' ? 'idle' : INPUT_TO_COMPASS[pos.direction];
      if (pos.direction !== 'idle') rp.compass = INPUT_TO_COMPASS[pos.direction];
      if (pos.avatar && !avatarsEqual(pos.avatar, rp.currentAvatar)) {
        rp.avatar.update(pos.avatar);
        rp.currentAvatar = pos.avatar;
        rp.nameText.setText(pos.avatar.name ?? '💕');
      }
    }
  }

  public removeRemotePlayer(userId: string) {
    const rp = this.remotePlayers.get(userId);
    if (rp) {
      rp.avatar.destroy();
      rp.nameText.destroy();
      rp.statusIcon.destroy();
      this.remotePlayers.delete(userId);
    }
    if (this.remotePlayers.size === 0 && this.speakingIndicator) {
      this.speakingIndicator.destroy();
      this.speakingIndicator = null;
    }
  }

  public clearRemotePlayers() {
    this.remotePlayers.forEach((rp) => {
      rp.avatar.destroy();
      rp.nameText.destroy();
      rp.statusIcon.destroy();
    });
    this.remotePlayers.clear();
    if (this.speakingIndicator) {
      this.speakingIndicator.destroy();
      this.speakingIndicator = null;
    }
  }

  // ─── Local Avatar ───
  public updateLocalAvatar(config: AvatarConfig) {
    this.localAvatarConfig = config;
    if (this.localAvatar) {
      this.localAvatar.update(config);
      this.localNameText.setText(config.name);
    }
  }

  public setCallPartnerPosition(position: Position | null) {
    this.callPartnerPosition = position;
    this.updateCallRange();
  }

  private updateCallRange() {
    const range = this.callPartnerPosition === null ? null
      : getCallRange(this.localPhysicsBody, this.callPartnerPosition, this.currentLayout?.rooms);
    if (range === this.partnerCallRange) return false;

    this.partnerCallRange = range;
    this.callbacksRef.onCallRangeChange?.(range);
    return true;
  }

  public walkAwayFromPartner() {
    const { x, y } = this.localPhysicsBody;
    const room = getRoomAtPosition(x, y, this.currentRooms);
    this.planWalkAway(room && room.id !== this.currentLayout?.yard.id ? room.id : null);
  }

  private planWalkAway(roomId: string | null) {
    const partner = this.callPartnerPosition;
    const layout = this.currentLayout;
    if (!partner || !layout) {
      this.walkAway = null;
      return;
    }

    const obstacles = [this.walls, this.furnitureBodies].flatMap((group) =>
      (group?.getChildren() ?? []).map((child) => {
        const { left, top, right, bottom } = (child as Phaser.GameObjects.Zone)
          .body as Phaser.Physics.Arcade.StaticBody;
        return { left, top, right, bottom };
      })
    );
    const body = this.localPhysicsBody.body as Phaser.Physics.Arcade.Body;
    const waypoints = findWalkAwayPath(
      this.localPhysicsBody, partner, roomId, layout, this.physics.world.bounds, obstacles, body
    );
    if (this.walkAway || waypoints.length) body.stop();
    this.walkAway = waypoints.length ? { roomId, waypoints } : null;
  }

  private followWalkAway(
    body: Phaser.Physics.Arcade.Body,
    { roomId, waypoints }: NonNullable<MainScene['walkAway']>
  ) {
    const target = waypoints[0];
    if (!this.moveToward(body, target)) return;
    waypoints.shift();
    if (waypoints.length === 0) {
      this.walkAway = null;
      if (this.callPartnerPosition && isWithinCallRange(target, this.callPartnerPosition, this.currentLayout?.rooms)) {
        this.planWalkAway(roomId);
      }
    }
  }

  private moveToward(body: Phaser.Physics.Arcade.Body, target: Position) {
    const { x, y } = this.localPhysicsBody;
    const dx = target.x - x;
    const dy = target.y - y;

    if (Math.hypot(dx, dy) <= 0.5) {
      body.reset(target.x, target.y);
      return true;
    }
    body.setVelocity(Phaser.Math.Clamp(dx * 15, -this.speed, this.speed), Phaser.Math.Clamp(dy * 15, -this.speed, this.speed));
    return false;
  }

  public playReaction(userId: string | null, emoji: string, waving = false) {
    const avatar = userId === null ? this.localAvatar : this.remotePlayers.get(userId)?.avatar;
    if (!avatar) return false;
    avatar.playReaction(emoji, waving);
    return true;
  }

  // ─── Furniture ───
  public setEditMode(enabled: boolean) {
    console.log('🎛️ scene.setEditMode →', enabled);
    this.editMode = enabled;
    if (!enabled) {
      this.finishFurnitureDrag();
      this.clearFurniturePlacementPreview();
      this.clearSelection();
    }
  }

  public setFurniture(items: FurnitureInstance[]) {
    const currentIds = new Set(items.map((f) => f.id));
    for (const [id, sprite] of this.furnitureSprites.entries()) {
      if (!currentIds.has(id)) {
        if (this.draggingFurniture?.id === id) this.draggingFurniture = null;
        if (this.selectedFurnitureId === id) this.clearSelection();
        sprite.destroy();
        this.furnitureSprites.delete(id);
      }
    }
    for (const item of items) {
      let sprite = this.furnitureSprites.get(item.id);
      if (!sprite || !sprite.active) {
        if (sprite) sprite.destroy();
        sprite = this.createFurnitureSprite(item);
        this.furnitureSprites.set(item.id, sprite);
      } else {
        this.updateFurnitureSprite(sprite, item);
      }
    }
    this.updateFurnitureDepths();
    this.rebuildFurnitureCollision();
    this.applyWorldObjectDepths();
  }

  private createFurnitureSprite(item: FurnitureInstance): Phaser.GameObjects.Container {
    const container = this.add.container();
    container.setData('furnitureId', item.id);
    container.once(Phaser.GameObjects.Events.DESTROY, () => this.removeSeatArmrest(container));
    this.applyFurnitureVisual(container, item);
    this.positionFurnitureSprite(container, item);
    return container;
  }

  private removeSeatArmrest(container: Phaser.GameObjects.Container) {
    this.seatArmrests.get(container)?.destroy();
    this.seatArmrests.delete(container);
  }

  private getFurnitureDirection(rotation: number) {
    const step = ((Math.round(rotation / 90) % 4) + 4) % 4;
    return FURNITURE_DIRECTIONS[step];
  }

  private getFurnitureVisual(typeId: string, rotation: number) {
    const type = getFurnitureType(typeId);
    const direction = this.getFurnitureDirection(rotation);
    const dirKey = `furniture-${typeId}-${direction}`;
    const textureKey = type?.expansionArt ? FURNITURE_EXPANSION_KEY : dirKey;
    const frameName = type?.expansionArt ? dirKey : undefined;
    const scale = FURNITURE_SCALE_OVERRIDES[typeId] ?? 1;
    const texture = type && this.textures.exists(textureKey) ? this.textures.get(textureKey) : undefined;
    const frame = texture && (!frameName || texture.has(frameName)) ? texture.get(frameName) : undefined;
    const sideways = direction === 'east' || direction === 'west';
    const baseWidth = type?.width ?? 32;
    const baseHeight = type?.height ?? 32;
    const w = Math.round((frame?.width ?? (sideways ? baseHeight : baseWidth)) * scale);
    const h = Math.round((frame?.height ?? (sideways ? baseWidth : baseHeight)) * scale);
    const footprint = frame ? type?.footprints?.[direction] : undefined;
    const shadowBases = footprint?.map(({ x, y, w, h }) => ({
      x: x * scale, y: (y + h / 2) * scale, w: w * scale,
    })) ?? [];
    if (!shadowBases.length) {
      const contacts = frame && texture ? getFurnitureContacts(texture, frameName) : undefined;
      if (contacts?.length) {
        const left = Math.min(...contacts.map(({ x, w }) => x - w / 2));
        const right = Math.max(...contacts.map(({ x, w }) => x + w / 2));
        shadowBases.push({
          x: (left + right) * scale / 2,
          y: Math.max(...contacts.map(({ y }) => y)) * scale,
          w: Math.max((right - left) * scale, w * 0.4),
        });
      } else {
        shadowBases.push({ x: 0, y: h / 2, w: w * 0.8 });
      }
    }
    const floorOffsetY = Math.max(...shadowBases.map(({ y }) => y));
    const floorDepth = sideways ? type?.floorDepth?.side : type?.floorDepth?.front;
    const rearFloorOffsetY = footprint?.length
      ? Math.min(...footprint.map(({ y, h }) => (y - h / 2) * scale))
      : floorOffsetY - (floorDepth ?? 0) * scale;
    return {
      w,
      h,
      type,
      direction,
      texture: frame ? texture : undefined,
      frameName,
      footprint,
      scale,
      shadowBases,
      floorOffsetY,
      rearFloorOffsetY,
    };
  }

  public getFurniturePlacement(typeId: string, x: number, y: number): Position {
    const layout = this.currentLayout;
    if (!layout) return { x, y };
    const { w, h, type, rearFloorOffsetY } = this.getFurnitureVisual(typeId, 0);
    return findFreeSpot(layout, x, y, w, h, type?.mat ? null : rearFloorOffsetY);
  }

  public getFurnitureDropPosition(typeId: string, screen: Position): Position | null {
    const layout = this.currentLayout;
    const canvas = this.game.canvas;
    if (!layout || !this.editMode || document.elementFromPoint(screen.x, screen.y) !== canvas) return null;

    // Preserve the previewed spot when the pointer stays still and the camera moves.
    const preview = this.furniturePlacementPreview;
    const previous = preview?.getData('screen') as Position | undefined;
    if (preview?.visible && preview.getData('type') === typeId && previous?.x === screen.x && previous.y === screen.y) {
      return { x: preview.x, y: preview.y };
    }

    const bounds = canvas.getBoundingClientRect();
    const point = this.cameras.main.getWorldPoint(
      (screen.x - bounds.left) * this.scale.gameSize.width / bounds.width,
      (screen.y - bounds.top) * this.scale.gameSize.height / bounds.height,
    );
    if (point.x < layout.left || point.x > layout.left + layout.width || point.y < 0 || point.y > layout.height) {
      return null;
    }
    return this.getFurniturePlacement(typeId, point.x, point.y);
  }

  public showFurniturePlacementPreview(typeId: string, screen: Position) {
    const spot = this.getFurnitureDropPosition(typeId, screen);
    if (!spot) {
      this.furniturePlacementPreview?.setVisible(false);
      return;
    }

    const preview = this.furniturePlacementPreview ??= this.add.container()
      .setName('furniture-placement-preview').setAlpha(0.65).setDepth(LIGHT_GLOW_DEPTH + 2);
    if (preview.getData('type') !== typeId) {
      this.applyFurnitureVisual(preview, { type: typeId, rotation: 0, props: {} });
    }
    preview.setData('screen', screen).setPosition(spot.x, spot.y).setVisible(true);
  }

  public clearFurniturePlacementPreview() {
    this.furniturePlacementPreview?.destroy();
    this.furniturePlacementPreview = null;
  }

  private updateFurnitureDrag(pointer: Phaser.Input.Pointer) {
    const drag = this.draggingFurniture;
    if (!drag || !this.currentLayout) return;
    const sprite = this.furnitureSprites.get(drag.id);
    if (!sprite) return;
    const x = pointer.worldX - drag.offsetX;
    const y = pointer.worldY - drag.offsetY;
    if (!drag.moved && Math.hypot(x - drag.origin.x, y - drag.origin.y) * this.cameras.main.zoom < 3) return;
    const w = sprite.getData('width') as number;
    const h = sprite.getData('height') as number;
    const rearFloorOffsetY = sprite.getData('floorMat') ? null : sprite.getData('rearFloorOffsetY') as number;
    const spot = findFreeSpot(this.currentLayout, x, y, w, h, rearFloorOffsetY);
    if (spot.x === sprite.x && spot.y === sprite.y) return;
    drag.moved = true;
    this.positionFurnitureSprite(sprite, spot);
    this.updateFurnitureDepths();
  }

  private finishFurnitureDrag(pointer?: Phaser.Input.Pointer) {
    const drag = this.draggingFurniture;
    if (!drag) return;
    this.draggingFurniture = null;
    const sprite = this.furnitureSprites.get(drag.id);
    if (!sprite) return;
    if (drag.moved) {
      let topLayer = 0;
      for (const piece of this.furnitureSprites.values()) {
        topLayer = Math.max(topLayer, piece.getData('layer') as number);
      }
      const layer = topLayer + 1;
      sprite.setData('layer', layer);
      this.updateFurnitureDepths();
      this.rebuildFurnitureCollision();
      this.callbacksRef.onFurnitureMove?.(drag.id, sprite.x, sprite.y, layer);
    } else if (pointer && drag.selectBehindOnClick) {
      const behind = this.findFurnitureAt(pointer.worldX, pointer.worldY, drag.id);
      if (behind) this.selectFurniture(behind.getData('furnitureId') as string);
    }
  }

  private positionFurnitureSprite(sprite: Phaser.GameObjects.Container, { x, y }: Position) {
    const width = sprite.getData('width') as number;
    // Keep old furniture available at the nearest side of the smaller house.
    const visibleX = this.currentLayout ? clampFurnitureX(this.currentLayout, x, width) : x;
    // A new orientation can change the floor contact or height at a saved position.
    const visibleY = sprite.getData('floorMat') ? y : Math.max(y, furnitureBackWallLimit(
      sprite.getData('height') as number,
      sprite.getData('rearFloorOffsetY') as number,
    ));
    sprite.setPosition(visibleX, visibleY);
  }

  private furnitureFloorDepth(sprite: Phaser.GameObjects.Container): number {
    return sprite.y + (sprite.getData('floorOffsetY') as number);
  }

  private compareFurnitureLayers(
    a: Phaser.GameObjects.Container,
    b: Phaser.GameObjects.Container,
    selected?: Phaser.GameObjects.Container,
  ): number {
    const surface = Number(!!b.getData('floorMat')) - Number(!!a.getData('floorMat'));
    const selection = Number(a === selected) - Number(b === selected);
    const layer = (a.getData('layer') as number) - (b.getData('layer') as number);
    return surface || selection || layer || this.furnitureFloorDepth(a) - this.furnitureFloorDepth(b) ||
      (a.getData('furnitureId') as string).localeCompare(b.getData('furnitureId') as string);
  }

  private updateFurnitureDepths() {
    const pieces = [...this.furnitureSprites.values()];
    const selected = this.selectedFurnitureId ? this.furnitureSprites.get(this.selectedFurnitureId) : undefined;
    pieces.sort((a, b) => this.compareFurnitureLayers(a, b, selected));

    // Apply saved stacking where pieces overlap, using floor depth everywhere else.
    for (const [index, piece] of pieces.entries()) {
      let depth = piece.getData('floorMat') ? FLOOR_MAT_DEPTH : this.furnitureFloorDepth(piece);
      const halfWidth = (piece.getData('width') as number) / 2;
      const halfHeight = (piece.getData('height') as number) / 2;
      for (let i = 0; i < index; i++) {
        const behind = pieces[i];
        if (behind.depth < depth ||
          Math.abs(piece.x - behind.x) >= halfWidth + (behind.getData('width') as number) / 2 ||
          Math.abs(piece.y - behind.y) >= halfHeight + (behind.getData('height') as number) / 2) continue;
        depth = behind.depth + 0.001;
      }
      if (piece.depth !== depth) piece.setDepth(depth);
    }
    this.roomDoors.forEach((door) => door.draw());
  }

  private applyFurnitureVisual(
    container: Phaser.GameObjects.Container,
    item: Pick<FurnitureInstance, 'type' | 'rotation' | 'props'> & { id?: string },
  ) {
    const { w, h, type, direction, texture, frameName, footprint, scale, shadowBases, floorOffsetY, rearFloorOffsetY } =
      this.getFurnitureVisual(item.type, item.rotation);

    container.setData('type', item.type);
    container.setData('width', w);
    container.setData('height', h);
    container.setData('footprint', footprint ?? null);
    container.setData('floorMat', !!type?.mat);
    container.setData('rest', type?.rest ?? null);
    container.setData('occludesAvatar', !!type?.occludesAvatar);
    container.setData('direction', direction);
    container.setData('northSeatArt', direction === 'north' && type?.rest?.north?.openings && texture
      ? texture.key : null);
    container.setData('walkThrough', !!(type?.mat || type?.tabletop || type?.rest));
    const layer = item.props?.layer;
    container.setData('layer', typeof layer === 'number' && Number.isSafeInteger(layer) && layer > 0 ? layer : 0);
    this.removeSeatArmrest(container);
    container.removeAll(true);

    // Furniture layers follow the frontmost contact with the floor.
    container.setData('floorOffsetY', floorOffsetY);
    container.setData('rearFloorOffsetY', rearFloorOffsetY);
    if (!type?.mat) {
      const shadow = this.add.graphics().setName('furniture-contact-shadow');
      for (const { x, y, w } of shadowBases) {
        const height = Phaser.Math.Clamp(w * 0.16 + 5, 8, 16);
        shadow.fillStyle(0x36271e, 0.18).fillEllipse(x, y - 1, w + 6, height);
        shadow.fillStyle(0x36271e, 0.45).fillEllipse(x, y - 1, w + 2, height - 2);
      }
      container.add(shadow);
    }

    if (texture) {
      if (texture.source[0].scaleMode !== Phaser.Textures.FilterMode.NEAREST) {
        texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
      const sprite = this.add.sprite(0, 0, texture.key, frameName).setName('furniture-art');
      sprite.setOrigin(0.5);
      sprite.setScale(scale); // EXACT PNG size
      container.add(sprite);
      container.setRotation(0);

      const armrestY = type?.rest?.sideArmrestY;
      if (item.id && armrestY !== undefined && (direction === 'east' || direction === 'west')) {
        // Keep the complete sofa as its base. Repaint only the near arm in front of a seated avatar.
        const armrest = this.add.sprite(0, 0, texture.key, frameName)
          .setName('seat-armrest')
          .setScale(scale)
          .setCrop(0, armrestY, sprite.width, sprite.height - armrestY)
          .setVisible(false);
        this.seatArmrests.set(container, armrest);
      }
    } else if (type) {
      const emoji = this.add
        .text(0, 0, type.emoji, { fontSize: `${Math.min(w, h)}px`, align: 'center' })
        .setOrigin(0.5).setName('furniture-art');
      container.add(emoji);
      container.setRotation((item.rotation * Math.PI) / 180);
    } else {
      container.add(this.add.text(0, 0, '?', { fontSize: '32px' }).setOrigin(0.5).setName('furniture-art'));
    }
    if (this.selectedFurnitureId === item.id) this.addFurnitureSelectionOutline(container);
  }

  private updateFurnitureSprite(sprite: Phaser.GameObjects.Container, item: FurnitureInstance) {
    if (this.draggingFurniture?.id === item.id) return;
    this.applyFurnitureVisual(sprite, item);
    this.positionFurnitureSprite(sprite, item);
  }

  public selectFurniture(id: string) {
    if (!this.editMode || this.selectedFurnitureId === id) return;
    this.selectionIndicator?.destroy();
    this.selectedFurnitureId = id;
    const sprite = this.furnitureSprites.get(id);
    if (sprite) this.addFurnitureSelectionOutline(sprite);
    this.updateFurnitureDepths();
  }

  private addFurnitureSelectionOutline(sprite: Phaser.GameObjects.Container) {
    const w = sprite.getData('width') as number;
    const h = sprite.getData('height') as number;
    const outline = this.add.rectangle(0, 0, w + 8, h + 8).setStrokeStyle(2, 0x31546a);
    sprite.add(outline);
    this.selectionIndicator = outline;
  }

  private clearSelection() {
    if (!this.selectedFurnitureId) return;
    this.selectedFurnitureId = null;
    if (this.selectionIndicator) {
      this.selectionIndicator.destroy();
      this.selectionIndicator = null;
    }
    this.updateFurnitureDepths();
  }

  private findFurnitureAt(x: number, y: number, behindId?: string) {
    const hits: Phaser.GameObjects.Container[] = [];
    for (const sprite of this.furnitureSprites.values()) {
      const dx = x - sprite.x;
      const dy = y - sprite.y;
      const image = sprite.getByName('furniture-art');
      if (image instanceof Phaser.GameObjects.Sprite) {
        const pixelX = Math.floor(dx / image.scaleX + image.displayOriginX);
        const pixelY = Math.floor(dy / image.scaleY + image.displayOriginY);
        const alpha = this.textures.getPixelAlpha(pixelX, pixelY, image.texture.key, image.frame.name);
        if ((alpha ?? 0) <= 10) continue;
      } else {
        const w = sprite.getData('width') as number;
        const h = sprite.getData('height') as number;
        if (Math.abs(dx) > w / 2 || Math.abs(dy) > h / 2) continue;
      }
      hits.push(sprite);
    }
    if (hits.length < 2) return hits[0];
    if (!behindId) return hits.sort((a, b) => b.depth - a.depth)[0];

    // Cycle through the saved order so a fully covered piece is still selectable.
    hits.sort((a, b) => this.compareFurnitureLayers(b, a));
    const current = hits.findIndex((sprite) => sprite.getData('furnitureId') === behindId);
    return hits[(current + 1) % hits.length];
  }

  public getSelectedFurnitureId(): string | null {
    return this.selectedFurnitureId;
  }

  public getSelectedFurnitureScreenBounds() {
    if (!this.editMode || !this.selectionIndicator) return null;
    const { left, top, right, bottom } = this.selectionIndicator.getBounds();
    const camera = this.cameras.main;
    const start = camera.matrixCombined.transformPoint(left, top);
    const end = camera.matrixCombined.transformPoint(right, bottom);
    const canvas = this.game.canvas.getBoundingClientRect();
    const scaleX = canvas.width / this.scale.gameSize.width;
    const scaleY = canvas.height / this.scale.gameSize.height;
    const bounds = {
      left: canvas.left + start.x * scaleX,
      top: canvas.top + start.y * scaleY,
      right: canvas.left + end.x * scaleX,
      bottom: canvas.top + end.y * scaleY,
    };
    return bounds.right <= 0 || bounds.left >= window.innerWidth ||
      bounds.bottom <= 0 || bounds.top >= window.innerHeight ? null : bounds;
  }

  public clearFurnitureSelection() {
    this.clearSelection();
  }

  public setPartnerSpeaking(speaking: boolean) {
    this.partnerSpeaking = speaking;
    if (!speaking && this.speakingIndicator) {
      this.speakingIndicator.destroy();
      this.speakingIndicator = null;
    }
  }

  private *furnitureOverlapping(left: number, top: number, right: number, bottom: number) {
    for (const sprite of this.furnitureSprites.values()) {
      const halfWidth = (sprite.getData('width') as number) / 2;
      const halfHeight = (sprite.getData('height') as number) / 2;
      if (left < sprite.x + halfWidth && right > sprite.x - halfWidth &&
          top < sprite.y + halfHeight && bottom > sprite.y - halfHeight) yield sprite;
    }
  }

  private readonly furnitureDepthInBounds = (left: number, top: number, right: number, bottom: number): number => {
    let depth = -Infinity;
    for (const sprite of this.furnitureOverlapping(left, top, right, bottom)) {
      depth = Math.max(depth, sprite.depth);
    }
    return depth;
  };

  private applyAvatarDepth(avatar: AvatarRenderer) {
    const { left, top, right, bottom } = avatar.getVisualBounds(this.avatarBounds);
    const groundY = avatar.getGroundContactY();
    const seatId = avatar.getForegroundSeatId();
    const armrestSeat = avatar.getArmrestSeat();
    if (seatId) this.occupiedNorthSeats.add(seatId);
    let depth = avatar.getContainer().y;
    let foregroundDepth = Infinity;
    let armrest: Phaser.GameObjects.Sprite | undefined;
    for (const sprite of this.furnitureOverlapping(left, top, right, bottom)) {
      depth = Math.max(depth, sprite.depth);
      const furnitureId = sprite.getData('furnitureId');
      const direction = sprite.getData('direction');
      const backrest = seatId === furnitureId && direction === 'north';
      const tableInFront = groundY !== null && sprite.getData('occludesAvatar') && this.furnitureFloorDepth(sprite) > groundY;
      if (backrest || tableInFront) {
        foregroundDepth = Math.min(foregroundDepth, sprite.depth);
      }
      if (armrestSeat && armrestSeat.id === furnitureId && armrestSeat.direction === direction &&
          this.draggingFurniture?.id !== furnitureId) {
        armrest = this.seatArmrests.get(sprite);
        armrest?.setPosition(sprite.x, sprite.y);
      }
    }
    const avatarDepth = Math.min(depth + 0.1, foregroundDepth - 0.0001);
    avatar.setDepth(avatarDepth);
    if (armrest) {
      const armrestDepth = avatarDepth + 0.00001;
      // Draw after both occupants while remaining behind any table in front of them.
      if ((!armrest.visible || armrestDepth > armrest.depth) && armrestDepth !== armrest.depth) {
        armrest.setDepth(armrestDepth);
      }
      armrest.setVisible(true);
    }
  }

  private applyWorldObjectDepths() {
    const hadOccupiedSeats = this.occupiedNorthSeats.size > 0;
    this.occupiedNorthSeats.clear();
    this.seatArmrests.forEach((armrest) => armrest.setVisible(false));
    if (this.localAvatar) {
      this.applyAvatarDepth(this.localAvatar);
    }

    this.remotePlayers.forEach((rp) => {
      this.applyAvatarDepth(rp.avatar);
    });

    if (!hadOccupiedSeats && this.occupiedNorthSeats.size === 0) return;
    for (const [id, furniture] of this.furnitureSprites) {
      const emptyArt = furniture.getData('northSeatArt') as string | null;
      if (!emptyArt) continue;
      const image = furniture.getByName('furniture-art') as Phaser.GameObjects.Sprite;
      const key = this.occupiedNorthSeats.has(id) ? occupiedSeatTexture(emptyArt) : emptyArt;
      if (image.texture.key !== key && this.textures.exists(key)) image.setTexture(key);
    }
  }

  private rebuildFurnitureCollision() {
    if (!this.furnitureCollider) {
      this.furnitureBodies = this.physics.add.staticGroup();
      this.furnitureCollider = this.physics.add.collider(this.localPhysicsBody, this.furnitureBodies);
    } else {
      this.furnitureBodies.clear(true, true);
    }

    for (const [id, sprite] of this.furnitureSprites.entries()) {
      const type = sprite.getData('type') as string;
      if (sprite.getData('walkThrough')) continue;

      const footprint = sprite.getData('footprint') as readonly WallRect[] | null;
      if (footprint) {
        const scale = FURNITURE_SCALE_OVERRIDES[type] ?? 1;
        for (const { x, y, w, h } of footprint) {
          const body = this.addStaticBox(this.furnitureBodies, sprite.x + x * scale, sprite.y + y * scale, w * scale, h * scale);
          body.setData('furnitureId', id);
        }
        continue;
      }
      const w = (sprite.getData('width') as number) ?? 32;
      const h = (sprite.getData('height') as number) ?? 32;
      // Collide with the feet strip, same idea as wall bases — walk up to the art.
      const footH = Math.min(16, Math.max(8, Math.round(h * 0.28)));
      const footY = sprite.y + h / 2 - footH / 2;
      const body = this.addStaticBox(this.furnitureBodies, sprite.x, footY, w, footH);
      body.setData('furnitureId', id);
    }

    if (this.walkAway) this.planWalkAway(this.walkAway.roomId);
  }
}

function avatarsEqual(a: AvatarConfig, b: AvatarConfig): boolean {
  return (
    a.look === b.look &&
    a.skin === b.skin &&
    a.hair === b.hair &&
    a.hairColor === b.hairColor &&
    a.clothes === b.clothes &&
    a.clothesColor === b.clothesColor &&
    a.accessory === b.accessory &&
    a.name === b.name
  );
}
