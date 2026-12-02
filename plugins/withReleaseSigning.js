/**
 * Signs release builds with your own upload key instead of the shared debug key, so testers can
 * install updates over older versions and the same key can later go to Google Play.
 *
 * The key and its passwords never live in this repo. Put them in your user-level
 * ~/.gradle/gradle.properties:
 *   PIPCOACH_UPLOAD_STORE_FILE=C:/Users/you/.pipcoach/pipcoach-upload.keystore
 *   PIPCOACH_UPLOAD_STORE_PASSWORD=…
 *   PIPCOACH_UPLOAD_KEY_ALIAS=pipcoach
 *   PIPCOACH_UPLOAD_KEY_PASSWORD=…
 * Without them, release builds fall back to the debug key (fine for local testing).
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = 'PIPCOACH_UPLOAD_STORE_FILE';

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    let g = c.modResults.contents;
    if (g.includes(MARK)) return c;

    const signing = g.indexOf('signingConfigs {');
    if (signing < 0) throw new Error('withReleaseSigning: signingConfigs block not found');
    g =
      g.slice(0, signing + 'signingConfigs {'.length) +
      `
        release {
            if (project.hasProperty('${MARK}')) {
                storeFile file(${MARK})
                storePassword PIPCOACH_UPLOAD_STORE_PASSWORD
                keyAlias PIPCOACH_UPLOAD_KEY_ALIAS
                keyPassword PIPCOACH_UPLOAD_KEY_PASSWORD
            }
        }` +
      g.slice(signing + 'signingConfigs {'.length);

    const types = g.indexOf('buildTypes {');
    const rel = g.indexOf('release {', types);
    const line = 'signingConfig signingConfigs.debug';
    const at = g.indexOf(line, rel);
    if (types < 0 || rel < 0 || at < 0) throw new Error('withReleaseSigning: release buildType not found');
    g = g.slice(0, at) + `signingConfig project.hasProperty('${MARK}') ? signingConfigs.release : signingConfigs.debug` + g.slice(at + line.length);

    c.modResults.contents = g;
    return c;
  });
};
