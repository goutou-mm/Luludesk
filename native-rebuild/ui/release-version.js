// Single source of truth for the release version on the UI side.
//
// Every UI module must read the version from here. Do NOT hardcode a version
// literal anywhere else: a stale literal makes the in-app update check compare
// the published release against the wrong baseline, so the About page can
// announce a "new version" that the updater then correctly refuses as already
// installed. That mismatch shipped once because desktop-tools.js still held
// [1,0,4] after the 1.0.5 bump.
//
// ui/tests/version-consistency.test.js enforces this: it fails when any UI file
// contains a bare version literal, and when this constant disagrees with
// CMakeLists.txt, application_settings.h, lume_app.rc or the installer.
export const RELEASE_VERSION = '1.0.10';

// [major, minor, patch] for numeric comparison against a GitHub tag.
export const RELEASE_VERSION_PARTS = Object.freeze(RELEASE_VERSION.split('.').map(Number));

// "1.0.5" -> [1, 0, 5]; returns null for anything that is not a plain vX.Y.Z tag.
export function parseReleaseTag(tag) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag || '');
  return match ? match.slice(1).map(Number) : null;
}

// True only when `tag` is strictly newer than the running build.
export function isNewerThanCurrent(tag) {
  const next = parseReleaseTag(tag);
  if (!next) return false;
  const current = RELEASE_VERSION_PARTS;
  const index = next.findIndex((value, i) => value !== current[i]);
  return index >= 0 && next[index] > current[index];
}
