import { APP_VERSION } from '../lib/version';

interface Props {
  tone: 'hud' | 'page';
}

export default function VersionMark({ tone }: Props) {
  return (
    <p className={`version-mark version-mark--${tone}`} aria-label={`App version ${APP_VERSION}`}>
      {APP_VERSION}
    </p>
  );
}
