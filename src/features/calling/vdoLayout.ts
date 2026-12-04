export type CallView = 'default' | 'theater' | 'fullscreen';

export interface VdoCallStream {
  streamID?: string;
  UUID?: string;
  localStream?: boolean;
  audioTrack?: boolean;
  videoTrack?: boolean;
  videoVisible?: boolean;
  muted?: boolean;
  videoMuted?: boolean;
  screenSharing?: boolean;
}

const VIDEO_ASPECT = 16 / 9;
const FULLSCREEN_CAMERA_ASPECT = 4 / 3;
const FULLSCREEN_SHARE_WIDTH = 75;
const STREAM_ID = /^[\w:-]+$/;

function tile(x: number, y: number, w: number, h: number, crop: boolean) {
  return { x, y, w, h, c: crop, margin: 3 };
}

export function getVdoLayout(view: CallView, compact: boolean, streams: readonly VdoCallStream[]) {
  const local = streams.find((stream) => stream?.localStream && typeof stream.audioTrack === 'boolean');
  const partnerCameras: string[] = [];
  const shares: string[] = [];
  let localCamera: string | undefined;

  for (const stream of streams) {
    const id = stream?.streamID;
    if (typeof id !== 'string' || !STREAM_ID.test(id)) continue;
    if (id.endsWith(':s') || id.endsWith(':screen') ||
      (typeof stream.UUID === 'string' && stream.UUID.endsWith('_screen'))) {
      if (!stream.localStream || local?.screenSharing !== false) shares.push(id);
    } else if (stream.localStream) {
      if (stream.audioTrack || stream.videoTrack) localCamera = id;
    } else if (stream.videoVisible !== false ||
      typeof stream.muted === 'boolean' || typeof stream.videoMuted === 'boolean') {
      partnerCameras.push(id);
    }
  }

  // VDO uses this ID for a separate screen track, even before it adds it to detailed state.
  if (local?.screenSharing && typeof local.streamID === 'string' && STREAM_ID.test(local.streamID)) {
    const localId = local.streamID;
    if (!shares.some((id) => id === `${localId}:s` || id === `${localId}:screen`)) shares.unshift(`${localId}:s`);
  }

  const cameras = [...partnerCameras];
  if (localCamera) {
    if (view === 'fullscreen' && shares.length) cameras.unshift(localCamera);
    else cameras.push(localCamera);
  }
  const ids = [...shares, ...cameras];
  if (ids.length < 2) return { layout: false, aspect: VIDEO_ASPECT };
  const narrow = view === 'default' || compact;
  if (!shares.length || !cameras.length) {
    const size = 100 / ids.length;
    return {
      layout: Object.fromEntries(ids.map((id, index) => [
        id,
        narrow ? tile(0, size * index, 100, size, !shares.length)
          : tile(size * index, 0, size, 100, !shares.length),
      ])),
      aspect: narrow ? VIDEO_ASPECT / ids.length
        : (view === 'fullscreen' && !shares.length ? FULLSCREEN_CAMERA_ASPECT : VIDEO_ASPECT) * ids.length,
    };
  }

  if (narrow) {
    // One screen at full width takes the same height as a row of that width.
    // Side-by-side cameras need only a fraction of one row.
    const rows = shares.length + 1 / cameras.length;
    const screenHeight = 100 / rows;
    const cameraWidth = 100 / cameras.length;
    return {
      layout: Object.fromEntries([
        ...shares.map((id, index) => [id, tile(0, index * screenHeight, 100, screenHeight, false)]),
        ...cameras.map((id, index) => [id, tile(index * cameraWidth, shares.length * screenHeight,
          cameraWidth, screenHeight / cameras.length, true)]),
      ]),
      aspect: VIDEO_ASPECT / rows,
    };
  }

  // Match the stage to the screen tiles. Fullscreen gives the share more room and crops only the cameras.
  const screenWidth = view === 'fullscreen' ? FULLSCREEN_SHARE_WIDTH : 100 * cameras.length / ids.length;
  const screenHeight = 100 / shares.length;
  const cameraHeight = 100 / cameras.length;
  return {
    layout: Object.fromEntries([
      ...shares.map((id, index) => [id, tile(0, screenHeight * index, screenWidth, screenHeight, false)]),
      ...cameras.map((id, index) => [id, tile(screenWidth, cameraHeight * index, 100 - screenWidth, cameraHeight, true)]),
    ]),
    aspect: VIDEO_ASPECT * screenHeight / screenWidth,
  };
}
