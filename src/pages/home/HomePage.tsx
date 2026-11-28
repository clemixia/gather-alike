import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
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
import GameCanvas, { type GameCanvasHandle } from './GameCanvas';
import AvatarCustomizer from '../../features/avatar/components/AvatarCustomizer';
import ChatPanel from '../../features/chat/components/ChatPanel';
import EmojiPicker from '../../features/chat/components/EmojiPicker';
import ActionBar from './ActionBar';
import FurnitureCatalog from '../../features/furniture/components/FurnitureCatalog';
import CallPanel from '../../features/calling/components/CallPanel';
import type { Room } from '../../game/world/rooms';
import type { PlayerPosition } from '../../features/multiplayer/hooks/useMultiplayer';
import type { FurnitureType } from '../../game/entities/furniture';
import { useSpeakingIndicator } from '../../features/calling/hooks/useSpeakingIndicator';
import { useMediaSettings } from '../../features/calling/hooks/useMediaSettings';
import MediaControls from '../../features/calling/components/MediaControls';
import MiniMap from './MiniMap';
import Icon from '../../ui/Icon';
import '../../styles/hud.css';

export default function HomePage() {
  const { session, loading: authLoading, signOut } = useAuth();
  const { profile, loading: profileLoading } = useProfile(session?.user?.id ?? null);
  const { couple, loading: coupleLoading } = useCouple(session?.user?.id ?? null);
  const { avatar, loading: avatarLoading, saveAvatar } = useAvatar(session?.user?.id ?? null);
  const { profile: partnerProfile } = useProfile(couple?.partner_id ?? null);

  const gameRef = useRef<GameCanvasHandle>(null);
  const localPositionRef = useRef<{ x: number; y: number } | null>(null);

  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [partnerInCallRange, setPartnerInCallRange] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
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

  const { remotePlayers, partnerOnline, sendPosition, sendAvatarUpdate } = useMultiplayer(
    couple?.couple_id ?? null,
    session?.user?.id ?? null,
    couple?.partner_id ?? null
  );

  const { messages, unreadCount, sendMessage, markAsRead } = useChat(
    couple?.couple_id ?? null,
    session?.user?.id ?? null
  );

  const { partnerStatus, markActive } = usePresence(
    couple?.couple_id ?? null,
    session?.user?.id ?? null,
    couple?.partner_id ?? null
  );

  const partnerIsOnline = partnerOnline || partnerStatus !== 'offline';

  const { furniture, loading: furnitureLoading, addFurniture, moveFurniture, rotateFurniture, deleteFurniture } =
    useFurniture(couple?.house_id ?? null);
  const furnitureRef = useRef(furniture);
  useLayoutEffect(() => {
    furnitureRef.current = furniture;
  }, [furniture]);

  const partnerId = couple?.partner_id ?? null;
  const partnerPosition = partnerId ? remotePlayers.get(partnerId) : null;
  const near = sceneReady && partnerIsOnline && Boolean(partnerPosition) && partnerInCallRange;

  const [previousNear, setPreviousNear] = useState(near);
  if (previousNear !== near) {
    setPreviousNear(near);
    if (!near) setCallDismissed(false);
  }

  const dismissCall = useCallback(() => setCallDismissed(true), []);
  const {
    supported: webrtcSupported,
    callState,
    localStream,
    remoteStream,
    micEnabled,
    cameraEnabled,
    error: callError,
    toggleMic,
    toggleCamera,
    endCall,
  } = useCall({
    coupleId: couple?.couple_id ?? null,
    userId: session?.user?.id ?? null,
    partnerId: couple?.partner_id ?? null,
    near,
    preferredMicEnabled: micPreference,
    preferredCameraEnabled: cameraPreference,
    onMicPreferenceChange: setMicPreference,
    onCameraPreferenceChange: setCameraPreference,
    onRemoteEnd: dismissCall,
  });

  const partnerSpeaking = useSpeakingIndicator(remoteStream, callState === 'connected');
  const localSpeaking = useSpeakingIndicator(localStream, Boolean(localStream) && micEnabled);

    async function handleToggleMic() {
    if (localStream) {
      toggleMic();
      return;
    }

    const next = !micPreference;
    setMicPreference(next);

    // If turning mic on outside a call, request permission early.
    if (next && webrtcSupported) {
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
    if (next && webrtcSupported) {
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

      if (action.type === 'reaction') {
        scene.showFloatingEmoji(action.userId, action.emoji);
      } else if (action.type === 'wave') {
        scene.showWave(action.userId);
      }
    },
    [sceneReady]
  );

  const { sendReaction, sendWave } = useActions(
    couple?.couple_id ?? null,
    session?.user?.id ?? null,
    handleAction
  );

  // Keep placement checks in sync with the furniture state before the next edit.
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
    const handleActivity = () => markActive();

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
  }, [markActive]);

  useLayoutEffect(() => {
    if (!sceneReady) return;
    gameRef.current?.getScene()?.setCallPartnerPosition(partnerIsOnline ? partnerPosition ?? null : null);
  }, [partnerPosition, partnerIsOnline, sceneReady]);

  // Sync remote players to scene
  useEffect(() => {
    if (!sceneReady) return;
    const scene = gameRef.current?.getScene();
    if (!scene) return;

    remotePlayers.forEach((pos, userId) => {
      scene.setRemotePlayer(userId, pos);
    });
  }, [remotePlayers, sceneReady]);

  useEffect(() => {
    if (!sceneReady) return;

    if (!partnerOnline) {
      const scene = gameRef.current?.getScene();
      scene?.clearRemotePlayers();
    }
  }, [partnerOnline, sceneReady]);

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
        </section>
      </main>
    );
  }

  if (authLoading || profileLoading || coupleLoading || avatarLoading || furnitureLoading) {
    return (
      <main className="page">
        <section className="card">
          <p className="muted">Preparing your home… 💕</p>
        </section>
      </main>
    );
  }

  if (!session || !couple) {
    return <Navigate to={!session ? '/login' : '/couple/setup'} replace />;
  }

  const sceneConfig = {
    avatar,
    furniture,
    onPositionUpdate: (pos: Omit<PlayerPosition, 'userId'>) => {
      localPositionRef.current = {
        x: pos.x,
        y: pos.y,
      };

      sendPosition({ ...pos, avatar });
      markActive();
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
      }
    },
    onFurnitureMove: (id: string, x: number, y: number) => {
      moveFurniture(id, x, y);
    },
  };

  async function handleSaveAvatar(config: typeof avatar) {
    const ok = await saveAvatar(config);
    if (ok) sendAvatarUpdate(config);
    return ok;
  }

  async function handleFurnitureSelect(type: FurnitureType) {
    const scene = gameRef.current?.getScene();
    if (!scene) return;

    await scene.saveFurnitureEdit(async () => {
      const pos = localPositionRef.current;
      const spot = scene.getFurniturePlacement(type.id, pos ? pos.x + 50 : 400, pos ? pos.y : 300);
      if (!spot) {
        alert('There is no clear space for this piece of furniture.');
        return;
      }

      const result = await addFurniture(type.id, spot.x, spot.y);
      if (!result) alert('Failed to add furniture.');
    });
  }

  async function handleRotateSelected() {
    const scene = gameRef.current?.getScene();
    if (!scene) return;

    await scene.saveFurnitureEdit(async () => {
      const id = scene.getSelectedFurnitureId();
      const item = furnitureRef.current.find((f) => f.id === id);
      if (!item) return;

      const rotation = (item.rotation + 90) % 360;
      if (!scene.canRotateFurniture(item, rotation)) {
        alert('Move this piece away from nearby furniture before rotating it.');
        return;
      }
      await rotateFurniture(item.id, rotation);
    });
  }

  function handleDeleteSelected() {
    if (!selectedFurnitureId) return;

    deleteFurniture(selectedFurnitureId);
    setSelectedFurnitureId(null);

    const scene = gameRef.current?.getScene();
    scene?.clearFurnitureSelection();
  }

  function handleEndCall() {
    dismissCall();
    endCall();
    gameRef.current?.getScene()?.walkAwayFromPartner();
  }

  const statusInfo = partnerIsOnline
    ? partnerStatus === 'away'
      ? { label: 'Away', tone: 'is-away' as const }
      : { label: 'Online', tone: 'is-online' as const }
    : { label: 'Offline', tone: 'is-offline' as const };

  const partnerName =
    partnerProfile?.display_name ??
    remotePlayers.get(couple.partner_id ?? '')?.avatar?.name ??
    'Partner';

  const showCallPanel =
    near && !callDismissed;

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', background: '#fff7f8' }}>
      <GameCanvas ref={gameRef} sceneConfig={sceneConfig} />

      <div className="hud-couple hud-card">
        <img
          className="hud-couple__logo"
          src="/assets/logo/logo.png"
          alt=""
          width={36}
          height={36}
        />
        <div className="hud-couple__meta">
          <p className="hud-couple__name">{couple.couple_name}</p>
          <p className="hud-couple__you">{profile?.display_name}</p>
          <p className={`hud-status ${statusInfo.tone}`}>
            <span className="hud-status__dot" />
            Partner {statusInfo.label.toLowerCase()}
          </p>
        </div>
      </div>

      <div className="hud-actions">
        <button className="hud-pill" type="button" onClick={() => setShowCustomizer(true)}>
          <Icon name="sparkles" size={16} />
          Customize
        </button>
        <button className="hud-pill" type="button" onClick={() => void signOut()}>
          <Icon name="logout" size={16} />
          Log out
        </button>
      </div>

      <div className="hud-room hud-card">
        <p className="hud-room__kicker">You are in</p>
        <p className="hud-room__name">{currentRoom?.name ?? 'Home'}</p>
      </div>

      {editMode && (
        <div className="hud-edit hud-cluster">
          <button className="hud-pill" type="button" onClick={() => setCatalogOpen(true)}>
            <Icon name="plus" size={16} />
            Add furniture
          </button>

          {selectedFurnitureId && (
            <>
              <button className="hud-pill" type="button" onClick={handleRotateSelected}>
                <Icon name="rotate" size={16} />
                Rotate
              </button>
              <button className="hud-pill is-danger" type="button" onClick={handleDeleteSelected}>
                <Icon name="trash" size={16} />
                Delete
              </button>
            </>
          )}
        </div>
      )}

      {/* Media preferences stay in the HUD until a call has its contextual controls. */}
      {!showCallPanel && (
        <MediaControls
          supported={webrtcSupported}
          callState={callState}
          micEnabled={micPreference}
          cameraEnabled={cameraPreference}
          onToggleMic={() => void handleToggleMic()}
          onToggleCamera={() => void handleToggleCamera()}
        />
      )}

      {sceneReady && (
        <MiniMap getScene={() => gameRef.current?.getScene() ?? null} />
      )}

      {/* Action bar */}
      <ActionBar
        chatOpen={chatOpen}
        emojiOpen={emojiOpen}
        unreadCount={unreadCount}
        editMode={editMode}
        onToggleChat={() => setChatOpen((o) => !o)}
        onWave={sendWave}
        onOpenEmoji={() => setEmojiOpen(true)}
        onToggleEdit={() => setEditMode((e) => !e)}
      />

            {/* Call panel */}
      {showCallPanel && (
        <CallPanel
          callState={callState}
          supported={webrtcSupported}
          partnerName={partnerName}
          localStream={localStream}
          remoteStream={remoteStream}
          micEnabled={micEnabled}
          cameraEnabled={cameraEnabled}
          partnerSpeaking={partnerSpeaking}
          localSpeaking={localSpeaking}
          error={callError}
          onToggleMic={toggleMic}
          onToggleCamera={toggleCamera}
          onEndCall={handleEndCall}
        />
      )}

      {/* Chat panel */}
      {chatOpen && (
        <ChatPanel
          messages={messages}
          userId={session.user.id}
          partnerName={partnerName}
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
      {catalogOpen && (
        <FurnitureCatalog
          onSelect={handleFurnitureSelect}
          onClose={() => setCatalogOpen(false)}
        />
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