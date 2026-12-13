export const APP_VERSION = `v${__APP_VERSION__}`;
export const APP_BUILD_CODE = __APP_BUILD_ID__.slice(-8);
export const APP_BUILD_LABEL = 'Build ' + APP_BUILD_CODE;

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

export async function applyAppUpdate() {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration?.active) {
    await registration.update();
    const worker = registration.installing ?? registration.waiting;
    if (worker && worker.state !== 'activated') {
      await new Promise<void>((resolve, reject) => {
        const settle = (callback: () => void) => {
          window.clearTimeout(timeout);
          worker.removeEventListener('statechange', check);
          callback();
        };
        const check = () => {
          if (worker.state === 'activated') settle(resolve);
          if (worker.state === 'redundant') settle(() => reject(new Error('The update failed to install.')));
        };
        const timeout = window.setTimeout(() => settle(() => reject(new Error('The update took too long.'))), 30_000);
        worker.addEventListener('statechange', check);
        check();
      });
    }
  }
  window.location.reload();
}
