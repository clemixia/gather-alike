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

function tile(x: number, y: number, w: number, h: number, crop: boolean) {
  return { x, y, w, h, c: crop, margin: 3 };
}

export function getVdoLayout(view: CallView, compact: boolean, streams: readonly VdoCallStream[]) {
  const cameras: string[] = [];
  const shares: string[] = [];
  let localScreenPending = false;

  for (const stream of streams) {
    const id = stream?.streamID;
    if (typeof id !== 'string' || !/^[\w:-]+$/.test(id)) continue;
    if (id.endsWith(':s') || (typeof stream.UUID === 'string' && stream.UUID.endsWith('_screen'))) {
      shares.push(id);
    } else if (stream.localStream) {
      localScreenPending = Boolean(stream.screenSharing);
      if (stream.audioTrack || stream.videoTrack) cameras.push(id);
    } else if (stream.videoVisible !== false ||
      typeof stream.muted === 'boolean' || typeof stream.videoMuted === 'boolean') {
      cameras.unshift(id);
    }
  }

  // Let the provider lay out an in-progress local share until it has a stream ID.
  if (localScreenPending && !shares.length) return { layout: false, aspect: VIDEO_ASPECT };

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
      aspect: narrow ? VIDEO_ASPECT / ids.length : VIDEO_ASPECT * ids.length,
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

  // Each column fits the same height at its tiles' aspect ratio.
  const screenWidth = 100 * cameras.length / ids.length;
  const screenHeight = 100 / shares.length;
  const cameraHeight = 100 / cameras.length;
  return {
    layout: Object.fromEntries([
      ...shares.map((id, index) => [id, tile(0, screenHeight * index, screenWidth, screenHeight, false)]),
      ...cameras.map((id, index) => [id, tile(screenWidth, cameraHeight * index, 100 - screenWidth, cameraHeight, true)]),
    ]),
    aspect: VIDEO_ASPECT * (1 / shares.length + 1 / cameras.length),
  };
}
