/**
 * Windows only: builds native (C++) library code in a short folder (~/.cxx/<module>) instead of
 * node_modules/<lib>/android/.cxx. The 32-bit (armeabi-v7a) VisionCamera build otherwise goes over
 * Windows' 260-character path limit and fails with "ninja: build.ninja still dirty after 100 tries".
 *
 * Libraries that link VisionCamera/Nitro then package their own copy of the same .so; app.json
 * (expo-build-properties packagingOptions.pickFirst) keeps one of each.
 */
const { withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// @pipcoach short-native-build-path';

const SNIPPET = `
${MARKER}
if (System.getProperty('os.name').toLowerCase().contains('windows')) {
  subprojects { p ->
    p.pluginManager.withPlugin('com.android.library') {
      p.android.externalNativeBuild.cmake.buildStagingDirectory = new File(System.getProperty('user.home'), ".cxx/\${p.name}")
    }
  }
}
`;

module.exports = function withShortNativeBuildPath(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) cfg.modResults.contents += SNIPPET;
    return cfg;
  });
};

module.exports.SNIPPET = SNIPPET;
module.exports.MARKER = MARKER;
