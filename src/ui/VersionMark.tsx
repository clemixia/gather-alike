import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RELEASE_NOTES_PATH } from '../lib/releaseNotes';
import { APP_BUILD_CODE, APP_BUILD_LABEL, APP_VERSION, applyAppUpdate, getAvailableVersion } from '../lib/version';
import Icon from './Icon';

const VERSION_CHECK_INTERVAL = 60_000;

export default function VersionMark({ tone = 'page' }: { tone?: 'hud' | 'page' }) {
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'updating' | 'error'>('idle');

  useEffect(() => {
    if (!import.meta.env.PROD) return;

    const controller = new AbortController();
    let checking = false;

    const checkVersion = async () => {
      if (checking || document.hidden || !navigator.onLine) return;
      checking = true;
      try {
        const version = await getAvailableVersion(controller.signal);
        if (!controller.signal.aborted) setAvailableVersion(version);
      } catch {
        // Keep showing the current version when the server is unreachable.
      } finally {
        checking = false;
      }
    };

    void checkVersion();
    const timer = window.setInterval(checkVersion, VERSION_CHECK_INTERVAL);
    document.addEventListener('visibilitychange', checkVersion);
    window.addEventListener('focus', checkVersion);
    window.addEventListener('online', checkVersion);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkVersion);
      window.removeEventListener('focus', checkVersion);
      window.removeEventListener('online', checkVersion);
    };
  }, []);

  const updateLabel = availableVersion === APP_VERSION
    ? 'Install the latest app update'
    : `Update app to ${availableVersion}`;

  async function handleUpdate() {
    setUpdateStatus('updating');
    try {
      await applyAppUpdate();
    } catch {
      setUpdateStatus('error');
    }
  }

  return (
    <div className={`version-mark version-mark--${tone}`}>
      <Link
        className="version-mark__identity"
        to={`${RELEASE_NOTES_PATH}/${APP_VERSION.slice(1)}`}
        title={APP_BUILD_LABEL}
        aria-label={`Release notes for ${APP_VERSION}, build ${APP_BUILD_CODE}${tone === 'hud' ? ' (opens in a new tab)' : ''}`}
        target={tone === 'hud' ? '_blank' : undefined}
        rel={tone === 'hud' ? 'noopener' : undefined}
      >
        <span className="version-mark__number">{APP_VERSION}</span>
        <span className="version-mark__build">Build {APP_BUILD_CODE}</span>
      </Link>
      {availableVersion && (
        <button
          className="version-mark__update"
          type="button"
          aria-label={updateStatus === 'updating' ? 'Updating app' : updateLabel}
          title={updateLabel}
          disabled={updateStatus === 'updating'}
          onClick={() => void handleUpdate()}
        >
          <Icon name="rotate" size={14} />
          <span>{updateStatus === 'updating' ? 'Updating…' : 'Update'}</span>
        </button>
      )}
      {availableVersion && updateStatus === 'error' && (
        <span className="version-mark__error" role="status">Update failed. Try again.</span>
      )}
    </div>
  );
}
