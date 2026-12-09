import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { useProfile } from '../../features/profile/hooks/useProfile';
import { useCouple } from '../../features/couple/hooks/useCouple';
import { useMultiplayer } from '../../features/multiplayer/hooks/useMultiplayer';
import { useAvatar } from '../../features/avatar/hooks/useAvatar';
import { useChat } from '../../features/chat/hooks/useChat';
import { useActions, type ActionEvent } from '../../features/interactions/hooks/useActions';
import { usePresence } from '../../features/multiplayer/hooks/usePresence';
import { useFurniture } from '../../features/furniture/hooks/useFurniture';
import { useCall } from '../../features/calling/hooks/useCall';
import { isSupabaseConfigured } from '../../lib/env';
import VersionMark from '../../ui/VersionMark';
import GameCanvas, { type GameCanvasHandle } from './GameCanvas';
import AvatarCustomizer from '../../features/avatar/components/AvatarCustomizer';
import ChatPanel from '../../features/chat/components/ChatPanel';
import EmojiPicker from '../../features/chat/components/EmojiPicker';
import ActionBar from './ActionBar';
import StudyMusic from './StudyMusic';
import TouchMovement from './TouchMovement';
import FurnitureCatalog from '../../features/furniture/components/FurnitureCatalog';
import CallPanel from '../../features/calling/components/CallPanel';
import { nativeApp } from '../../lib/nativeApp';
import type { Room } from '../../game/world/rooms';
import { WAVE_EMOJI } from '../../game/assets/reactionEmoji';
import type { PlayerPosition } from '../../features/multiplayer/hooks/useMultiplayer';
import type { FurnitureType } from '../../game/entities/furniture';
import type { Position } from '../../game/world/callRange';
import { useSpeakingIndicator } from '../../features/calling/hooks/useSpeakingIndicator';
import { useMediaSettings } from '../../features/calling/hooks/useMediaSettings';
import MediaControls from '../../features/calling/components/MediaControls';
import MiniMap from './MiniMap';
import { useDeviceTime } from '../../hooks/useDeviceTime';
import { useRoomLights } from '../../hooks/useRoomLights';
import { useTouchControls } from '../../hooks/useTouchControls';
import type { MovementDirection } from '../../game/types';
import { useOfflinePosition } from '../../hooks/useOfflinePosition';
import { allowsProximityCall, needsCallAnswer, STATUS_ART, type CallAnswer, type PlayerStatus } from '../../game/world/playerStatus';
import StatusIcon from './StatusIcon';
import StatusPicker from './StatusPicker';
import StandbyOverlay from './StandbyOverlay';
import Icon from '../../ui/Icon';
import { HomeSetupError, HomeSetupLoading } from '../couple/HomeOnboarding';
import '../../styles/hud.css';

export default function HomePage() {
  const { session, loading: authLoading, signOut } = useAuth();
  const { profile, loading: profileLoading } = useProfile(session?.user?.id ?? null);
  const { couple, loading: coupleLoading, loadError: coupleError, refetch: refetchCouple, refreshMembership } =
    useCouple(session?.user?.id ?? null);
  const { avatar, loading: avatarLoading, saveAvatar } = useAvatar(session?.user?.id ?? null);
  const { profile: partnerProfile } = useProfile(couple?.partner_id ?? null);

  const gameRef = useRef<GameCanvasHandle>(null);
  const getScene = useCallback(() => gameRef.current?.getScene() ?? null, []);
  const touchControls = useTouchControls();
  const clearPlacementPreview = useCallback(() => {
    gameRef.current?.getScene()?.clearFurniturePlacementPreview();
  }, []);
  const setTouchDirection = useCallback((direction: MovementDirection | null, running: boolean) => {
    gameRef.current?.getScene()?.setTouchDirection(direction, running);
  }, []);
  const localPositionRef = useRef<Omit<PlayerPosition, 'userId'> | null>(null);
  const { offlinePosition, setOfflinePosition } = useOfflinePosition(couple?.house_id ?? null, session?.user.id ?? null);
  const [selectedStatus, setSelectedStatus] = useState<Exclude<PlayerStatus, 'offline'>>('online');
  const [callAnswer, setCallAnswer] = useState<CallAnswer>(null);
  const [sleepNoticeDismissed, setSleepNoticeDismissed] = useState(false);
  const [canSleep, setCanSleep] = useState(false);
  const mode = offlinePosition ? 'offline' : selectedStatus;
  const offline = mode === 'offline';
  const parked = offline || mode === 'sleeping';

  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const deviceTime = useDeviceTime();
  const {
    darkRooms,
    status: roomLightsStatus,
    pending: pendingRoomLights,
    failedRoom: failedRoomLight,
    setRoomLight,
  } = useRoomLights(couple?.house_id ?? null);
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [partnerInCallRange, setPartnerInCallRange] = useState<boolean | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [callDismissed, setCallDismissed] = useState(false);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(null);
  const {
    micEnabled: micPreference,
    cameraEnabled: cameraPreference,
    setMicEnabled: setMicPreference,
    setCameraEnabled: setCameraPreference,
  } = useMediaSettings();

  const { remotePlayers, partnerOnline, sendPosition } = useMultiplayer(
    couple?.couple_id ?? null,
    session?.user?.id ?? null,
    couple?.partner_id ?? null,
    !offline,
  );

  // A newly joined partner publishes their position as soon as they enter the home.
  const mayHaveNewPartner = Boolean(couple && !couple.partner_id && remotePlayers.size);
  useEffect(() => {
    if (!mayHaveNewPartner) return;
    const controller = new AbortController();
    void refreshMembership(controller.signal);
    return () => controller.abort();
  }, [mayHaveNewPartner, refreshMembership]);

  const { messages, loading: chatLoading, unreadCount, sendMessage, markAsRead } = useChat(
    couple?.couple_id ?? null,
    session?.user?.id ?? null
  );

  const { partnerStatus, partnerAnswer, localStatus, markActive } = usePresence(
    couple?.couple_id ?? null,
    session?.user?.id ?? null,
    couple?.partner_id ?? null,
    mode,
    callAnswer,
  );

  const partnerIsOnline = partnerOnline && partnerStatus !== 'offline';

  const { furniture, loading: furnitureLoading, addFurniture, moveFurniture, rotateFurniture, deleteFurniture } =
    useFurniture(couple?.house_id ?? null);
  const furnitureRef = useRef(furniture);
  useLayoutEffect(() => {
    furnitureRef.current = furniture;
  }, [furniture]);

  const partnerId = couple?.partner_id ?? null;
  const partnerPosition = partnerId ? remotePlayers.get(partnerId) : null;
  const near = !offline && sceneReady && partnerIsOnline && Boolean(partnerPosition) && partnerInCallRange === true;
  const callNear = near && !callDismissed &&
    allowsProximityCall(localStatus, callAnswer) && allowsProximityCall(partnerStatus, partnerAnswer);

  const [previousNear, setPreviousNear] = useState(near);
  if (previousNear !== near) {
    setPreviousNear(near);
    if (!near) {
      setCallDismissed(false);
      setCallAnswer(null);
      setSleepNoticeDismissed(false);
    }
  }

  const dismissCall = useCallback(() => setCallDismissed(true), []);
  const dismissRemoteCall = useCallback(() => { if (near) dismissCall(); }, [near, dismissCall]);
  const {
    supported: webrtcSupported,
    callState,
    localStream,
    remoteStream,
    remoteVoiceStream,
    nativeMedia,
    localScreenStream,
    remoteScreenStream,
    screenShareSupported,
    screenSharePending,
    screenShareError,
    startShare,
    stopShare,
    micEnabled,
    cameraEnabled,
    error: callError,
    deviceNotice,
    retryCall,
    toggleMic,
    toggleCamera,
    endCall,
  } = useCall({
    coupleId: couple?.couple_id ?? null,
    userId: session?.user?.id ?? null,
    partnerId: couple?.partner_id ?? null,
    accessToken: session?.access_token,
    near: callNear,
    outOfRange: partnerInCallRange === false,
    preferredMicEnabled: micPreference,
    preferredCameraEnabled: cameraPreference,
    onMicPreferenceChange: setMicPreference,
    onCameraPreferenceChange: setCameraPreference,
    onRemoteEnd: dismissRemoteCall,
  });

  const webPartnerSpeaking = useSpeakingIndicator(remoteVoiceStream ?? remoteStream, callState === 'connected');
  const webLocalSpeaking = useSpeakingIndicator(localStream, Boolean(localStream) && micEnabled);
  const partnerSpeaking = nativeMedia?.partnerSpeaking ?? webPartnerSpeaking;
  const localSpeaking = nativeMedia?.localSpeaking ?? webLocalSpeaking;

  async function handleToggleMic() {
    if (localStream) {
      await toggleMic();
      return;
    }

    const next = !micPreference;
    setMicPreference(next);

    // If turning mic on outside a call, request permission early.
    if (next && !nativeApp() && navigator.mediaDevices?.getUserMedia) {
      try {
        const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        tempStream.getTracks().forEach((track) => track.stop());
      } catch {
        setMicPreference(false);
      }
    }
  }

  async function handleToggleCamera() {
    if (localStream) {
      await toggleCamera();
      return;
    }

    const next = !cameraPreference;
    setCameraPreference(next);

    // If turning camera on outside a call, request permission early.
    if (next && navigator.mediaDevices?.getUserMedia) {
      try {
        const tempStream = await navigator.mediaDevices.getUserMedia({ video: true });
        tempStream.getTracks().forEach((track) => track.stop());
      } catch {
        setCameraPreference(false);
      }
    }
  }

  // Handle incoming reactions/waves
  const handleAction = useCallback(
    (action: ActionEvent) => {
      if (!sceneReady) return;
      const scene = gameRef.current?.getScene();
      if (!scene) return;

      const userId = action.userId === session?.user.id ? null : action.userId;
      if (action.type === 'reaction') {
        scene.playReaction(userId, action.emoji);
      } else if (action.type === 'wave') {
        scene.playReaction(userId, WAVE_EMOJI, true);
      }
    },
    [sceneReady, session?.user.id]
  );

  const { sendReaction, sendWave } = useActions(
    couple?.couple_id ?? null,
    session?.user?.id ?? null,
    handleAction
  );

  // Sync furniture to the scene before the next edit.
  useLayoutEffect(() => {
    if (!sceneReady) return;
    const scene = gameRef.current?.getScene();
    scene?.setFurniture(furniture);
  }, [furniture, sceneReady]);

  // Sync edit mode to scene
  useEffect(() => {
    if (!sceneReady) return;
    const scene = gameRef.current?.getScene();
    scene?.setEditMode(editMode);
  }, [editMode, sceneReady]);

  // Poll for selected furniture
  useEffect(() => {
    if (!sceneReady || !editMode) return;

    const interval = setInterval(() => {
      const scene = gameRef.current?.getScene();
      if (scene) {
        setSelectedFurnitureId(scene.getSelectedFurnitureId());
      }
    }, 100);

    return () => clearInterval(interval);
  }, [sceneReady, editMode]);

  // Mark activity on user interactions
  useEffect(() => {
    const handleActivity = () => { if (!parked) markActive(); };

    window.addEventListener('keydown', handleActivity);
    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('touchstart', handleActivity);
    window.addEventListener('click', handleActivity);

    return () => {
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('click', handleActivity);
    };
  }, [markActive, parked]);

  const lastCallPosition = useRef<typeof partnerPosition>(null);
  useLayoutEffect(() => {
    if (!sceneReady) return;
    if (partnerIsOnline && partnerPosition) lastCallPosition.current = partnerPosition;
    else if (callState === 'idle' || callState === 'error' || lastCallPosition.current?.userId !== partnerId) {
      lastCallPosition.current = null;
    }
    // A locked partner's last position still determines whether we walk out of range.
    gameRef.current?.getScene()?.setCallPartnerPosition(lastCallPosition.current);
  }, [partnerPosition, partnerId, partnerIsOnline, callState, sceneReady]);

  useEffect(() => {
    const scene = gameRef.current?.getScene();
    if (!sceneReady || !scene) return;
    if (!offline && partnerIsOnline && partnerPosition) {
      scene.setRemotePlayer(partnerPosition.userId, partnerPosition, partnerStatus);
    } else {
      scene.clearRemotePlayers();
    }
  }, [offline, partnerIsOnline, partnerPosition, partnerStatus, sceneReady]);

  useEffect(() => {
    const position = localPositionRef.current;
    if (sceneReady && !offline && position) sendPosition(position);
  }, [offline, sceneReady, sendPosition]);

  useEffect(() => {
    if (!sceneReady) return;
    const scene = gameRef.current?.getScene();
    scene?.updateLocalAvatar(avatar);
  }, [avatar, sceneReady]);

    useEffect(() => {
    if (!sceneReady) return;
    const scene = gameRef.current?.getScene();
    scene?.setPartnerSpeaking(partnerSpeaking);
  }, [partnerSpeaking, sceneReady]);

  if (!isSupabaseConfigured()) {
    return (
      <main className="page">
        <section className="card">
          <h2>Supabase not configured</h2>
          <p className="muted">Add Supabase environment variables.</p>
          <footer><VersionMark /></footer>
        </section>
      </main>
    );
  }

  if (authLoading || profileLoading || coupleLoading || avatarLoading || furnitureLoading) {
    return <HomeSetupLoading message="Preparing your home…" />;
  }

  if (session && coupleError) {
    return <HomeSetupError message={coupleError} onRetry={() => void refetchCouple()} />;
  }

  if (!session || !couple) {
    return <Navigate to={!session ? '/login' : '/couple/setup'} replace />;
  }

  const sceneConfig = {
    avatar,
    playerStatus: localStatus,
    spawnPosition: offlinePosition,
    timeOfDay: deviceTime.phase,
    darkRooms,
    furniture,
    onPositionUpdate: (pos: Omit<PlayerPosition, 'userId'>) => {
      const previous = localPositionRef.current;
      localPositionRef.current = { ...pos, avatar };
      const moved = previous && (previous.x !== pos.x || previous.y !== pos.y);
      if (!offline) sendPosition({ ...pos, avatar });
      if (moved && !parked) {
        setCanSleep(gameRef.current?.getScene()?.canSleepHere() ?? false);
        markActive();
        if (needsCallAnswer(mode)) {
          setCallAnswer(null);
          setSelectedStatus('online');
        }
      }
    },
    onCallRangeChange: setPartnerInCallRange,
    onRoomChange: (room: Room | null) => {
      setCurrentRoom(room);
    },
    onReady: () => {
      setSceneReady(true);
      const scene = gameRef.current?.getScene();
      if (scene) {
        scene.setFurniture(furnitureRef.current);
        setCanSleep(scene.canSleepHere());
      }
    },
    onFurnitureMove: (id: string, x: number, y: number, layer: number) => {
      const item = furnitureRef.current.find((piece) => piece.id === id);
      if (item) void moveFurniture(item, x, y, layer);
    },
  };

  async function handleSaveAvatar(config: typeof avatar) {
    const ok = await saveAvatar(config);
    const position = localPositionRef.current;
    if (ok && position) {
      localPositionRef.current = { ...position, avatar: config };
      sendPosition(localPositionRef.current);
    }
    return ok;
  }

  function handleToggleFurnitureEdit() {
    const enabled = !editMode;
    setEditMode(enabled);
    setCatalogOpen(enabled);
    if (!enabled) setSelectedFurnitureId(null);
  }

  async function handleFurnitureSelect(type: FurnitureType, screen?: Position) {
    const scene = gameRef.current?.getScene();
    if (!scene) return false;

    const pos = localPositionRef.current;
    const spot = screen
      ? scene.getFurnitureDropPosition(type.id, screen)
      : scene.getFurniturePlacement(type.id, pos ? pos.x + 50 : 400, pos ? pos.y : 300);
    return spot ? Boolean(await addFurniture(type.id, spot.x, spot.y)) : false;
  }

  async function handleRotateSelected() {
    const id = gameRef.current?.getScene()?.getSelectedFurnitureId();
    const item = furnitureRef.current.find((f) => f.id === id);
    if (!item) return;

    await rotateFurniture(item.id, (item.rotation + 90) % 360);
  }

  function handleDeleteSelected() {
    if (!selectedFurnitureId) return;

    deleteFurniture(selectedFurnitureId);
    setSelectedFurnitureId(null);

    const scene = gameRef.current?.getScene();
    scene?.clearFurnitureSelection();
  }

  function handleEndCall() {
    if (near) dismissCall();
    endCall();
    gameRef.current?.getScene()?.walkAwayFromPartner();
  }

  function handleStatusSelection(status: PlayerStatus) {
    const scene = gameRef.current?.getScene();
    if (!scene || status === mode) return;
    if (status === 'sleeping' && !scene.canSleepHere()) {
      setCanSleep(false);
      return;
    }
    if (status === 'offline') {
      const position = scene.getMinimapSnapshot()?.you;
      if (!position) return;
      setOfflinePosition(position);
    } else {
      setOfflinePosition(null);
      setSelectedStatus(status);
    }

    if (status === 'offline' || status === 'sleeping') {
      endCall();
      setChatOpen(false);
      setEmojiOpen(false);
      setCatalogOpen(false);
      setEditMode(false);
      setShowCustomizer(false);
    }

    scene.setPlayerStatus(status);
    markActive();
    setCallAnswer(null);
    setSleepNoticeDismissed(false);
  }

  const displayPartnerStatus = partnerIsOnline ? partnerStatus : 'offline';

  const partnerName =
    partnerProfile?.display_name ??
    remotePlayers.get(couple.partner_id ?? '')?.avatar?.name ??
    'Partner';

  const showCall = callState !== 'idle' || (callNear && !webrtcSupported);
  const pendingCall = near && !callNear && !showCall && !callDismissed && callAnswer !== 'declined';
  const askToCall = pendingCall && needsCallAnswer(mode) && !callAnswer &&
    partnerStatus !== 'sleeping' && partnerAnswer !== 'declined';
  const sleepCaller = mode === 'sleeping' && pendingCall && !sleepNoticeDismissed &&
    allowsProximityCall(partnerStatus, partnerAnswer) ? partnerName : undefined;
  const sidebarToggleLabel = sidebarCollapsed ? 'Expand home controls' : 'Collapse home controls';
  const roomWithLights = currentRoom?.lightingAreas?.length ? currentRoom : null;
  const roomLightOn = roomWithLights ? !darkRooms.has(roomWithLights.id) : false;
  const roomLightSaving = roomWithLights ? pendingRoomLights.has(roomWithLights.id) : false;
  let roomLightLabel = roomLightOn ? 'On' : 'Off';
  let roomLightError: string | undefined;
  if (roomLightsStatus === 'loading') roomLightLabel = 'Syncing';
  if (roomLightsStatus === 'unavailable') {
    roomLightError = 'Couldn’t load shared lights. Refresh to try again.';
  } else if (roomWithLights && failedRoomLight === roomWithLights.id) {
    roomLightError = 'Couldn’t save this light. Select to toggle again.';
  }

  return (
    <div className={`hud-home${touchControls ? ' hud-home--tablet' : ''}`} inert={parked}>
      <GameCanvas ref={gameRef} sceneConfig={sceneConfig} />

      <aside className={`hud-sidebar${sidebarCollapsed ? ' is-collapsed' : ''}`} aria-label="Home controls">
        <button
          className="hud-btn hud-sidebar__toggle"
          type="button"
          title={sidebarToggleLabel}
          aria-label={sidebarToggleLabel}
          aria-expanded={!sidebarCollapsed}
          aria-controls="home-sidebar-identity home-sidebar-actions"
          onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
        >
          <Icon name="arrowLeft" size={17} />
        </button>
        <div className="hud-sidebar__panel hud-card">
          <header className="hud-couple">
            <img className="hud-couple__logo" src="/assets/logo/logo.png" alt="" width={36} height={36} />
            <div className="hud-couple__meta" id="home-sidebar-identity" inert={sidebarCollapsed}>
              <p className="hud-couple__name">{couple.couple_name}</p>
              <p className="hud-couple__you">{profile?.display_name}</p>
              <p className="hud-status" style={{ color: STATUS_ART[displayPartnerStatus].color }}>
                <StatusIcon status={displayPartnerStatus} size={12} />
                {couple.partner_id ? `Partner ${STATUS_ART[displayPartnerStatus].label.toLowerCase()}` : 'Partner hasn’t joined'}
              </p>
            </div>
          </header>

          <div className="hud-sidebar__content" id="home-sidebar-actions">
            <div className="hud-sidebar__actions" role="group" aria-label="Home actions">
              <button className="hud-sidebar__action" type="button" aria-label="Edit furniture" title="Furniture"
                aria-pressed={editMode} onClick={handleToggleFurnitureEdit}>
                <Icon name="sofa" size={17} />
                <span className="hud-sidebar__label">Furniture</span>
              </button>
              <button className="hud-sidebar__action" type="button" title="Chat" aria-pressed={chatOpen}
                onClick={() => setChatOpen((open) => !open)}>
                <Icon name="message" size={17} />
                <span className="hud-sidebar__label">Chat</span>
                {unreadCount > 0 && <span className="hud-badge" aria-label={`${unreadCount} unread messages`}>{unreadCount > 99 ? '99+' : unreadCount}</span>}
              </button>
              <button className="hud-sidebar__action" type="button" title="Customize" aria-haspopup="dialog" onClick={() => setShowCustomizer(true)}>
                <Icon name="sparkles" size={17} />
                <span className="hud-sidebar__label">Customize</span>
              </button>
              <StudyMusic
                callActive={callState !== 'idle' && callState !== 'error'}
                sidebarCollapsed={sidebarCollapsed}
                onExpandSidebar={() => setSidebarCollapsed(false)}
              />
              {!couple.partner_id && (
                <Link className="hud-sidebar__action" to="/couple/invite" title="Invite partner">
                  <Icon name="key" size={17} />
                  <span className="hud-sidebar__label">Invite partner</span>
                </Link>
              )}
              <button className="hud-sidebar__action" type="button" title="Log out" onClick={() => void signOut()}>
                <Icon name="logout" size={17} />
                <span className="hud-sidebar__label">Log out</span>
              </button>
            </div>

            {editMode && (
              <div className="hud-sidebar__edit">
                <div className="hud-sidebar__edit-controls" role="group" aria-label="Furniture actions">
                  <button className="hud-sidebar__action" type="button" aria-label="Add furniture" title="Add furniture"
                    aria-expanded={catalogOpen} aria-controls="furniture-picker" onClick={() => setCatalogOpen((open) => !open)}>
                    <Icon name="plus" size={16} />
                    <span className="hud-sidebar__label">Add</span>
                  </button>
                  {selectedFurnitureId && (
                    <>
                      <button className="hud-btn" type="button" title="Rotate furniture" aria-label="Rotate furniture" onClick={handleRotateSelected}>
                        <Icon name="rotate" size={17} />
                      </button>
                      <button className="hud-btn is-danger" type="button" title="Delete furniture" aria-label="Delete furniture" onClick={handleDeleteSelected}>
                        <Icon name="trash" size={17} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
          <footer className="hud-sidebar__footer">
            <VersionMark tone="hud" />
          </footer>
        </div>
      </aside>

      <div className="hud-room-stack">
        <div className="hud-room hud-card">
          <Icon name="home" size={17} />
          <div>
            <p className="hud-room__kicker">You are in</p>
            <p className="hud-room__name">{currentRoom?.name ?? 'Home'}</p>
          </div>
        </div>
        {roomWithLights && (
          <button
            className="hud-room-light hud-card"
            type="button"
            role="switch"
            aria-label={`${roomWithLights.name} lights`}
            aria-checked={roomLightOn}
            aria-busy={roomLightsStatus === 'loading' || roomLightSaving}
            aria-description={roomLightError}
            title={roomLightError}
            disabled={roomLightsStatus !== 'ready' || roomLightSaving}
            onClick={() => setRoomLight(roomWithLights.id, !roomLightOn)}
          >
            <Icon name="lamp" size={17} />
            <span aria-hidden="true">{roomLightError ? 'Error' : roomLightLabel}</span>
            <span className="hud-room-light__track" aria-hidden="true" />
          </button>
        )}
      </div>

      {touchControls && sceneReady && !parked && !chatOpen && !emojiOpen && !showCustomizer && (
        <TouchMovement onDirectionChange={setTouchDirection} />
      )}

      <ActionBar emojiOpen={emojiOpen} onWave={sendWave} onOpenEmoji={() => setEmojiOpen((open) => !open)}
        statusControl={<StatusPicker status={localStatus} canSleep={canSleep} disabled={!sceneReady}
          onOpen={() => setCanSleep(gameRef.current?.getScene()?.canSleepHere() ?? false)}
          onSelect={handleStatusSelection} />}>
        <MediaControls
          supported={webrtcSupported}
          micEnabled={localStream ? micEnabled : micPreference}
          cameraEnabled={localStream ? cameraEnabled : cameraPreference}
          onToggleMic={() => void handleToggleMic()}
          onToggleCamera={() => void handleToggleCamera()}
        />
      </ActionBar>

      {sceneReady && (
        <MiniMap getScene={getScene} clock={deviceTime} roomId={currentRoom?.id} />
      )}

      {!parked && pendingCall && (
        <section className="call-panel status-call-notice" aria-label="Nearby call">
          {askToCall ? (
            <>
              <p role="status">{partnerName} wants to call you.</p>
              <div className="status-actions">
                <button className="status-action status-action--primary" type="button"
                  onClick={() => setCallAnswer('accepted')}>Yes</button>
                <button className="status-action" type="button"
                  onClick={() => setCallAnswer('declined')}>No</button>
              </div>
            </>
          ) : (
            <p role="status">{partnerAnswer === 'declined' ? `${partnerName} declined the call.`
              : partnerStatus === 'sleeping' ? `${partnerName} is sleeping.` : `Waiting for ${partnerName}…`}</p>
          )}
        </section>
      )}

      {showCall && (
        <CallPanel
          callState={callState}
          supported={webrtcSupported}
          partnerName={partnerName}
          localName={avatar.name}
          localStream={localStream}
          remoteStream={remoteStream}
          remoteVoiceStream={remoteVoiceStream}
          localScreenStream={localScreenStream}
          remoteScreenStream={remoteScreenStream}
          screenShareSupported={screenShareSupported}
          screenSharePending={screenSharePending}
          screenShareError={screenShareError}
          onStartShare={startShare}
          onStopShare={stopShare}
          cameraEnabled={cameraEnabled}
          partnerSpeaking={partnerSpeaking}
          localSpeaking={localSpeaking}
          error={callError}
          deviceNotice={deviceNotice}
          onRetry={callNear ? retryCall : undefined}
          onEndCall={handleEndCall}
        />
      )}

      {/* Chat panel */}
      {chatOpen && (
        <ChatPanel
          messages={messages}
          loading={chatLoading}
          userId={session.user.id}
          partnerName={partnerName}
          partnerStatus={displayPartnerStatus}
          onSend={sendMessage}
          onMarkRead={markAsRead}
          onClose={() => setChatOpen(false)}
        />
      )}

      {/* Emoji picker */}
      {emojiOpen && (
        <EmojiPicker
          onSelect={sendReaction}
          onClose={() => setEmojiOpen(false)}
        />
      )}

      {/* Furniture catalog */}
      {editMode && catalogOpen && (
        <FurnitureCatalog
          onSelect={handleFurnitureSelect}
          onPreview={(type, screen) => gameRef.current?.getScene()?.showFurniturePlacementPreview(type.id, screen)}
          onPreviewEnd={clearPlacementPreview}
          onClose={() => setCatalogOpen(false)}
        />
      )}

      {parked && (
        <StandbyOverlay status={offline ? 'offline' : 'sleeping'} caller={sleepCaller} ready={sceneReady}
          onReturn={() => handleStatusSelection('online')} onStay={() => setSleepNoticeDismissed(true)} />
      )}

      {/* Avatar customizer */}
      {showCustomizer && (
        <AvatarCustomizer
          initial={avatar}
          onSave={handleSaveAvatar}
          onClose={() => setShowCustomizer(false)}
        />
      )}
    </div>
  );
}