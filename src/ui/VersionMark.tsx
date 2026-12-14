import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ANDROID_VERSION_EVENT, isNativeAndroid, nativeApp } from '../lib/nativeApp';
import { RELEASE_NOTES_PATH } from '../app/paths';
import { useAndroidRelease } from '../lib/useAndroidRelease';
import { APP_BUILD_CODE, APP_BUILD_LABEL, APP_VERSION, applyAppUpdate, getAvailableVersion } from '../lib/version';
import Icon from './Icon';

const VERSION_CHECK_INTERVAL = 60_000;

export default function VersionMark({ tone = 'page', releaseLabel }: { tone?: 'hud' | 'page'; releaseLabel?: string }) {
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'updating' | 'error'>('idle');
  const [installedAndroidVersion, setInstalledAndroidVersion] = useState<number | null>(null);
  const android = isNativeAndroid();
  const androidRelease = useAndroidRelease(android && installedAndroidVersion !== null);
  const androidUpdate = androidRelease && installedAndroidVersion !== null &&
    androidRelease.versionCode > installedAndroidVersion ? androidRelease : null;

  useEffect(() => {
    if (!android) return;
    const onVersion = (event: Event) => {
      const versionCode = (event as CustomEvent<{ versionCode?: number }>).detail?.versionCode;
      if (typeof versionCode === 'number' && Number.isInteger(versionCode) && versionCode > 0) {
        setInstalledAndroidVersion(versionCode);
      }
    };
    window.addEventListener(ANDROID_VERSION_EVENT, onVersion);
    nativeApp()?.postMessage({ action: 'androidVersion' });
    return () => window.removeEventListener(ANDROID_VERSION_EVENT, onVersion);
  }, [android]);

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
  const releaseAction = releaseLabel ? `${releaseLabel} in` : 'Release notes for';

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
        aria-label={`${releaseAction} ${APP_VERSION}, build ${APP_BUILD_CODE}${tone === 'hud' ? ' (opens in a new tab)' : ''}`}
        target={tone === 'hud' ? '_blank' : undefined}
        rel={tone === 'hud' ? 'noopener' : undefined}
      >
        <span className="version-mark__number">{APP_VERSION}</span>
        {releaseLabel ? (
          <>
            <span>{releaseLabel}</span>
            <Icon name="arrowRight" size={16} />
          </>
        ) : <span className="version-mark__build">Build {APP_BUILD_CODE}</span>}
      </Link>
      {androidUpdate && (
        <a className="version-mark__update" href={androidUpdate.downloadUrl}
          aria-label={`Update Android app to ${androidUpdate.version}`} title={`Update to ${androidUpdate.version}`}>
          <Icon name="rotate" size={14} />
          <span>Update Android app</span>
        </a>
      )}
      {availableVersion && !androidUpdate && (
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
      {availableVersion && !androidUpdate && updateStatus === 'error' && (
        <span className="version-mark__error" role="status">Update failed. Try again.</span>
      )}
    </div>
  );
}
