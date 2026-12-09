import { useRef, useState, useSyncExternalStore } from 'react';
import { isNativeAndroid } from '../../lib/nativeApp';
import { useAndroidRelease } from '../../lib/useAndroidRelease';
import Icon from '../../ui/Icon';

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const standaloneMode = window.matchMedia('(display-mode: standalone)');
let deferredPrompt: InstallPrompt | null = null;
let installedInThisTab = false;

// Capture the prompt even when visitors first open another route in the app.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event as InstallPrompt;
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  installedInThisTab = true;
});

function isInstalled() {
  const iosNavigator = navigator as Navigator & { standalone?: boolean };
  return installedInThisTab || standaloneMode.matches || iosNavigator.standalone === true;
}

function subscribeToInstallation(onChange: () => void) {
  window.addEventListener('appinstalled', onChange);
  standaloneMode.addEventListener('change', onChange);
  return () => {
    window.removeEventListener('appinstalled', onChange);
    standaloneMode.removeEventListener('change', onChange);
  };
}

export default function DownloadAppButton() {
  const guide = useRef<HTMLDialogElement>(null);
  const guideTitle = useRef<HTMLHeadingElement>(null);
  const installed = useSyncExternalStore(subscribeToInstallation, isInstalled);
  const [prompting, setPrompting] = useState(false);
  const inAndroidApp = isNativeAndroid();
  const androidRelease = useAndroidRelease(!inAndroidApp && /\bAndroid\b/i.test(navigator.userAgent));

  function showGuide() {
    const dialog = guide.current;
    if (!dialog) return;
    dialog.showModal();
    guideTitle.current?.focus();
    dialog.scrollTop = 0;
  }

  async function download() {
    const prompt = deferredPrompt;
    if (!prompt) {
      showGuide();
      return;
    }

    // A browser prompt can only be used once.
    deferredPrompt = null;
    setPrompting(true);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      showGuide();
    } finally {
      setPrompting(false);
    }
  }

  if (inAndroidApp) return null;

  if (androidRelease) {
    return (
      <a className="button secondary large download-app" href={androidRelease.downloadUrl}
        aria-label={`Download Android app ${androidRelease.version}`}>
        <Icon name="download" size={20} />
        Download Android app
      </a>
    );
  }

  if (installed) return null;

  return (
    <>
      <button
        className="button secondary large download-app"
        type="button"
        aria-haspopup="dialog"
        disabled={prompting}
        onClick={download}
      >
        <Icon name="download" size={20} />
        Download app
      </button>

      <dialog className="card install-guide" ref={guide} aria-labelledby="install-guide-title">
        <h2 id="install-guide-title" ref={guideTitle} tabIndex={-1}>Install Our Tiny Home</h2>
        <dl className="install-guide__steps">
          <div>
            <dt>iPhone &amp; iPad</dt>
            <dd>
              In Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
              Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.
            </dd>
          </div>
          <div>
            <dt>Android</dt>
            <dd>Open the browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</dd>
          </div>
          <div>
            <dt>Chrome &amp; Edge on desktop</dt>
            <dd>
              In Chrome, open <strong>Cast, save, and share</strong> in the browser menu and choose <strong>Install page as app</strong>.
              In Edge, open <strong>Apps</strong> and choose <strong>Install this site as an app</strong>.
            </dd>
          </div>
          <div>
            <dt>Safari on Mac</dt>
            <dd>Choose <strong>File → Add to Dock</strong>.</dd>
          </div>
        </dl>
        <p>If you don’t see an install option, you can keep using Our Tiny Home in your browser.</p>
        <form method="dialog">
          <button className="button secondary small" type="submit">Done</button>
        </form>
      </dialog>
    </>
  );
}
