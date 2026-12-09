const REPOSITORY = 'clemixia/gather-alike';
const RELEASES_URL = `https://api.github.com/repos/${REPOSITORY}/releases`;
const RELEASE_TAG = /^v\d+\.\d+\.\d+$/;
const ANDROID_ASSET = /^our-tiny-home-android-(\d+)\.apk$/;

export interface AndroidRelease {
  downloadUrl: string;
  version: string;
  versionCode: number;
}

function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function findAndroidRelease(releases: unknown[]): AndroidRelease | null {
  let newest: AndroidRelease | null = null;
  for (const release of releases) {
    if (!object(release) || release.draft || release.prerelease ||
        typeof release.tag_name !== 'string' || !RELEASE_TAG.test(release.tag_name) ||
        !Array.isArray(release.assets)) continue;
    for (const asset of release.assets) {
      if (!object(asset) || asset.state !== 'uploaded' || typeof asset.name !== 'string') continue;
      const match = ANDROID_ASSET.exec(asset.name);
      if (!match) continue;
      const versionCode = Number(match[1]);
      if (!Number.isInteger(versionCode) || versionCode < 1 || versionCode > 2_147_483_647) continue;
      const downloadUrl = `https://github.com/${REPOSITORY}/releases/download/${release.tag_name}/${asset.name}`;
      if (asset.browser_download_url !== downloadUrl || (newest && versionCode <= newest.versionCode)) continue;
      newest = { version: release.tag_name, versionCode, downloadUrl };
    }
  }
  return newest;
}

export async function getAndroidRelease(signal: AbortSignal): Promise<AndroidRelease | null> {
  // A web-only release may be newer than the last published Android build.
  for (let page = 1; ; page++) {
    const response = await fetch(`${RELEASES_URL}?per_page=30&page=${page}`, { signal });
    if (!response.ok) throw new Error('The Android release could not be checked.');
    const releases: unknown = await response.json();
    if (!Array.isArray(releases)) throw new Error('Invalid Android release metadata.');
    const release = findAndroidRelease(releases);
    if (release || !response.headers.get('link')?.includes('rel="next"')) return release;
  }
}
