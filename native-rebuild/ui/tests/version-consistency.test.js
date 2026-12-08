import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const uiRoot = new URL('../', import.meta.url);
const nativeRoot = new URL('../../', import.meta.url);
const read = relative => fs.readFileSync(new URL(relative, nativeRoot), 'utf8');
const readUi = relative => fs.readFileSync(new URL(relative, uiRoot), 'utf8');
const { RELEASE_VERSION, RELEASE_VERSION_PARTS, isNewerThanCurrent, parseReleaseTag } =
  await import('../release-version.js');

const numericVersion = RELEASE_VERSION.split('.').map(Number).join(',') + ',0';

// Every place a release number has to be kept in step. Missing one is exactly
// how 1.0.5 shipped with the About page still comparing against 1.0.4.
test('native, installer and packaging versions all match the UI release version', () => {
  assert.equal(read('CMakeLists.txt').match(/project\(LumeNativeRebuild VERSION ([\d.]+)/)?.[1], RELEASE_VERSION,
    'CMakeLists.txt project version');
  assert.equal(read('core/application_settings/application_settings.h').match(/CurrentVersion\[\] = "([\d.]+)"/)?.[1], RELEASE_VERSION,
    'application_settings.h CurrentVersion');

  const resource = read('platform/windows/lume_app.rc');
  assert.equal(resource.match(/FILEVERSION\s+([\d,]+)/)?.[1], numericVersion, 'lume_app.rc FILEVERSION');
  assert.equal(resource.match(/PRODUCTVERSION\s+([\d,]+)/)?.[1], numericVersion, 'lume_app.rc PRODUCTVERSION');
  for (const field of ['FileVersion', 'ProductVersion']) {
    assert.equal(resource.match(new RegExp(`VALUE "${field}", "([\\d.]+)"`))?.[1], RELEASE_VERSION,
      `lume_app.rc ${field}`);
  }

  const installer = read('packaging/LuludeskSetup.iss');
  assert.equal(installer.match(/^AppVersion=([\d.]+)/m)?.[1], RELEASE_VERSION, 'installer AppVersion');
  assert.equal(installer.match(/^VersionInfoVersion=([\d.]+)/m)?.[1], RELEASE_VERSION, 'installer VersionInfoVersion');
  assert.equal(installer.match(/^VersionInfoProductVersion=([\d.]+)/m)?.[1], RELEASE_VERSION, 'installer VersionInfoProductVersion');
  assert.ok(installer.includes(`"LuludeskSetup-${RELEASE_VERSION}"`), 'installer OutputBaseFilename');

  const script = read('tests/scripts/package-original-pages.ps1');
  assert.ok(script.includes(`$outputName = 'LuludeskSetup-${RELEASE_VERSION}.exe'`), 'packaging output name');
  assert.ok(script.includes(`previous-LuludeskSetup-${RELEASE_VERSION}.exe`), 'packaging previous-installer name');
});

test('no UI module hardcodes a release version', () => {
  const offenders = [];
  for (const entry of fs.readdirSync(new URL('.', uiRoot), { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
    if (entry.name === 'release-version.js') continue;
    const source = fs.readFileSync(new URL(entry.name, uiRoot), 'utf8');
    // Strip comments so explanatory examples do not trip the guard.
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    if (/["']\d+\.\d+\.\d+["']/.test(code) || /\[\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\]/.test(code)) {
      offenders.push(entry.name);
    }
  }
  assert.deepEqual(offenders, [],
    'UI modules must import RELEASE_VERSION from release-version.js instead of inlining a version');
});

test('UI modules consume the shared release version', () => {
  assert.match(readUi('desktop-tools.js'), /from '\.\/release-version\.js'/, 'desktop-tools.js must import the shared version');
  assert.match(readUi('app.js'), /RELEASE_VERSION/, 'app.js must use RELEASE_VERSION');
  assert.match(readUi('diagnostics.js'), /RELEASE_VERSION/, 'diagnostics.js must use RELEASE_VERSION');
  assert.match(readUi('application-settings.js'), /RELEASE_VERSION/, 'application-settings.js must use RELEASE_VERSION');
});

test('the update check reports the running build as up to date', () => {
  // The regression: the About page announced v1.0.5 while running 1.0.5, then
  // the updater correctly refused it. Same tag must never look newer.
  // Derive neighbours from the current version so this survives future bumps.
  const [major, minor, patch] = RELEASE_VERSION_PARTS;
  const tag = (a, b, c) => `v${a}.${b}.${c}`;

  assert.equal(isNewerThanCurrent('v' + RELEASE_VERSION), false, 'own tag must not be newer than itself');
  assert.equal(isNewerThanCurrent(RELEASE_VERSION), false, 'bare own version must not be newer');

  if (patch > 0) {
    assert.equal(isNewerThanCurrent(tag(major, minor, patch - 1)), false, 'older patch must not be newer');
  }
  if (minor > 0) {
    assert.equal(isNewerThanCurrent(tag(major, minor - 1, 99)), false, 'older minor must not be newer');
  }
  if (major > 0) {
    assert.equal(isNewerThanCurrent(tag(major - 1, 99, 99)), false, 'older major must not be newer');
  }

  assert.equal(isNewerThanCurrent(tag(major, minor, patch + 1)), true, 'newer patch must be newer');
  assert.equal(isNewerThanCurrent(tag(major, minor + 1, 0)), true, 'newer minor must be newer');
  assert.equal(isNewerThanCurrent(tag(major + 1, 0, 0)), true, 'newer major must be newer');
});

test('malformed tags are rejected instead of compared', () => {
  for (const tag of ['', null, undefined, 'garbage', 'v1.0', 'v1.0.5.1', 'v1.0.5-rc1', '1.0.5 ']) {
    assert.equal(parseReleaseTag(tag), null, `parseReleaseTag(${JSON.stringify(tag)})`);
    assert.equal(isNewerThanCurrent(tag), false, `isNewerThanCurrent(${JSON.stringify(tag)})`);
  }
  assert.deepEqual(parseReleaseTag('v1.0.5'), [1, 0, 5]);
  assert.deepEqual(parseReleaseTag('1.0.5'), [1, 0, 5]);
});

test('RELEASE_VERSION_PARTS stays in sync with RELEASE_VERSION', () => {
  assert.deepEqual([...RELEASE_VERSION_PARTS], RELEASE_VERSION.split('.').map(Number));
  assert.ok(Object.isFrozen(RELEASE_VERSION_PARTS), 'parts must be frozen against accidental mutation');
});

test('the update-check cache cannot outlive the build that wrote it', () => {
  // An upgrade must not keep replaying an answer cached by the previous build,
  // which is how a freshly installed release still announced itself as new.
  const source = readUi('desktop-tools.js');
  assert.match(source, /key\s*=\s*'luludesk-github-release-v2@'\s*\+\s*RELEASE_VERSION/,
    'the cache key must include RELEASE_VERSION so an upgrade invalidates it');
  assert.match(source, /cached\.tag[\s\S]{0,200}newer\(latest\)/,
    'a cache hit must recompute the verdict against the running build');
});
