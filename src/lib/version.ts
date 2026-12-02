export const APP_VERSION = `v${__APP_VERSION__}`;
export const APP_BUILD_CODE = __APP_BUILD_ID__.slice(-8);
export const APP_BUILD_LABEL = `Build ${__APP_BUILD_ID__}${__APP_COMMIT__ ? ` · Commit ${__APP_COMMIT__.slice(0, 7)}` : ''}`;

export async function getAvailableVersion(signal: AbortSignal): Promise<string | null> {
  const response = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store', signal });
  if (!response.ok) throw new Error('The app version could not be checked.');

  const release: unknown = await response.json();
  if (!release || typeof release !== 'object' ||
    !('version' in release) || typeof release.version !== 'string' || !release.version ||
    !('buildId' in release) || typeof release.buildId !== 'string' || !release.buildId) {
    throw new Error('Invalid app version metadata.');
  }

  return release.buildId === __APP_BUILD_ID__ ? null : `v${release.version}`;
}

function activateWorker(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve, reject) => {
    let activationRequested = false;

    const cleanUp = () => {
      window.clearTimeout(timeout);
      worker.removeEventListener('statechange', checkState);
    };

    const checkState = () => {
      if (worker.state === 'installed' && !activationRequested) {
        activationRequested = true;
        worker.postMessage({ type: 'SKIP_WAITING' });
      } else if (worker.state === 'activated') {
        cleanUp();
        resolve();
      } else if (worker.state === 'redundant') {
        cleanUp();
        reject(new Error('The update was replaced or failed to install.'));
      }
    };

    const timeout = window.setTimeout(() => {
      cleanUp();
      reject(new Error('The update took too long.'));
    }, 30_000);
    worker.addEventListener('statechange', checkState);
    checkState();
  });
}

export async function applyAppUpdate() {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration?.active) {
    await registration.update();
    const worker = registration.installing ?? registration.waiting;
    if (worker) await activateWorker(worker);
  }
  window.location.reload();
}
