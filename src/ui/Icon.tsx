import type { ReactNode } from 'react';

export type IconName =
  | 'home'
  | 'sun'
  | 'moon'
  | 'map'
  | 'heart'
  | 'lock'
  | 'video'
  | 'phone'
  | 'phoneEnd'
  | 'theaterMode'
  | 'fullscreen'
  | 'defaultScreen'
  | 'screenShare'
  | 'stopScreenShare'
  | 'smartphone'
  | 'download'
  | 'message'
  | 'music'
  | 'play'
  | 'pause'
  | 'skipForward'
  | 'sofa'
  | 'sparkles'
  | 'check'
  | 'checkDouble'
  | 'copy'
  | 'send'
  | 'hand'
  | 'smile'
  | 'search'
  | 'zoom'
  | 'presence'
  | 'arrowRight'
  | 'arrowLeft'
  | 'mail'
  | 'key'
  | 'eye'
  | 'eyeOff'
  | 'alert'
  | 'mic'
  | 'micOff'
  | 'videoOff'
  | 'logout'
  | 'rotate'
  | 'trash'
  | 'plus'
  | 'slash'
  | 'close'
  | 'save'
  | 'person'
  | 'personDress'
  | 'chair'
  | 'bed'
  | 'sharebed'
  | 'table'
  | 'bookshelf'
  | 'cabinet'
  | 'computer'
  | 'box'
  | 'lamp';

/** Line art on a 24×24 grid, drawn with the stroke so it inherits `color`. */
const SHAPES: Record<IconName, ReactNode> = {
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2m0 15v2M2.5 12h2m15 0h2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4m0-13.4-1.4 1.4M6.7 17.3l-1.4 1.4" />
    </>
  ),
  moon: <path d="M20.6 14.1a8.7 8.7 0 0 1-10.7-10.7A8.7 8.7 0 1 0 20.6 14.1Z" />,
  home: (
    <>
      <path d="M3.4 10.9 12 4l8.6 6.9" />
      <path d="M5.8 9.6V20h12.4V9.6" />
      <path d="M10 20v-4.8h4V20" />
    </>
  ),
  map: (
    <path d="M3.5 5.5 9 3.5l6 2 5.5-2v15l-5.5 2-6-2-5.5 2zM9 3.5v15m6-13v15" />
  ),
  heart: (
    <path d="M12 20.3c-1.4-.9-7.4-4.9-7.4-9.6a4.2 4.2 0 0 1 7.4-2.7 4.2 4.2 0 0 1 7.4 2.7c0 4.7-6 8.7-7.4 9.6Z" />
  ),
  lock: (
    <>
      <rect x="5.2" y="10.4" width="13.6" height="9.4" rx="2.4" />
      <path d="M8.8 10.4V7.9a3.2 3.2 0 0 1 6.4 0v2.5" />
      <path d="M12 14v2.4" />
    </>
  ),
  video: (
    <>
      <rect x="2.8" y="6.4" width="12.6" height="11.2" rx="2.6" />
      <path d="M15.4 10.6 20.8 7.4v9.2l-5.4-3.2Z" />
    </>
  ),
  phone: (
    <path d="M6.4 4.6h2.9l1.5 3.6-2 1.4a10.6 10.6 0 0 0 5.2 5.2l1.4-2 3.6 1.5v2.9a1.6 1.6 0 0 1-1.7 1.6A13.8 13.8 0 0 1 4.8 6.3a1.6 1.6 0 0 1 1.6-1.7Z" />
  ),
  phoneEnd: (
    <path d="M3.3 12.9a13.5 13.5 0 0 1 17.4 0 2 2 0 0 1 .8 1.6v1.8a1.4 1.4 0 0 1-1.7 1.4l-3.7-.9v-3.3a10.5 10.5 0 0 0-8.2 0v3.3l-3.7.9a1.4 1.4 0 0 1-1.7-1.4v-1.8a2 2 0 0 1 .8-1.6Z" />
  ),
  theaterMode: <rect x="3" y="6.5" width="18" height="11" rx="2" />,
  fullscreen: <path d="M8 3H3v5m13-5h5v5m0 8v5h-5m-8 0H3v-5" />,
  defaultScreen: <path d="M3 8h5V3m13 5h-5V3m5 13h-5v5m-13-5h5v5" />,
  screenShare: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M9 21h6m-3-4v4m0-7V7m-3 3 3-3 3 3" />
    </>
  ),
  stopScreenShare: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M9 21h6m-3-4v4m-2.5-13 5 5m0-5-5 5" />
    </>
  ),
  smartphone: (
    <>
      <rect x="7" y="2.9" width="10" height="18.2" rx="2.6" />
      <path d="M10.9 18.4h2.2" />
    </>
  ),
  download: <path d="M12 3.5v11m-4-4 4 4 4-4M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />,
  message: (
    <>
      <path d="M20 12.4a3.1 3.1 0 0 1-3.1 3.1h-5.6L7 18.8v-3.3a3.1 3.1 0 0 1-3-3.1V8a3.1 3.1 0 0 1 3.1-3.1h9.8A3.1 3.1 0 0 1 20 8Z" />
      <path d="M9.2 10.2h.01M12 10.2h.01M14.8 10.2h.01" />
    </>
  ),
  music: <path d="M9 18V6l11-2v12M9 18c0 1.4-1.3 2.5-3 2.5S3 19.4 3 18s1.3-2.5 3-2.5 3 1.1 3 2.5Zm11-2c0 1.4-1.3 2.5-3 2.5s-3-1.1-3-2.5 1.3-2.5 3-2.5 3 1.1 3 2.5Z" />,
  play: <path d="m9 5 11 7-11 7Z" fill="currentColor" />,
  pause: <path d="M9 5v14m6-14v14" strokeWidth={3} />,
  skipForward: (
    <>
      <path d="m5 5 10 7-10 7Z" fill="currentColor" />
      <path d="M19 5v14" strokeWidth={2.5} />
    </>
  ),
  sofa: (
    <>
      <path d="M6.2 12.2V8.6a2.5 2.5 0 0 1 2.5-2.5h6.6a2.5 2.5 0 0 1 2.5 2.5v3.6" />
      <rect x="3.4" y="12.2" width="17.2" height="5.6" rx="2.2" />
      <path d="M6.6 17.8v1.6M17.4 17.8v1.6M12 12.4v5.4" />
    </>
  ),
  sparkles: (
    <>
      <path d="M11.4 4.2 12.9 8l3.8 1.5-3.8 1.5-1.5 3.8L9.9 11 6.1 9.5 9.9 8Z" />
      <path d="M17.6 14.6l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z" />
    </>
  ),
  check: <path d="M5.2 12.6l4.4 4.4L18.8 7.4" />,
  checkDouble: <path d="m2.5 12.5 4.1 4.1 8.9-9.2m-4.4 9.2 8.9-9.2" />,
  copy: <path d="M8 16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2m-5 2h7a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z" />,
  send: <path d="M3.5 11.2 20 4.4l-4.5 15.2-4.1-6-7.9-2.4Zm7.9 2.4 8.6-9.2" />,
  hand: (
    <path d="M8.4 12V7.3a1.6 1.6 0 0 1 3.2 0V11m0-.6V6a1.6 1.6 0 0 1 3.2 0v5m0-.4V8.2a1.6 1.6 0 0 1 3.2 0v6.4a5.6 5.6 0 0 1-5.6 5.6h-.8a5.6 5.6 0 0 1-5.6-5.6V12a1.6 1.6 0 0 1 3.2 0" />
  ),
  smile: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M8.6 14.1a4.2 4.2 0 0 0 6.8 0" />
      <path d="M9.4 9.6h.01M14.6 9.6h.01" />
    </>
  ),
  search: (
    <path d="M16.5 16.5 20 20M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
  ),
  zoom: (
    <>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="M15.4 15.4 20.2 20.2" />
      <path d="M8.3 10.8h5M10.8 8.3v5" />
    </>
  ),
  presence: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none" />
    </>
  ),
  arrowRight: (
    <>
      <path d="M4.5 12h15" />
      <path d="M13.8 6.2 19.6 12l-5.8 5.8" />
    </>
  ),
  arrowLeft: (
    <>
      <path d="M19.5 12h-15" />
      <path d="M10.2 6.2 4.4 12l5.8 5.8" />
    </>
  ),
  mail: (
    <>
      <rect x="2.8" y="5.4" width="18.4" height="13.2" rx="2.6" />
      <path d="M3.6 7.4 12 13l8.4-5.6" />
    </>
  ),
  key: (
    <>
      <circle cx="8.4" cy="15.6" r="3.4" />
      <path d="M10.9 13.1 19.4 4.6" />
      <path d="M16.4 7.6l2.2 2.2M18.8 5.2l2.2 2.2" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12C4.6 8.4 8 6.5 12 6.5s7.4 1.9 9.5 5.5c-2.1 3.6-5.5 5.5-9.5 5.5S4.6 15.6 2.5 12Z" />
      <circle cx="12" cy="12" r="2.9" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M4.2 4.2 19.8 19.8" />
      <path d="M9.7 5.4A10.7 10.7 0 0 1 12 5.1c4.4 0 8.2 2.6 10 6.9a17.4 17.4 0 0 1-2.6 3.8" />
      <path d="M6.8 7.3A15.3 15.3 0 0 0 2 12c1.8 4.3 5.6 6.9 10 6.9a10.6 10.6 0 0 0 3.6-.6" />
      <path d="M10.2 10.3a2.9 2.9 0 0 0 3.9 3.9" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4.8 21 19.2H3Z" />
      <path d="M12 10.2v3.6" />
      <path d="M12 16.6h.01" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3.4" width="6" height="10.2" rx="3" />
      <path d="M6.4 11.4a5.6 5.6 0 0 0 11.2 0" />
      <path d="M12 17v3.4M8.6 20.4h6.8" />
    </>
  ),
  micOff: (
    <>
      <rect x="9" y="3.4" width="6" height="10.2" rx="3" />
      <path d="M6.4 11.4a5.6 5.6 0 0 0 11.2 0" />
      <path d="M12 17v3.4M8.6 20.4h6.8" />
      <path d="M4.2 4.2 19.8 19.8" />
    </>
  ),
  videoOff: (
    <>
      <rect x="2.8" y="6.4" width="12.6" height="11.2" rx="2.6" />
      <path d="M15.4 10.6 20.8 7.4v9.2l-5.4-3.2Z" />
      <path d="M4.2 4.2 19.8 19.8" />
    </>
  ),
  logout: (
    <>
      <path d="M10 4.6H6.4A2.4 2.4 0 0 0 4 7v10a2.4 2.4 0 0 0 2.4 2.4H10" />
      <path d="M10.4 12h9.2" />
      <path d="M16.4 8.4 20 12l-3.6 3.6" />
    </>
  ),
  rotate: (
    <>
      <path d="M20 7.2V4m0 3.2h-3.2M20 7.2A8.4 8.4 0 0 0 5.4 8.8" />
      <path d="M4 16.8V20m0-3.2h3.2M4 16.8A8.4 8.4 0 0 0 18.6 15.2" />
    </>
  ),
  trash: (
    <>
      <path d="M4.8 7.2h14.4" />
      <path d="M9.2 7.2V4.8h5.6v2.4" />
      <path d="M7.2 7.2 8 19.2h8l.8-12" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  slash: <path d="M5 19 19 5" />,
  close: (
    <>
      <path d="M6.2 6.2 17.8 17.8" />
      <path d="M17.8 6.2 6.2 17.8" />
    </>
  ),
  save: (
    <>
      <path d="M5 4.8h11L19.2 8v11.2H5Z" />
      <path d="M8 4.8v4.4h7.2V4.8" />
      <path d="M8 19.2v-5.6h8v5.6" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="7.4" r="3.3" />
      <path d="M5.4 19.8c.6-4 3.2-6.2 6.6-6.2s6 2.2 6.6 6.2" />
    </>
  ),
  personDress: (
    <>
      <circle cx="12" cy="6.4" r="3" />
      <path d="M12 10 6.2 19.6h11.6Z" />
    </>
  ),
  chair: (
    <>
      <path d="M7 5.2v7.6" />
      <path d="M7 12.6h10.2v3.2H7Z" />
      <path d="M8.2 15.8v3.6M16 15.8v3.6" />
    </>
  ),
  bed: (
    <>
      <path d="M4 15h16" />
      <path d="M5.2 15V9.4A2.4 2.4 0 0 1 7.6 7h3.4A2.4 2.4 0 0 1 13.4 9.4V15" />
      <path d="M13.4 15H19v-4.2A2 2 0 0 0 17 8.8h-3.6" />
      <path d="M5.2 15v4M18.8 15v4" />
    </>
  ),
  sharebed: (
    <>
      <path d="M3.6 15h16.8" />
      <path d="M4.8 15V9.6A2 2 0 0 1 6.8 7.6h2.8A2 2 0 0 1 11.6 9.6V15" />
      <path d="M12.4 15V9.6A2 2 0 0 1 14.4 7.6h2.8A2 2 0 0 1 19.2 9.6V15" />
      <path d="M4.8 15v4M19.2 15v4" />
    </>
  ),
  table: (
    <>
      <path d="M4.2 10.2h15.6" />
      <path d="M6.4 10.2v8.2M17.6 10.2v8.2" />
      <path d="M4.2 10.2 6.4 6.8h11.2l2.2 3.4" />
    </>
  ),
  bookshelf: (
    <>
      <rect x="4.6" y="3.8" width="14.8" height="16.4" rx="1.6" />
      <path d="M4.6 9.4h14.8M4.6 14.8h14.8" />
      <path d="M7.4 5.6v3.8M10.8 5.6v3.8M7.4 11v3.8" />
    </>
  ),
  cabinet: (
    <>
      <rect x="5.2" y="3.8" width="13.6" height="16.4" rx="1.8" />
      <path d="M5.2 12h13.6" />
      <path d="M12 7.2v.01M12 16.4v.01" />
    </>
  ),
  computer: (
    <>
      <rect x="4.6" y="5" width="14.8" height="10.2" rx="1.8" />
      <path d="M3.4 18.6h17.2" />
      <path d="M8.2 18.6 9.4 15.2h5.2l1.2 3.4" />
    </>
  ),
  box: (
    <>
      <path d="M4 8.6 12 4.8l8 3.8-8 3.8Z" />
      <path d="M4 8.6v7l8 3.8 8-3.8v-7" />
      <path d="M12 12.4v7" />
    </>
  ),
  lamp: (
    <>
      <path d="M12 14.4v4.2M8.6 18.6h6.8" />
      <path d="M7.4 8.6 12 4.6l4.6 4v2.6a4.6 4.6 0 1 1-9.2 0Z" />
    </>
  ),
};

interface Props {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  /** Fills the shape with the current colour. Meant for single-shape icons like the heart. */
  filled?: boolean;
  className?: string;
}

export default function Icon({
  name,
  size = 20,
  strokeWidth = 1.8,
  filled = false,
  className = '',
}: Props) {
  return (
    <svg
      className={`icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {SHAPES[name]}
    </svg>
  );
}
