export type CallView = 'default' | 'theater' | 'fullscreen';

export interface VdoCallStream {
  streamID?: string;
  UUID?: string;
  localStream?: boolean;
  audioTrack?: boolean;
  videoTrack?: boolean;
  muted?: boolean;
  videoMuted?: boolean;
  screenSharing?: boolean;
}

function tile(x: number, y: number, w: number, h: number) {
  return { x, y, w, h, c: false, margin: 4 };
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
    } else {
      cameras.unshift(id);
    }
  }

  // Let the provider lay out an in-progress local share until it has a stream ID.
  if (localScreenPending && !shares.length) return false;

  const ids = [...shares, ...cameras];
  if (ids.length < 2) return false;

  if (view === 'default' || compact) {
    const height = 100 / ids.length;
    return Object.fromEntries(ids.map((id, index) => [id, tile(0, height * index, 100, height)]));
  }

  if (!shares.length || !cameras.length) {
    const width = 100 / ids.length;
    return Object.fromEntries(ids.map((id, index) => [id, tile(width * index, 0, width, 100)]));
  }

  if (view === 'theater' && cameras.length === 2) {
    const screenHeight = 100 / shares.length;
    return Object.fromEntries([
      [cameras[0], tile(0, 0, 22, 100)],
      ...shares.map((id, index) => [id, tile(22, screenHeight * index, 56, screenHeight)]),
      [cameras[1], tile(78, 0, 22, 100)],
    ]);
  }

  const screenHeight = 100 / shares.length;
  const cameraHeight = 100 / cameras.length;
  return Object.fromEntries([
    ...shares.map((id, index) => [id, tile(0, screenHeight * index, 76, screenHeight)]),
    ...cameras.map((id, index) => [id, tile(76, cameraHeight * index, 24, cameraHeight)]),
  ]);
}
